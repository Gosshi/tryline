import { ImageResponse } from "next/og";

import { getMatchEventsForMatch } from "@/lib/db/queries/match-events";
import { getMatchById } from "@/lib/db/queries/matches";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { buildScoringFigure } from "@/lib/format/scoring-figure";
import { getTeamBadgeText, getTeamKitOrNull } from "@/lib/format/team-kit";
import { isUuid } from "@/lib/ids";
import { loadGoogleFont } from "@/lib/seo/google-font";
import { MATCH_OG_SIZE, MatchOgCard } from "@/lib/seo/match-og-card";

import type { MatchOgCardProps } from "@/lib/seo/match-og-card";

type RouteContext = { params: Promise<{ id: string }> };

const FIXED_TEXT =
  "Tryline日本時間時刻未定試合終了中延期止ほか月()月火水木金土日FulltimeLiveCancelledPostponedTimeTBCJSTDGPTSunMonTueWedThuFriSatJanFebMarAprMayJunJulAugSepOctNovDec0123456789:+-–/ ";

function fallback(request: Request): Response {
  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: new URL("/og-image.png", request.url).toString(),
    },
    status: 302,
  });
}

async function loadCard(
  id: string,
  language: "en" | "ja",
): Promise<MatchOgCardProps | null> {
  const [match, events] = await Promise.all([
    getMatchById(id),
    getMatchEventsForMatch(id),
  ]);
  if (!match) return null;

  const toTeam = (team: typeof match.homeTeam) => ({
    name: language === "en" ? (team.englishName ?? team.name) : team.name,
    shortCode: team.shortCode,
    slug: team.slug,
  });

  return {
    away: toTeam(match.awayTeam),
    awayScore: match.awayScore,
    competition:
      language === "en"
        ? formatCompetitionTitle(
            match.competition.name,
            match.competition.season,
            "en",
          )
        : formatCompetitionTitle(match.competition, match.competition.season),
    home: toTeam(match.homeTeam),
    homeScore: match.homeScore,
    kickoffAt: match.kickoffAt,
    kickoffTimeTbd: match.kickoffTimeTbd,
    language,
    scoring: buildScoringFigure({
      awayScore: match.awayScore,
      awayTeamId: match.awayTeamId,
      events,
      homeScore: match.homeScore,
      homeTeamId: match.homeTeamId,
      status: match.status,
    }),
    status: match.status,
  };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return fallback(request);

  const language =
    new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ja";

  try {
    const card = await loadCard(id, language);
    if (!card) return fallback(request);

    const text = [
      FIXED_TEXT,
      card.competition,
      card.home.name,
      card.away.name,
      card.home.shortCode,
      card.away.shortCode,
      getTeamKitOrNull(card.home.slug)?.label,
      getTeamKitOrNull(card.away.slug)?.label,
      getTeamBadgeText(card.home.slug, ""),
      getTeamBadgeText(card.away.slug, ""),
    ].join("");
    const fonts = (
      await Promise.all([
        loadGoogleFont("Outfit", text.replace(/[^\x20-\x7e]/g, "")),
        loadGoogleFont("Noto Sans JP", text),
      ])
    ).filter((font) => font !== null);

    return new ImageResponse(<MatchOgCard {...card} />, {
      ...MATCH_OG_SIZE,
      ...(fonts.length > 0 ? { fonts } : {}),
      headers: {
        // 得点の記録は点数より遅れて入ることがある。そろうまでは短く持つ。
        "Cache-Control":
          card.status === "finished" && !card.scoring
            ? "public, s-maxage=600"
            : "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error("[og-match] failed to render", { error, id });
    return fallback(request);
  }
}
