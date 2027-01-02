// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { ScoreGraph } from "@/components/score-graph";

import type { ScorePoint } from "@/lib/format/match-timeline";

afterEach(cleanup);

const point = (
  minute: number,
  homeScore: number,
  awayScore: number,
  team: "away" | "home",
): ScorePoint => ({
  awayScore,
  homeScore,
  minute,
  playerName: null,
  team,
  type: "try",
});
const wales = { name: "ウェールズ", shortCode: "WAL", slug: "wales" };
const japan = { name: "日本", shortCode: "JPN", slug: "japan" };

it("fills the larger score behind the smaller one and names both at the right edge", () => {
  const { container } = render(
    <ScoreGraph
      away={japan}
      finalAwayScore={12}
      finalHomeScore={5}
      home={wales}
      timeline={[point(12, 5, 0, "home"), point(18, 5, 5, "away"), point(60, 5, 12, "away")]}
    />,
  );
  const fills = [
    ...container.querySelectorAll('[data-tl-lines] path:not([fill="none"])'),
  ];
  expect(fills).toHaveLength(2);
  const top = (node: Element) =>
    Math.min(
      ...[...node.getAttribute("d")!.matchAll(/V([\d.]+)/g)].map(([, y]) =>
        Number(y),
      ),
    );
  expect(top(fills[0]!)).toBeLessThan(top(fills[1]!));
  expect(screen.getByRole("img")).toHaveAccessibleName(
    "得点の流れ。前半は5-5、試合終了で5-12。",
  );
  expect(container.querySelector("svg")).toHaveTextContent(/12日本.*5ウェールズ/);
});

it.each([
  [0, 0],
  [3, 3],
  [20, 19],
  [64, 12],
])("keeps the end labels apart and above the time axis (%s-%s)", (home, away) => {
  const { container } = render(
    <ScoreGraph
      away={japan}
      finalAwayScore={away}
      finalHomeScore={home}
      home={wales}
      timeline={[point(12, home, away, "home")]}
    />,
  );
  const [first, second] = [...container.querySelectorAll("rect")].map((rect) =>
    Number(rect.getAttribute("y")),
  );
  expect(second! - first!).toBeGreaterThanOrEqual(42);
  expect(second! + 33).toBeLessThanOrEqual(180);
  expect(first!).toBeGreaterThanOrEqual(0);
});

it.each([
  ["ja", "栃木H", "横浜E"],
  ["en", "MHH", "YCE"],
] as const)("uses the short team names that fit the margin (%s)", (language, home, away) => {
  const { container } = render(
    <ScoreGraph
      away={{ name: "横浜キヤノンイーグルス", shortCode: "YCE", slug: "canon-eagles" }}
      finalAwayScore={28}
      finalHomeScore={31}
      home={{ name: "栃木ホンダヒート", shortCode: "MHH", slug: "honda-heat" }}
      language={language}
      timeline={[point(12, 31, 28, "home")]}
    />,
  );
  const names = [...container.querySelectorAll("text")].map(
    (node) => node.textContent,
  );
  expect(names).toEqual(expect.arrayContaining([home, away]));
  expect(names).not.toContain("栃木ホンダヒート");
});

it("leaves room for the longest short name in use", () => {
  const { container } = render(
    <ScoreGraph
      away={{ name: "ニューカッスル", shortCode: "NEW", slug: "newcastle-falcons" }}
      finalAwayScore={28}
      finalHomeScore={31}
      home={wales}
      timeline={[point(12, 31, 28, "home")]}
    />,
  );
  const label = screen.getByText("ニューカッスル");
  const width = Number(
    container.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[2],
  );
  expect(
    Number(label.getAttribute("x")) +
      7 * Number(label.getAttribute("font-size")),
  ).toBeLessThanOrEqual(width);
});
