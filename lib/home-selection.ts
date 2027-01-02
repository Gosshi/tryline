import type {
  CalendarMatch,
  RecentlyReviewedCompetitionGroup,
  RecentlyReviewedMatch,
  UpcomingMatch,
} from "@/lib/db/queries/matches";

export function selectHomeTickerMatches(
  matches: readonly CalendarMatch[],
  now: Date,
): CalendarMatch[] {
  const unique = [
    ...new Map(matches.map((match) => [match.id, match])).values(),
  ];
  const kickoff = (match: CalendarMatch) => new Date(match.kickoffAt).getTime();
  const results = unique
    .filter((match) => match.status === "finished")
    .sort((left, right) => kickoff(right) - kickoff(left));
  const upcoming = unique
    .filter(
      (match) => match.status === "scheduled" && kickoff(match) > now.getTime(),
    )
    .sort((left, right) => kickoff(left) - kickoff(right));
  // Reserve four slots for each side of kickoff; fill shortages from the other.
  const resultCount = Math.min(
    results.length,
    Math.max(4, 8 - upcoming.length),
  );
  return [
    ...results.slice(0, resultCount),
    ...upcoming.slice(0, 8 - resultCount),
  ];
}

/** 先頭の大きな試合と、その下の 4 試合ぶん。 */
export function selectHomeFutureMatches({
  weekMatches,
  upcomingMatches,
  now,
}: {
  weekMatches: readonly CalendarMatch[];
  upcomingMatches: readonly UpcomingMatch[];
  now: Date;
}): UpcomingMatch[] {
  const matches = new Map<string, UpcomingMatch>();
  const byKickoff = (left: UpcomingMatch, right: UpcomingMatch) =>
    Date.parse(left.kickoffAt) - Date.parse(right.kickoffAt);

  for (const match of [
    ...[...weekMatches].sort(byKickoff),
    ...[...upcomingMatches].sort(byKickoff),
  ]) {
    if (
      match.status === "scheduled" &&
      Date.parse(match.kickoffAt) > now.getTime() &&
      !matches.has(match.id)
    ) {
      matches.set(match.id, match);
    }
  }

  return [...matches.values()].slice(0, 5);
}

export function selectHomeReviews(
  groups: readonly RecentlyReviewedCompetitionGroup[],
): RecentlyReviewedMatch[] {
  const sorted = groups
    .flatMap((group) => [group.hero, ...group.compact])
    .sort(
      (left, right) =>
        new Date(right.recapGeneratedAt).getTime() -
        new Date(left.recapGeneratedAt).getTime(),
    );
  const seen = new Set<string>();
  return sorted
    .filter((match) => {
      if (seen.has(match.id)) return false;
      seen.add(match.id);
      return true;
    })
    .slice(0, 4);
}
