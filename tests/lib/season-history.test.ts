import { describe, expect, it } from "vitest";

import { getFinalRanking } from "@/lib/format/season-history";

import type { StandingRow } from "@/lib/db/queries/standings";

const rows = [5, 5].map(
  (played, index) =>
    ({ played, position: index + 1, teamSlug: `team-${index}` }) as StandingRow,
);

describe("getFinalRanking", () => {
  it("returns the table of a finished season in which every team played equally", () => {
    expect(getFinalRanking(rows, true)).toEqual(rows);
  });

  it.each([
    ["the season is not over", rows, false],
    ["teams have played unevenly", [rows[0]!, { ...rows[1]!, played: 4 }], true],
    ["nothing was played", rows.map((row) => ({ ...row, played: 0 })), true],
    ["there is no table", [], true],
  ])("names no champion when %s", (_, standings, isSeasonOver) => {
    expect(getFinalRanking(standings, isSeasonOver)).toEqual([]);
  });
});
