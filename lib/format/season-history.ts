import type { StandingRow } from "@/lib/db/queries/standings";

/** 総当たりの順位だけで優勝が決まる大会。プレーオフのある大会は入れない。 */
const ROUND_ROBIN_FAMILIES = new Set(["rugby-championship", "six-nations"]);

export function isRoundRobinFamily(family: string): boolean {
  return ROUND_ROBIN_FAMILIES.has(family);
}

/** 終わった年の最終順位だけを返す。試合数がそろっていなければ空。 */
export function getFinalRanking(
  standings: StandingRow[],
  isSeasonOver: boolean,
): Array<StandingRow & { teamSlug: string }> {
  const played = standings[0]?.played ?? 0;

  return isSeasonOver &&
    played > 0 &&
    standings.every((row) => row.played === played && row.teamSlug)
    ? standings.map((row) => ({ ...row, teamSlug: row.teamSlug! }))
    : [];
}
