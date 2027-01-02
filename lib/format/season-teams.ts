import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamKitOrNull } from "@/lib/format/team-kit";

import type { MatchListItem } from "@/lib/db/queries/matches";

export type SeasonTeam = { name: string; shortCode: string; slug: string };

/** 日程に出てくるチームを名前順で返す。未定の枠など、色を決めていない相手は除く。 */
export function listSeasonTeams(matches: MatchListItem[]): SeasonTeam[] {
  const teams = new Map<string, SeasonTeam>();

  for (const match of matches) {
    for (const team of [match.homeTeam, match.awayTeam]) {
      if (getTeamKitOrNull(team.slug)) {
        teams.set(team.slug, {
          name: getTeamDisplayName(team),
          shortCode: team.shortCode,
          slug: team.slug,
        });
      }
    }
  }

  return [...teams.values()].sort((left, right) =>
    left.name.localeCompare(right.name, "ja"),
  );
}
