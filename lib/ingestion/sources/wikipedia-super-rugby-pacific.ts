import { load } from "cheerio";

import {
  buildUtcIsoString,
  isMissingWikipediaPage,
  normalizeWhitespace,
  parseScoreText,
} from "@/lib/ingestion/sources/live-source-utils";
import { localKickoffToUtc } from "@/lib/ingestion/sources/local-kickoff";
import { fetchWithPolicy } from "@/lib/scrapers/fetcher";

import type { ParsedLiveMatch } from "@/lib/ingestion/sources/live-source-utils";

type Stage = { id: string; round: number };
type SectionRoundResolver = (id: string | undefined) => number | null;

// Noon local time keeps the JST calendar date of a fixture without a time.
const PROVISIONAL_KICKOFF_TIME = "12:00";
const FOOTNOTE_MARK_PATTERN = /\[[a-z\d]+\]/gi;
const ROUND_ID_PATTERN = /^Round_(\d+)(?:_|$)/;
const FINALS_STAGES: Stage[] = [
  { id: "Elimination_finals", round: 18 },
  { id: "Semi-finals", round: 19 },
  { id: "Final", round: 20 },
];
const TEAM_SLUG_BY_WIKIPEDIA_NAME: Record<string, string> = {
  Blues: "blues",
  Brumbies: "brumbies",
  Chiefs: "chiefs",
  Crusaders: "crusaders",
  Drua: "fijian-drua",
  Force: "force",
  Highlanders: "highlanders",
  Hurricanes: "hurricanes",
  "Moana Pasifika": "moana-pasifika",
  Reds: "reds",
  Waratahs: "waratahs",
};

// Wikipedia gets the offsets wrong (e.g. Brisbane listed as AEDT, or "AWST
// (UTC+7)"), so the venue's city decides the timezone.
const TIME_ZONE_BY_CITY: Record<string, string> = {
  Auckland: "Pacific/Auckland",
  Ba: "Pacific/Fiji",
  Brisbane: "Australia/Brisbane",
  Canberra: "Australia/Sydney",
  Christchurch: "Pacific/Auckland",
  Dunedin: "Pacific/Auckland",
  Hamilton: "Pacific/Auckland",
  Invercargill: "Pacific/Auckland",
  Lautoka: "Pacific/Fiji",
  Napier: "Pacific/Auckland",
  "New Plymouth": "Pacific/Auckland",
  Perth: "Australia/Perth",
  Suva: "Pacific/Fiji",
  Sydney: "Australia/Sydney",
  Wellington: "Pacific/Auckland",
};

function buildSeasonUrl(season: string) {
  return `https://en.wikipedia.org/wiki/${season}_Super_Rugby_Pacific_season`;
}

function buildRegularMatchesUrl(season: string) {
  return `https://en.wikipedia.org/wiki/List_of_${season}_Super_Rugby_Pacific_matches`;
}

function resolveVenueTimeZone(venue: string | null) {
  const city = venue?.split(",").at(-1)?.trim() ?? "";
  const timeZone = TIME_ZONE_BY_CITY[city] ?? null;

  if (!timeZone) {
    console.warn(
      `Using the page offset for an unknown Super Rugby Pacific venue: ${venue}`,
    );
  }

  return timeZone;
}

function parseKickoffFromBlockText(blockText: string, venue: string | null) {
  const normalized = normalizeWhitespace(blockText);
  const matched = normalized.match(
    /(\d{1,2} [A-Za-z]+ \d{4})\s*(\d{1,2}:\d{2}|TB[AC])\s+(?:[A-Z]+\s+)?\(UTC([+-]\d{1,2})\)/,
  );

  if (!matched) {
    throw new Error(
      `Unable to locate Super Rugby Pacific fixture kickoff text: ${normalized}`,
    );
  }

  const dateText = matched[1]!;
  const kickoffTimeTbd = !matched[2]!.includes(":");
  const timeText = kickoffTimeTbd ? PROVISIONAL_KICKOFF_TIME : matched[2]!;
  const timeZone = resolveVenueTimeZone(venue);

  return {
    kickoffAt: timeZone
      ? localKickoffToUtc(dateText, timeText, timeZone)
      : buildUtcIsoString({
          dateText,
          offsetHours: Number(matched[3]),
          timeText,
        }),
    kickoffTimeTbd,
  };
}

