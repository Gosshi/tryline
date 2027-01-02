// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MatchBand } from "@/components/match-band";

import type { MatchListItem } from "@/lib/db/queries/matches";

describe("MatchBand", () => {
  // 位置の基準がないと、横切る色が画面全体に広がってページが横に動く。
  it("keeps the colour sweep inside the band and in the team colours", () => {
    render(
      <MatchBand
        location="test"
        match={
          {
            awayScore: null,
            awayTeam: { name: "France", shortCode: "FRA", slug: "france" },
            homeScore: null,
            homeTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
            id: "match",
            kickoffAt: "2027-02-06T14:10:00Z",
            status: "scheduled",
            venue: null,
          } as MatchListItem
        }
      />,
    );
    const band = screen.getByRole("link");

    expect(band).toHaveClass("relative");
    expect(band.style.getPropertyValue("--team-home")).toMatch(/^#/);
    expect(band.style.getPropertyValue("--team-away")).toMatch(/^#/);
  });
});
