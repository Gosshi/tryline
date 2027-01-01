import { isJapanMatch } from "@/lib/format/season-summary";

import type { MatchListItem } from "@/lib/db/queries/matches";

function pairing(match: MatchListItem): string {
  return [match.homeTeam.slug, match.awayTeam.slug].sort().join(":");
}

const jstMonthDay = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "long",
  day: "numeric",
});

export function getWatchReasons({
  matches,
  previousSeasonMatches,
  rwcMatches,
}: {
  matches: MatchListItem[];
  previousSeasonMatches: MatchListItem[];
  rwcMatches: MatchListItem[];
}): Record<string, string> {
  const previousByPair = new Map(
    previousSeasonMatches
      .filter((match) => match.status === "finished")
      .map((match) => [pairing(match), match]),
  );
  const japanPoolMatches = rwcMatches.filter(
    (match) => match.status === "scheduled" && isJapanMatch(match),
  );
  const reasons: Record<string, string> = {};

  for (const match of matches) {
    if (match.status !== "scheduled") continue;
    const previous = previousByPair.get(pairing(match));
    if (
      previous &&
      previous.homeScore !== null &&
      previous.awayScore !== null
    ) {
      const margin = Math.abs(previous.homeScore - previous.awayScore);
      if (margin <= 7) {
        reasons[match.id] =
          margin === 0 ? "前回大会は引き分け" : `前回大会は${margin}点差の接戦`;
        continue;
      }
    }

    for (const rwcMatch of japanPoolMatches) {
      const opponent =
        rwcMatch.homeTeam.slug === "japan"
          ? rwcMatch.awayTeam
          : rwcMatch.homeTeam;
      if (
        opponent.slug === match.homeTeam.slug ||
        opponent.slug === match.awayTeam.slug
      ) {
        const date = jstMonthDay.format(new Date(rwcMatch.kickoffAt));
        reasons[match.id] = `W杯で日本と戦う${opponent.name}が登場（${date}）`;
        break;
      }
    }
  }

  return reasons;
}
