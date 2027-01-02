import { mapNextReadMatch } from "@/lib/api/v1/match-view";
import { apiSuccess, PUBLIC_CACHE_CONTROL } from "@/lib/api/v1/response";
import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";
import {
  listFamilies,
  listSeasonsByFamily,
  type CompetitionRow,
} from "@/lib/db/queries/competitions";
import {
  getSingleNationCompetitionIds,
  listMatchesForCompetition,
} from "@/lib/db/queries/matches";
import { getCompetitionDisplayName } from "@/lib/format/competition";
import { formatKickoffJstDate } from "@/lib/format/kickoff";
import { getSeasonProgress } from "@/lib/format/season-progress";
import { listSeasonTeams } from "@/lib/format/season-teams";
import { resolveTeamKit } from "@/lib/format/team-kit";

import type { V1Competition, V1CompetitionsData } from "@/lib/api/v1/types";

type SeasonView = Pick<V1Competition, "next_match" | "progress" | "teams">;

const EMPTY_VIEW: SeasonView = { next_match: null, progress: null, teams: [] };

/** 一覧で色や次の試合を見せるのは、更新を続けていて、まだ終わっていない大会だけ。 */
function isOpenSeason(season: CompetitionRow, today: string): boolean {
  return (
    season.matchCount > 0 &&
    season.seasonStatus !== "not_held" &&
    !isRetiredCompetitionFamily(season.family) &&
    (season.endDate === null || season.endDate >= today)
  );
}

async function getSeasonView(
  season: CompetitionRow,
  suppressFlags: boolean,
  nowIso: string,
): Promise<SeasonView> {
  const matches = await listMatchesForCompetition(season.slug);
  const progress = getSeasonProgress(matches, season.totalRounds);
  const nextMatch = matches.find(
    (match) => match.status === "scheduled" && match.kickoffAt > nowIso,
  );

  return {
    next_match: nextMatch
      ? mapNextReadMatch(nextMatch, {
          competition: season,
          hasRecap: false,
          suppressFlags,
        })
      : null,
    progress: progress && {
      completed_rounds: progress.completedRounds,
      total_rounds: progress.totalRounds,
    },
    teams: listSeasonTeams(matches).map(({ slug }) => ({
      ground: resolveTeamKit(slug).ground,
      slug,
    })),
  };
}

export async function GET() {
  const nowIso = new Date().toISOString();
  const today = formatKickoffJstDate(nowIso).slice(0, 10);
  const families = await listFamilies();
  const seasons = (
    await Promise.all(families.map((family) => listSeasonsByFamily(family)))
  ).flat();
  const openSeasons = seasons.filter((season) => isOpenSeason(season, today));
  const singleNationIds = await getSingleNationCompetitionIds(
    openSeasons.map(({ id }) => id),
  );
  const views = new Map(
    await Promise.all(
      openSeasons.map(
        async (season) =>
          [
            season.id,
            await getSeasonView(season, singleNationIds.has(season.id), nowIso),
          ] as const,
      ),
    ),
  );
  const competitions: V1Competition[] = seasons.map((competition) => ({
    ...(views.get(competition.id) ?? EMPTY_VIEW),
    end_date: competition.endDate,
    family: competition.family,
    match_count: competition.matchCount,
    name: getCompetitionDisplayName(competition),
    retired: isRetiredCompetitionFamily(competition.family),
    season: competition.season,
    slug: competition.slug,
    start_date: competition.startDate,
  }));
  const data: V1CompetitionsData = { competitions };

  return apiSuccess(data, PUBLIC_CACHE_CONTROL);
}
