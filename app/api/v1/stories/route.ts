import {
  apiError,
  apiSuccess,
  PUBLIC_CACHE_CONTROL,
} from "@/lib/api/v1/response";
import { buildNewsItems } from "@/lib/api/v1/stories";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { getPublishedContentForMatch } from "@/lib/db/queries/match-content";
import {
  getMatchesInRange,
  getSingleNationCompetitionIds,
  type CalendarMatch,
} from "@/lib/db/queries/matches";
import {
  getStorySourcedFactsForMatches,
  type StorySourcedFact,
} from "@/lib/db/queries/sourced-facts";
import { getCompetitionDisplayName } from "@/lib/format/competition";
import { getTeamColorOrNull } from "@/lib/format/team-identity";
import {
  formatJstWeekRangeLabel,
  getCurrentJstWeekRangeUtc,
} from "@/lib/format/week";
import {
  parseMarkdown,
  splitRecapForPaywall,
} from "@/lib/match-content/markdown";
import { isSampleMatch } from "@/lib/sample-matches";
import { SITE_URL } from "@/lib/site";
import { truncateAtSentenceBoundary } from "@/lib/text";

import type {
  V1CalendarMatch,
  V1MatchStories,
  V1StoriesData,
  V1StoryItem,
  V1StoryItemType,
} from "@/lib/api/v1/types";
import type { PublishedMatchContent } from "@/lib/db/queries/match-content";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1_000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1_000;
const MATCH_LIMIT = 12;
const MAX_STORY_ITEMS_PER_MATCH = 9;

