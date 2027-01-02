import type { MatchListItem } from "@/lib/db/queries/matches";

export type SeasonProgress = {
  completedRounds: number;
  nextMatch: MatchListItem | null;
  nextRound: number;
  totalRounds: number;
};

/** 終わった節の数と、次に始まる試合。 */
export function getSeasonProgress(
  matches: MatchListItem[],
  totalRounds: number | null,
): SeasonProgress | null {
  const matchesByRound = new Map<number, MatchListItem[]>();

  for (const match of matches) {
    if (match.round === null) {
      continue;
    }

    const roundMatches = matchesByRound.get(match.round) ?? [];
    roundMatches.push(match);
    matchesByRound.set(match.round, roundMatches);
  }

  if (matchesByRound.size === 0) {
    return null;
  }

  const rounds = [...matchesByRound.entries()].sort(
    ([left], [right]) => left - right,
  );
  const completedRounds = rounds.filter(([, roundMatches]) =>
    roundMatches.every((match) => match.status === "finished"),
  ).length;
  const nextRound = rounds.find(([, roundMatches]) =>
    roundMatches.some((match) => match.status !== "finished"),
  );

  return {
    completedRounds,
    nextMatch: nextRound
      ? ([...nextRound[1]].sort((left, right) =>
          left.kickoffAt.localeCompare(right.kickoffAt),
        )[0] ?? null)
      : null,
    nextRound: nextRound?.[0] ?? rounds.at(-1)?.[0] ?? 0,
    totalRounds: totalRounds ?? rounds.length,
  };
}
