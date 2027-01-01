// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { ScoreGraph } from "@/components/score-graph";

afterEach(cleanup);

it("renders readable team legends outside the SVG, including a bright team color", () => {
  const { container } = render(
    <ScoreGraph
      awayTeamName="南アフリカ"
      awayTeamSlug="south-africa"
      finalAwayScore={38}
      finalHomeScore={42}
      homeTeamName="オーストラリア"
      homeTeamSlug="australia"
      timeline={[]}
    />,
  );

  for (const name of ["オーストラリア", "南アフリカ"]) {
    expect(screen.getByText(name).closest("svg")).toBeNull();
    expect(screen.getByText(name)).toBeVisible();
  }
  expect(container.querySelector("svg div")).toBeNull();
  expect(container.querySelector('i[style*="0, 67, 47"]')).toHaveAttribute(
    "aria-hidden",
    "true",
  );
});


it("draws horizontal and vertical steps through the end of the match and dashes the away line and legend", () => {
  const { container } = render(
    <ScoreGraph
      awayTeamName="日本"
      awayTeamSlug="japan"
      finalAwayScore={3}
      finalHomeScore={5}
      homeTeamName="ウェールズ"
      homeTeamSlug="wales"
      timeline={[
        { minute: 12, type: "try", team: "home", homeScore: 5, awayScore: 0, playerName: "Home" },
        { minute: 18, type: "penalty_goal", team: "away", homeScore: 5, awayScore: 3, playerName: "Away" },
      ]}
    />,
  );
  const paths = container.querySelectorAll("[data-tl-lines] path");
  expect(paths).toHaveLength(2);
  for (const path of paths) {
    expect(path.getAttribute("d")).toMatch(/^M28,100 H[\d.]+ V[\d.]+ H[\d.]+ V[\d.]+ H552$/);
  }
  expect(paths[0]).not.toHaveAttribute("stroke-dasharray");
  expect(paths[1]).toHaveAttribute("stroke-dasharray", "6 4");
  expect(screen.getByText("日本").querySelector("i")?.style.borderTopStyle).toBe("dashed");
});
