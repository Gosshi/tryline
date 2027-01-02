// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { TeamNumbers } from "@/components/team-numbers";

it("averages points over the same matches and uses the compact player name", () => {
  render(
    <TeamNumbers
      color="#bf1a2f"
      stats={{
        record: {
          draws: 0,
          form: [],
          losses: 3,
          matchCount: 4,
          pointsAgainst: 130,
          pointsFor: 90,
          wins: 1,
        },
        scoring: {
          matchCount: 1,
          penaltyGoalsPerMatch: 0,
          pointsForPerMatch: 5,
          triesPerMatch: 1,
        },
        topScorers: [
          {
            conversions: 0,
            penalties: 0,
            playerName: "齋藤 直人",
            points: 5,
            tries: 1,
          },
        ],
      }}
    />,
  );

  expect(screen.getByText("22.5")).toBeInTheDocument();
  expect(screen.getByText("32.5")).toBeInTheDocument();
  expect(screen.queryByText(/分/)).not.toBeInTheDocument();
  expect(screen.getByText("齋藤直人")).toBeInTheDocument();
  expect(screen.getByText("トライ 1")).toBeInTheDocument();
});
