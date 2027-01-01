// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ScoringFigure } from "@/components/scoring-figure";
import { resolveMatchKits } from "@/lib/format/team-kit";

import type { ScoringFigureData } from "@/lib/format/scoring-figure";

afterEach(cleanup);

const kits = resolveMatchKits("new-zealand", "south-africa");
const home = { name: "ニュージーランド", shortCode: "NZL", kit: kits.home };
const away = { name: "南アフリカ", shortCode: "RSA", kit: kits.away };
const final: ScoringFigureData = {
  home: {
    score: 11,
    kicks: [17, 38].map((minute) => ({ minute, kind: "penalty_goal" })),
    tries: [{ minute: 58, converted: false, isPenaltyTry: false }],
  },
  away: {
    score: 12,
    kicks: [3, 13, 19, 34].map((minute) => ({ minute, kind: "penalty_goal" })),
    tries: [],
  },
};

describe("ScoringFigure", () => {
  it("gives both layouts the same full accessibility label and reference coordinates", () => {
    const { container } = render(
      <ScoringFigure data={final} home={home} away={away} language="ja" />,
    );
    const label =
      "ニュージーランド11、南アフリカ12。ニュージーランドはペナルティゴール17分・38分、トライ58分。南アフリカはペナルティゴール3分・13分・19分・34分。";
    expect(screen.getAllByRole("img", { name: label })).toHaveLength(2);
    for (const layout of ["wide", "narrow"]) {
      const svg = container.querySelector(
        `[data-scoring-layout="${layout}"]`,
      )! as unknown as HTMLElement;
      expect(svg).toHaveAttribute("viewBox", "0 0 900 620");
      expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMid slice");
      expect(svg.querySelectorAll("[data-scoring-ball]")).toHaveLength(7);
      const first = within(svg).getByText("17");
      expect(first).toHaveAttribute("x", layout === "wide" ? "362" : "374");
      expect(first).toHaveAttribute("y", layout === "wide" ? "98" : "94");
    }
    expect(
      container.querySelector("[data-scoring-headline]"),
    ).toHaveTextContent("南アフリカ1点差で勝利");
  });

  it.each([
    { score: 20, expected: "NZ8点差で勝利" },
    { score: 12, expected: "引き分け" },
  ])("shows $expected for a home score of $score", ({ score, expected }) => {
    const { container } = render(
      <ScoringFigure
        data={{ ...final, home: { ...final.home, score } }}
        home={home}
        away={away}
        language="ja"
      />,
    );
    expect(
      container.querySelector("[data-scoring-headline]"),
    ).toHaveTextContent(expected);
  });

  it("uses short codes and English descriptions without a vertical headline", () => {
    const { container } = render(
      <ScoringFigure
        data={final}
        home={{ ...home, name: "New Zealand" }}
        away={{ ...away, name: "South Africa" }}
        language="en"
      />,
    );
    expect(
      screen.getAllByRole("img", { name: /^New Zealand 11, South Africa 12/ }),
    ).toHaveLength(2);
    expect(screen.getAllByText("NZL")).toHaveLength(2);
    expect(container.querySelector("[data-scoring-headline]")).toBeNull();
    expect(
      screen.getByText(/Numbers show the scoring minute/),
    ).toBeInTheDocument();
  });

  it.each(["ja", "en"] as const)(
    "keeps DG when kicks overflow and localizes the label in %s",
    (language) => {
      const { container } = render(
        <ScoringFigure
          data={{
            ...final,
            home: {
              score: 99,
              kicks: [
                ...Array.from({ length: 7 }, (_, i) => ({
                  minute: i + 1,
                  kind: "penalty_goal" as const,
                })),
                { minute: 8, kind: "drop_goal" },
              ],
              tries: Array.from({ length: 15 }, (_, i) => ({
                minute: i + 10,
                converted: false,
                isPenaltyTry: false,
              })),
            },
          }}
          home={home}
          away={away}
          language={language}
        />,
      );
      for (const [layout, tryCount, omitted] of [
        ["wide", 13, 2],
        ["narrow", 8, 7],
      ] as const) {
        const svg = container.querySelector(
          `[data-scoring-layout="${layout}"]`,
        )!;
        const kicks = svg.querySelector(
          '[data-scoring-side="home"] [data-scoring-kicks]',
        )!;
        const tries = svg.querySelector(
          '[data-scoring-side="home"] [data-scoring-tries]',
        )!;
        expect(kicks.querySelectorAll("[data-scoring-ball]")).toHaveLength(5);
        expect(kicks).toHaveTextContent("DG");
        expect(
          kicks.querySelector("[data-scoring-overflow]"),
        ).toHaveTextContent(language === "ja" ? "ほか3" : "+3 more");
        expect(tries.querySelectorAll("[data-scoring-ball]")).toHaveLength(
          tryCount,
        );
        expect(
          tries.querySelector("[data-scoring-overflow]"),
        ).toHaveTextContent(
          language === "ja" ? `ほか${omitted}` : `+${omitted} more`,
        );
        expect(svg.getAttribute("aria-label")).toContain(
          language === "ja"
            ? "1分・2分・3分・4分・5分・6分・7分"
            : "1 min, 2 min, 3 min, 4 min, 5 min, 6 min, 7 min",
        );
        expect(svg.getAttribute("aria-label")).toContain(
          language === "ja" ? "23分・24分" : "23 min, 24 min",
        );
      }
    },
  );

  it("marks conversions and penalty tries and keeps the unknown minute at the end", () => {
    const { container } = render(
      <ScoringFigure
        data={{
          ...final,
          home: {
            score: 14,
            kicks: [],
            tries: [
              { minute: 9, converted: true, isPenaltyTry: false },
              { minute: null, converted: false, isPenaltyTry: true },
            ],
          },
        }}
        home={home}
        away={away}
        language="ja"
      />,
    );
    const tries = container.querySelector(
      '[data-scoring-layout="wide"] [data-scoring-tries]',
    )!;
    expect(
      [...tries.querySelectorAll("[data-scoring-ball]")].map(
        (ball) => ball.textContent,
      ),
    ).toEqual(["9+2", "–PT"]);
    expect(screen.getByText(/PTはペナルティトライ、7点/)).toHaveTextContent(
      "+2はコンバージョン成功",
    );
  });
});