function parseDate(value: string): number | null {
  if (!DATE_PATTERN.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const utcMs = Date.UTC(year!, month! - 1, day!);

  return new Date(utcMs).toISOString().slice(0, 10) === value ? utcMs : null;
}

function resolveRange(request: Request):
  | {
      endUtcIso: string;
      from: string;
      isDefaultRange: boolean;
      label: string;
      startUtcIso: string;
      to: string;
    }
  | { error: string } {
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (from === null && to === null) {
    const range = getCurrentJstWeekRangeUtc();

    return {
      endUtcIso: range.endUtcIso,
      from: range.weekStartJst,
      isDefaultRange: true,
      label: formatJstWeekRangeLabel(range.weekStartJst),
      startUtcIso: range.startUtcIso,
      to: range.weekEndJst,
    };
  }

  if (from === null || to === null) {
    return { error: "from and to must be provided together" };
  }

  const fromMs = parseDate(from);
  const toMs = parseDate(to);

  if (fromMs === null || toMs === null) {
    return { error: "from and to must be valid ISO 8601 dates" };
  }

  if (fromMs > toMs) {
    return { error: "from must be on or before to" };
  }

  if ((toMs - fromMs) / DAY_MS > 31) {
    return { error: "date range must not exceed 31 days" };
  }

  return {
    endUtcIso: new Date(toMs + DAY_MS - JST_OFFSET_MS).toISOString(),
    from,
    isDefaultRange: false,
    label: formatJstWeekRangeLabel(from),
    startUtcIso: new Date(fromMs - JST_OFFSET_MS).toISOString(),
    to,
  };
}

function mapMatch(
  match: CalendarMatch,
  suppressFlags: boolean,
): V1CalendarMatch {
  return {
    away_team: {
      color: getTeamColorOrNull(match.awayTeam.slug),
      flag_code: suppressFlags ? null : (match.awayTeam.flagCode ?? null),
      id: match.awayTeam.id ?? null,
      name: match.awayTeam.name,
      score: match.awayScore,
      short_code: match.awayTeam.shortCode,
      slug: match.awayTeam.slug,
    },
    broadcast_jp_url: match.broadcastJpUrl ?? null,
    competition: {
      name: getCompetitionDisplayName(match.competition),
      season: match.competition.season,
      slug: match.competition.slug,
    },
    has_broadcasts: match.hasBroadcasts,
    has_preview: match.hasPreview,
    has_recap: match.hasRecap,
    home_team: {
      color: getTeamColorOrNull(match.homeTeam.slug),
      flag_code: suppressFlags ? null : (match.homeTeam.flagCode ?? null),
      id: match.homeTeam.id ?? null,
      name: match.homeTeam.name,
      score: match.homeScore,
      short_code: match.homeTeam.shortCode,
      slug: match.homeTeam.slug,
    },
    id: match.id,
    kickoff_utc: match.kickoffAt,
    kickoff_time_tbd: match.kickoffTimeTbd ?? false,
    status: match.status,
  };
}

function matchupTitle(match: CalendarMatch): string {
  return `${match.homeTeam.name} vs ${match.awayTeam.name}`;
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function summarizeMarkdown(markdown: string): string | null {
  const firstParagraph = parseMarkdown(markdown).find(
    (block) => block.type === "paragraph",
  );
  const source =
    firstParagraph?.type === "paragraph" ? firstParagraph.text : markdown;
  const summary = truncateAtSentenceBoundary(stripInlineMarkdown(source), 120);

  return summary.length > 0 ? summary : null;
}

function buildImageUrls(
  matchId: string,
  type: V1StoryItemType,
  publishedAt: string,
): V1StoryItem["image"] {
  const version = Math.max(
    0,
    Math.floor(new Date(publishedAt).getTime() / 1_000),
  );
  const base = `/api/og?type=story&match=${encodeURIComponent(
    matchId,
  )}&item=${type}&v=${version}`;

  return {
    landscape_url: `${SITE_URL}${base}&orientation=landscape`,
    portrait_url: `${SITE_URL}${base}&orientation=portrait`,
  };
}

function buildContentItem(
  match: CalendarMatch,
  type: "preview" | "recap",
  content: PublishedMatchContent,
  premiumRequired: boolean,
  summaryMarkdown: string,
): V1StoryItem {
  const label = type === "preview" ? "プレビュー" : "レビュー";

  return {
    contains_result: type === "recap",
    destination: {
      type: "match",
      url: `${SITE_URL}/matches/${match.id}`,
    },
    id: `${match.id}:${type}`,
    image: buildImageUrls(match.id, type, content.generatedAt),
    premium_required: premiumRequired,
    published_at: content.generatedAt,
    source_domain: null,
    source_url: null,
    summary: summarizeMarkdown(summaryMarkdown),
    title: `${label}｜${matchupTitle(match)}`,
    type,
  };
}

function buildResultItem(match: CalendarMatch): V1StoryItem | null {
  if (
    match.status !== "finished" ||
    match.homeScore === null ||
    match.awayScore === null
  ) {
    return null;
  }

  const publishedAt = match.updatedAt ?? match.kickoffAt;

  return {
    contains_result: true,
    destination: {
      type: "match",
      url: `${SITE_URL}/matches/${match.id}`,
    },
    id: `${match.id}:result`,
    image: buildImageUrls(match.id, "result", publishedAt),
    premium_required: false,
    published_at: publishedAt,
    source_domain: null,
    source_url: null,
    summary: `${match.homeTeam.name} ${match.homeScore}-${match.awayScore} ${match.awayTeam.name}`,
    title: `試合結果｜${matchupTitle(match)}`,
    type: "result",
  };
}

async function buildMatchStories(
  match: CalendarMatch,
  sourcedFacts: StorySourcedFact[],
  singleNationCompetitionIds: Set<string>,
): Promise<V1MatchStories | null> {
  if (match.status === "cancelled") {
    return null;
  }

  const content = await getPublishedContentForMatch(match.id);
  const items: V1StoryItem[] = [];

  if (content.preview) {
    items.push(
      buildContentItem(
        match,
        "preview",
        content.preview,
        false,
        content.preview.contentMdJa,
      ),
    );
  }

  items.push(...buildNewsItems(match, sourcedFacts, "pre"));

  if (match.status !== "postponed") {
    const result = buildResultItem(match);

    if (result) {
      items.push(result);
    }

    if (content.recap) {
      const sampleMatch = await isSampleMatch(match.id);
      const recapSplit = splitRecapForPaywall(content.recap.contentMdJa);
      const premiumRequired = Boolean(
        PREMIUM_SALES_ENABLED && !sampleMatch && recapSplit.hasLocked && recapSplit.lockedMd,
      );

      items.push(
        buildContentItem(
          match,
          "recap",
          content.recap,
          premiumRequired,
          recapSplit.freeMd,
        ),
      );
    }

    items.push(...buildNewsItems(match, sourcedFacts, "post"));
  }

  if (items.length === 0) {
    return null;
  }

  return {
    items: items.slice(0, MAX_STORY_ITEMS_PER_MATCH),
    match: mapMatch(
      match,
      match.competition.id !== undefined &&
        singleNationCompetitionIds.has(match.competition.id),
    ),
    updated_at: items
      .map((item) => item.published_at)
      .sort((a, b) => b.localeCompare(a))[0]!,
  };
}

function isStoryCandidate(match: CalendarMatch): boolean {
  if (match.status === "cancelled") {
    return false;
  }

  if (match.status === "postponed") {
    return match.hasPreview;
  }

  return (
    match.hasPreview ||
    match.hasRecap ||
    (match.status === "finished" &&
      match.homeScore !== null &&
      match.awayScore !== null)
  );
}

function hasRecapStory(story: V1MatchStories): boolean {
  return story.items.some((item) => item.type === "recap");
}

async function buildStoriesForMatches(matches: CalendarMatch[]) {
  const [sourcedFacts, singleNationCompetitionIds] = await Promise.all([
    getStorySourcedFactsForMatches(matches.map((match) => match.id)),
    getSingleNationCompetitionIds(
      matches.flatMap((match) =>
        match.competition.id ? [match.competition.id] : [],
      ),
    ),
  ]);

  return (
    await Promise.all(
      matches.map((match) =>
        buildMatchStories(match, sourcedFacts, singleNationCompetitionIds),
      ),
    )
  ).filter((story): story is V1MatchStories => story !== null);
}

export async function GET(request: Request) {
  const range = resolveRange(request);

  if ("error" in range) {
    return apiError(range.error, 400, PUBLIC_CACHE_CONTROL);
  }

  const matches = await getMatchesInRange(range.startUtcIso, range.endUtcIso);
  const candidates = matches.filter(isStoryCandidate).slice(0, MATCH_LIMIT);
  const matchStories = await buildStoriesForMatches(candidates);

  if (range.isDefaultRange && !matchStories.some(hasRecapStory)) {
    const previousRangeStart = new Date(
      new Date(range.startUtcIso).getTime() - 7 * DAY_MS,
    ).toISOString();
    const previousMatches = await getMatchesInRange(
      previousRangeStart,
      range.startUtcIso,
    );
    const carriedMatch = previousMatches
      .filter((match) => isStoryCandidate(match) && match.hasRecap)
      .at(-1);

    if (carriedMatch) {
      const carriedStories = await buildStoriesForMatches([carriedMatch]);
      const carriedStory = carriedStories.find(hasRecapStory);

      if (carriedStory) {
        matchStories.push(carriedStory);
      }
    }
  }

  const data: V1StoriesData = {
    matches: matchStories,
    week: {
      from: range.from,
      label: range.label,
      to: range.to,
    },
  };

  return apiSuccess(data, PUBLIC_CACHE_CONTROL);
}
