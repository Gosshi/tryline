import { describe, expect, it } from "vitest";

import {
  selectHomeFutureMatches,
  selectHomeReviews,
  selectHomeTickerMatches,
} from "@/lib/home-selection";

import type {
  CalendarMatch,
  RecentlyReviewedCompetitionGroup,
  RecentlyReviewedMatch,
} from "@/lib/db/queries/matches";

const now = new Date("2026-10-04T03:00:00.000Z");

function match(
  id: string,
  kickoffAt: string,
  status: CalendarMatch["status"] = "scheduled",
): CalendarMatch {
  return {
    id,
    kickoffAt,
    kickoffTimeTbd: false,
    status,
    competition: {
      family: "league-one",
      name: "League One",
      season: "2026-27",
      slug: "league-one-2026-27",
    },
    homeTeam: { slug: "toulouse", name: "トゥールーズ", shortCode: "TOU" },
    awayTeam: { slug: "montpellier", name: "モンペリエ", shortCode: "MHR" },
    homeScore: status === "finished" ? 40 : null,
    awayScore: status === "finished" ? 18 : null,
    hasPreview: false,
    hasRecap: status === "finished",
    hasBroadcasts: false,
    venue: null,
    round: 5,
    roundName: null,
    poolName: null,
  };
}

const future = (index: number) =>
  match(
    `future-${index}`,
    `2026-10-${String(index + 4).padStart(2, "0")}T10:00:00.000Z`,
  );
const result = (index: number) =>
  match(`result-${index}`, `2026-10-0${index}T01:00:00.000Z`, "finished");
const ids = (matches: { id: string }[]) => matches.map(({ id }) => id);

describe("selectHomeTickerMatches", () => {
  it("limits 20 inputs to eight, keeping recent results and next fixtures in order", () => {
    const results = Array.from({ length: 10 }, (_, index) =>
      match(
        `result-${index}`,
        new Date(now.getTime() - (index + 1) * 3600000).toISOString(),
        "finished",
      ),
    );
    const upcoming = Array.from({ length: 10 }, (_, index) =>
      match(
        `next-${index}`,
        new Date(now.getTime() + (index + 1) * 3600000).toISOString(),
      ),
    );
    const input = [...upcoming, ...results].reverse();
    const original = [...input];
    expect(ids(selectHomeTickerMatches(input, now))).toEqual([
      "result-0",
      "result-1",
      "result-2",
      "result-3",
      "next-0",
      "next-1",
      "next-2",
      "next-3",
    ]);
    expect(input).toEqual(original);
  });

  it.each(["finished", "scheduled"] as const)(
    "fills all eight slots when only %s matches exist",
    (status) => {
      const input = Array.from({ length: 20 }, (_, index) =>
        match(
          String(index),
          new Date(
            now.getTime() +
              (status === "finished" ? -1 : 1) * (index + 1) * 3600000,
          ).toISOString(),
          status,
        ),
      ).reverse();
      expect(ids(selectHomeTickerMatches(input, now))).toEqual(
        Array.from({ length: 8 }, (_, index) => String(index)),
      );
    },
  );

  it("deduplicates and excludes cancelled or already-started unfinished matches", () => {
    const input = [
      result(1),
      result(1),
      future(1),
      future(1),
      match("cancelled", future(1).kickoffAt, "cancelled"),
      match("live", now.toISOString(), "in_progress"),
    ];
    expect(ids(selectHomeTickerMatches(input, now))).toEqual([
      "result-1",
      "future-1",
    ]);
    expect(selectHomeTickerMatches([], now)).toEqual([]);
  });
});

describe("selectHomeFutureMatches", () => {
  const select = (weekMatches: CalendarMatch[], upcomingMatches: CalendarMatch[] = []) =>
    ids(selectHomeFutureMatches({ now, upcomingMatches, weekMatches }));

  it("takes the earliest five future matches without changing the input", () => {
    const weekMatches = [6, 2, 5, 1, 4, 3].map(future);
    const original = [...weekMatches];
    expect(select(weekMatches)).toEqual([1, 2, 3, 4, 5].map((n) => `future-${n}`));
    expect(weekMatches).toEqual(original);
  });

  it("fills a short week with distinct upcoming matches", () => {
    expect(
      select([future(1), future(1)], [future(3), future(1), future(2), future(2)]),
    ).toEqual(["future-1", "future-2", "future-3"]);
  });

  it("leaves out finished, started and cancelled matches", () => {
    expect(
      select([
        result(3),
        match("live", now.toISOString(), "in_progress"),
        match("cancelled", future(1).kickoffAt, "cancelled"),
      ]),
    ).toEqual([]);
  });
});

function review(index: number): RecentlyReviewedMatch {
  return {
    ...result(index),
    recapGeneratedAt: `2026-10-0${index}T02:00:00.000Z`,
    recapExcerpt: "試合を振り返る最初の一文です。続きの一文です。",
  };
}

function group(
  hero: RecentlyReviewedMatch,
  compact: RecentlyReviewedMatch[] = [],
): RecentlyReviewedCompetitionGroup {
  return {
    hero,
    compact,
    competition: hero.competition,
    latestReviewAt: hero.recapGeneratedAt,
    round: 5,
    roundName: null,
    poolName: null,
  };
}

describe("selectHomeReviews", () => {
  it.each([0, 1, 2, 5])(
    "sorts %i reviews by generation time and selects at most four",
    (count) => {
      const reviews = Array.from({ length: count }, (_, index) =>
        review(index + 1),
      );
      const groups = count ? [group(reviews[0]!, reviews.slice(1))] : [];
      expect(ids(selectHomeReviews(groups))).toEqual(
        [...reviews]
          .reverse()
          .slice(0, 4)
          .map(({ id }) => id),
      );
      expect(groups[0]?.hero).toBe(reviews[0]);
    },
  );

  it("mixes heroes and compact reviews across competitions rather than sorting by group time", () => {
    const groups = [
      group(review(2), [review(5), review(1)]),
      group(review(4), [review(3)]),
    ];
    expect(ids(selectHomeReviews(groups))).toEqual([
      "result-5",
      "result-4",
      "result-3",
      "result-2",
    ]);
  });

  it("does not show the same review twice", () => {
    expect(
      ids(
        selectHomeReviews([
          group(review(4), [review(4), review(3)]),
          group(review(3), [review(2)]),
        ]),
      ),
    ).toEqual(["result-4", "result-3", "result-2"]);
  });
});
