// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PlayerMatches } from "@/components/player-matches";

import type { PlayerMatchRow } from "@/lib/db/queries/players";

const own = {
  name: "Kubota Spears",
  nameJa: null,
  shortCode: "KUB",
  slug: "kubota-spears",
};
const opponent = {
  name: "Shizuoka Blue Revs",
  nameJa: null,
  shortCode: "SHI",
  slug: "shizuoka-blue-revs",
};

function buildRow(
  index: number,
  overrides: Partial<PlayerMatchRow> = {},
): PlayerMatchRow {
  return {
    awayScore: 10,
    awayTeam: opponent,
    competitionFamily: "league-one",
    competitionName: "Japan Rugby League One",
    competitionSeason: "2026-27",
    homeScore: 20,
    homeTeam: own,
    isStarter: true,
    jerseyNumber: 5,
    kickoffAt: `2026-12-${String(28 - index).padStart(2, "0")}T05:30:00.000Z`,
    kickoffTimeTbd: false,
    matchId: `match-${index}`,
    playerSide: "home",
    status: "finished",
    ...overrides,
  };
}

afterEach(cleanup);

describe("PlayerMatches", () => {
  it("counts results from the side the player was on", () => {
    render(
      <PlayerMatches
        matches={[
          buildRow(0),
          buildRow(1, {
            awayTeam: own,
            homeTeam: opponent,
            playerSide: "away",
          }),
          buildRow(2, { awayScore: 20 }),
          buildRow(3, { awayScore: null, homeScore: null, status: "scheduled" }),
        ]}
        teamSlug="kubota-spears"
      />,
    );

    expect(screen.getByRole("img", { name: "1勝1分1敗" })).toHaveAttribute(
      "data-spoiler-outcome",
    );
    expect(screen.getByText("予定")).toBeInTheDocument();
  });

  it("folds matches after the eighth but keeps their links", () => {
    const { container } = render(
      <PlayerMatches
        matches={Array.from({ length: 11 }, (_, index) => buildRow(index))}
        teamSlug="kubota-spears"
      />,
    );

    expect(screen.getByText("残り3試合を表示")).toBeInTheDocument();
    expect(container.querySelectorAll('details a[href^="/matches/"]')).toHaveLength(3);
    expect(container.querySelectorAll('a[href^="/matches/"]')).toHaveLength(11);
  });
});