function parseVeventSectionsHtml(
  html: string,
  resolveRound: SectionRoundResolver,
  wikipediaUrl: string | null,
): ParsedLiveMatch[] {
  const $ = load(html);
  let currentRound: number | null = null;
  const results: ParsedLiveMatch[] = [];

  $("div.mw-heading, div.vevent.summary").each((_, element) => {
    const block = $(element);

    if (block.is("div.mw-heading")) {
      currentRound = resolveRound(block.find("h2, h3").attr("id"));
      return;
    }

    if (currentRound === null) {
      return;
    }

    const tables = block.find("table");
    const dateTable = tables.eq(0);
    const matchupTable = tables.eq(1);
    const cells = matchupTable.find("tr").first().find("td");
    const score = parseScoreText(cells.eq(1).text());
    const homeTeamName = normalizeWhitespace(
      cells.eq(0).find("a").last().text(),
    );
    const awayTeamName = normalizeWhitespace(
      cells.eq(2).find("a").last().text(),
    );
    const homeTeamSlug = TEAM_SLUG_BY_WIKIPEDIA_NAME[homeTeamName];
    const awayTeamSlug = TEAM_SLUG_BY_WIKIPEDIA_NAME[awayTeamName];

    if (!homeTeamName || !awayTeamName || !homeTeamSlug || !awayTeamSlug) {
      console.warn(
        `Skipping live match with unknown team: ${homeTeamName} vs ${awayTeamName}`,
      );
      return;
    }

    const venue =
      normalizeWhitespace(
        block
          .find(".location")
          .first()
          .text()
          .replace(FOOTNOTE_MARK_PATTERN, ""),
      ) || null;

    results.push({
      awayScore: score.awayScore,
      awayTeamName,
      awayTeamSlug,
      eventId:
        block.attr("id") ??
        `${currentRound}_${homeTeamName.replace(/\s+/g, "_")}_v_${awayTeamName.replace(/\s+/g, "_")}`,
      homeScore: score.homeScore,
      homeTeamName,
      homeTeamSlug,
      ...parseKickoffFromBlockText(dateTable.text(), venue),
      lineupTableHtml: null,
      rawHtml: $.html(block),
      round: currentRound,
      roundName: null,
      status: score.status,
      venue,
      wikipediaUrl,
    });
  });

  return results;
}

export function parseSuperRugbyPacificLiveHtml(params: {
  regularHtml: string;
  regularWikipediaUrl?: string | null;
  seasonHtml: string;
  seasonWikipediaUrl?: string | null;
}): ParsedLiveMatch[] {
  const stageById = new Map(FINALS_STAGES.map((stage) => [stage.id, stage]));

  return [
    ...parseVeventSectionsHtml(
      params.regularHtml,
      (id) => {
        const matched = id?.match(ROUND_ID_PATTERN);

        return matched?.[1] ? Number(matched[1]) : null;
      },
      params.regularWikipediaUrl ?? null,
    ),
    ...parseVeventSectionsHtml(
      params.seasonHtml,
      (id) => stageById.get(id ?? "")?.round ?? null,
      params.seasonWikipediaUrl ?? null,
    ),
  ];
}

export async function fetchSuperRugbyPacific2027(): Promise<ParsedLiveMatch[]> {
  const seasonUrl = buildSeasonUrl("2027");
  const regularSourceUrl = buildRegularMatchesUrl("2027");

  try {
    const [regularResponse, seasonResponse] = await Promise.all([
      fetchWithPolicy(regularSourceUrl),
      fetchWithPolicy(seasonUrl),
    ]);
    const [regularHtml, seasonHtml] = await Promise.all([
      regularResponse.text(),
      seasonResponse.text(),
    ]);

    return parseSuperRugbyPacificLiveHtml({
      regularHtml,
      regularWikipediaUrl: regularSourceUrl,
      seasonHtml,
      seasonWikipediaUrl: seasonUrl,
    });
  } catch (error) {
    if (isMissingWikipediaPage(error)) {
      return [];
    }

    throw error;
  }
}
