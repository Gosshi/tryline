import { describe, expect, it } from "vitest";

import { getWatchReasons } from "@/lib/format/watch-reasons";

import {
  priorWatchMatches,
  rwcWatchMatches,
  watchMatches,
} from "../../fixtures/season-watch-guide";

describe("watch reasons", () => {
  it("returns the specified reasons in the order of the 15 fixtures", () => {
    const france = "W杯で日本と戦うフランスが登場（10月9日）";
    const reasons = getWatchReasons({
      matches: watchMatches,
      previousSeasonMatches: priorWatchMatches,
      rwcMatches: rwcWatchMatches,
    });
    expect(watchMatches.map((match) => reasons[match.id] ?? null)).toEqual([
      null,
      "前回大会は3点差の接戦",
      france,
      "前回大会は7点差の接戦",
      "前回大会は3点差の接戦",
      "前回大会は2点差の接戦",
      null,
      "前回大会は5点差の接戦",
      france,
      null,
      france,
      null,
      null,
      null,
      france,
    ]);
  });

  it.each([
    { homeScore: 20, awayScore: 28, reason: undefined },
    { homeScore: 20, awayScore: 20, reason: "前回大会は引き分け" },
    { homeScore: 20, awayScore: null, reason: undefined },
  ])(
    "handles prior scores $homeScore / $awayScore",
    ({ homeScore, awayScore, reason }) => {
      const match = watchMatches[2]!;
      expect(
        getWatchReasons({
          matches: [match],
          previousSeasonMatches: [
            { ...priorWatchMatches[2]!, homeScore, awayScore },
          ],
          rwcMatches: [{ ...rwcWatchMatches[0]!, status: "finished" }],
        })[match.id],
      ).toBe(reason);
    },
  );

  it("omits reasons for non-scheduled fixtures", () => {
    expect(
      getWatchReasons({
        matches: [{ ...watchMatches[2]!, status: "in_progress" }],
        previousSeasonMatches: priorWatchMatches,
        rwcMatches: rwcWatchMatches,
      }),
    ).toEqual({});
  });
});
