import { describe, expect, it } from "vitest";

import { buildScoringFigure } from "@/lib/format/scoring-figure";

import type { MatchEventRow } from "@/lib/db/queries/match-events";

type EventInput = [type: string, minute: number | null, penaltyTry?: boolean];
function events(teamId: string, rows: EventInput[]): MatchEventRow[] {
  return rows.map(([type, minute, isPenaltyTry = false], index) => ({
    id: `${teamId}-${index}`,
    type,
    minute,
    isPenaltyTry,
    playerName: "",
    points: null,
    teamId,
  }));
}

const pg = (minute: number | null) => ({ kind: "penalty_goal", minute });
const attempt = (
  minute: number | null,
  converted = false,
  isPenaltyTry = false,
) => ({ minute, converted, isPenaltyTry });
const finalInput = {
  status: "finished" as const,
  homeTeamId: "home",
  awayTeamId: "away",
  homeScore: 11,
  awayScore: 12,
  events: [
    ...events("home", [
      ["try", 58],
      ["penalty", 38],
      ["penalty_goal", 17],
    ]),
    ...events("away", [
      ["penalty_goal", 34],
      ["penalty_goal", 19],
      ["penalty_goal", 3],
      ["penalty_goal", 13],
    ]),
  ],
};

describe("scoring figure data", () => {
  it("matches the New Zealand vs South Africa final SVG", () => {
    expect(buildScoringFigure(finalInput)).toEqual({
      home: { score: 11, kicks: [pg(17), pg(38)], tries: [attempt(58)] },
      away: { score: 12, kicks: [pg(3), pg(13), pg(19), pg(34)], tries: [] },
    });
  });

  it("matches the conversion marks in the Argentina vs New Zealand SVG", () => {
    const awayTries = [11, 17, 40, 42, 49, 62, 73];
    const result = buildScoringFigure({
      ...finalInput,
      homeScore: 6,
      awayScore: 44,
      events: [
        ...events("home", [
          ["penalty_goal", 5],
          ["penalty_goal", 35],
        ]),
        ...events("away", [
          ...awayTries.map((minute): EventInput => ["try", minute]),
          ["conversion", 50],
          ["conversion", 43],
          ["conversion", 12],
          ["penalty_goal", 38],
        ]),
      ],
    });
    expect(result).toEqual({
      home: { score: 6, kicks: [pg(5), pg(35)], tries: [] },
      away: {
        score: 44,
        kicks: [pg(38)],
        tries: awayTries.map((minute) =>
          attempt(minute, [11, 42, 49].includes(minute)),
        ),
      },
    });
  });

  it("matches the England vs South Africa SVG including the drop goal", () => {
    expect(
      buildScoringFigure({
        ...finalInput,
        homeScore: 15,
        awayScore: 16,
        events: [
          ...events("home", [
            ["drop_goal", 53],
            ["penalty_goal", 38],
            ["penalty_goal", 24],
            ["penalty_goal", 2],
            ["penalty_goal", 10],
          ]),
          ...events("away", [
            ["try", 69],
            ["conversion", 69],
            ["penalty_goal", 78],
            ["penalty_goal", 21],
            ["penalty_goal", 35],
          ]),
        ],
      }),
    ).toEqual({
      home: {
        score: 15,
        kicks: [
          pg(2),
          pg(10),
          pg(24),
          pg(38),
          { kind: "drop_goal", minute: 53 },
        ],
        tries: [],
      },
      away: {
        score: 16,
        kicks: [pg(21), pg(35), pg(78)],
        tries: [attempt(69, true)],
      },
    });
  });

  it.each(["scheduled", "in_progress", "cancelled", "postponed"] as const)(
    "rejects a %s match",
    (status) => {
      expect(buildScoringFigure({ ...finalInput, status })).toBeNull();
    },
  );

  it.each([
    { homeScore: null },
    { awayScore: null },
    { events: [] },
    {
      events: [
        ...finalInput.events,
        ...events("third-team", [["yellow_card", 1]]),
      ],
    },
  ])(
    "rejects missing scores, missing events or third-team events (%#)",
    (overrides) => {
      expect(buildScoringFigure({ ...finalInput, ...overrides })).toBeNull();
    },
  );

  it("rejects an event total three points off the final score", () => {
    expect(buildScoringFigure({ ...finalInput, homeScore: 14 })).toBeNull();
  });

  it("rejects more conversions than convertible tries, even with matching totals", () => {
    expect(
      buildScoringFigure({
        ...finalInput,
        homeScore: 9,
        awayScore: 0,
        events: events("home", [
          ["try", 17, true],
          ["conversion", 18],
        ]),
      }),
    ).toBeNull();
  });

  it("marks a seven-point penalty try without conversion", () => {
    expect(
      buildScoringFigure({
        ...finalInput,
        homeScore: 7,
        awayScore: 0,
        events: events("home", [["try", 17, true]]),
      })?.home.tries,
    ).toEqual([attempt(17, false, true)]);
  });

  it("falls back to the oldest eligible try and sorts unknown minutes last", () => {
    expect(
      buildScoringFigure({
        ...finalInput,
        homeScore: 26,
        awayScore: 0,
        events: events("home", [
          ["try", null],
          ["conversion", null],
          ["conversion", 2],
          ["try", 54],
          ["try", 9],
          ["try", null],
          ["conversion", null],
          ["yellow_card", 4],
          ["unknown", 5],
        ]),
      })?.home.tries,
    ).toEqual([
      attempt(9, true),
      attempt(54, true),
      attempt(null, true),
      attempt(null),
    ]);
  });

  it("keeps equal-minute try order and lists penalties before drop goals", () => {
    expect(
      buildScoringFigure({
        ...finalInput,
        homeScore: 23,
        awayScore: 0,
        events: events("home", [
          ["try", 20, true],
          ["try", 20],
          ["conversion", 20],
          ["drop_goal", 3],
          ["penalty_goal", null],
          ["penalty", 6],
        ]),
      })?.home,
    ).toEqual({
      score: 23,
      tries: [attempt(20, false, true), attempt(20, true)],
      kicks: [pg(6), pg(null), { kind: "drop_goal", minute: 3 }],
    });
  });
});

it("preserves all events for later layout limits and accessibility labels", () => {
  const result = buildScoringFigure({
    ...finalInput,
    homeScore: 99,
    awayScore: 0,
    events: events("home", [
      ["drop_goal", 1],
      ...Array.from(
        { length: 7 },
        (_, index): EventInput => ["penalty_goal", index + 2],
      ),
      ...Array.from(
        { length: 15 },
        (_, index): EventInput => ["try", index + 20],
      ),
    ]),
  });
  expect(result?.home.tries).toHaveLength(15);
  expect(result?.home.kicks).toEqual([
    ...Array.from({ length: 7 }, (_, index) => pg(index + 2)),
    { kind: "drop_goal", minute: 1 },
  ]);
});
