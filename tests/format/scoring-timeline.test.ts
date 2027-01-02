import { describe, expect, it } from "vitest";

import { buildScoringTimeline } from "@/lib/format/scoring-timeline";

import type { ScoringFigureData } from "@/lib/format/scoring-figure";

const attempt = (minute: number | null, converted = false, isPenaltyTry = false) => ({
  converted,
  isPenaltyTry,
  minute,
});

describe("buildScoringTimeline", () => {
  it("counts every score in the order of time", () => {
    const data: ScoringFigureData = {
      away: { kicks: [{ kind: "drop_goal", minute: 5 }], score: 10, tries: [attempt(40, false, true)] },
      home: { kicks: [{ kind: "penalty_goal", minute: 30 }], score: 15, tries: [attempt(null), attempt(10, true)] },
    };
    const { end, startOf, steps } = buildScoringTimeline(data);
    expect(steps.home.map((step) => step.value).slice(0, 3)).toEqual([0, 7, 10]);
    expect(steps.away.map((step) => step.value)[1]).toBe(3);
    const order = [data.away.kicks[0]!, data.home.tries[1]!, data.home.kicks[0]!, data.away.tries[0]!, data.home.tries[0]!].map((source) => startOf.get(source)!);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const side of ["home", "away"] as const) {
      expect(steps[side][0]!.from).toBe(0);
      expect(steps[side].at(-1)!.until).toBe(end);
      steps[side].slice(1).forEach((step, index) => expect(step.from).toBe(steps[side][index]!.until));
    }
  });

  it("stays under four seconds for a high-scoring match", () => {
    const tries = Array.from({ length: 30 }, (_, minute) => attempt(minute, true));
    expect(
      buildScoringTimeline({ away: { kicks: [], score: 0, tries: [] }, home: { kicks: [], score: 210, tries } }).end,
    ).toBeLessThan(4000);
  });

  it("has nothing to play for a scoreless draw", () => {
    const empty = { kicks: [], score: 0, tries: [] };
    expect(buildScoringTimeline({ away: empty, home: empty })).toMatchObject({ end: 0, steps: { away: [], home: [] } });
  });
});
