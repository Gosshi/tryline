import { describe, expect, it } from "vitest";

import {
  getRoundFilterValue,
  groupMatchesByDay,
} from "@/lib/format/match-groups";

import type { MatchListItem } from "@/lib/db/queries/matches";

const match = (id: string, kickoffAt: string) =>
  ({ id, kickoffAt }) as MatchListItem;

describe("groupMatchesByDay", () => {
  it("splits on the Japanese date, not the UTC date", () => {
    const days = groupMatchesByDay([
      match("a", "2027-10-02T14:30:00.000Z"),
      match("b", "2027-10-02T15:30:00.000Z"),
      match("c", "2027-10-03T05:00:00.000Z"),
    ]);

    expect(days.map((day) => day.map(({ id }) => id))).toEqual([
      ["a"],
      ["b", "c"],
    ]);
  });
});

describe("getRoundFilterValue", () => {
  it("builds the same value as the schedule filter", () => {
    expect(getRoundFilterValue("Pool E")).toBe("pool-e");
    expect(getRoundFilterValue(null)).toBe("");
  });
});
