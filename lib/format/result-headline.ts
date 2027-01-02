import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamPosterName } from "@/lib/format/team-kit";

import type { MatchListItem } from "@/lib/db/queries/matches";

/** 勝ったチームの短い名前。引き分けとスコアなしは null。 */
export function getWinnerName(match: MatchListItem): string | null {
  const { awayScore, homeScore } = match;

  if (homeScore === null || awayScore === null || homeScore === awayScore) {
    return null;
  }

  const winner = homeScore > awayScore ? match.homeTeam : match.awayTeam;

  return getTeamPosterName({ ...winner, name: getTeamDisplayName(winner) });
}

/** スコアの下に置く 1 行。結果が分かる文なので、スコアを隠すときは出さない。 */
export function getResultHeadline(match: MatchListItem): string | null {
  const { awayScore, homeScore } = match;

  if (homeScore === null || awayScore === null) return null;
  if (homeScore === awayScore) return "引き分け";

  return `${getWinnerName(match)} ${Math.abs(homeScore - awayScore)}点差で勝利`;
}
