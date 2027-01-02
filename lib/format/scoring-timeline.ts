import type { ScoringFigureData } from "@/lib/format/scoring-figure";

type Kick = ScoringFigureData["home"]["kicks"][number];
type Try = ScoringFigureData["home"]["tries"][number];
export type ScoreStep = { from: number; until: number; value: number };

const START_MS = 250;
const MAX_TOTAL_MS = 3000;
const MAX_GAP_MS = 420;
export const BALL_MS = 440;

/** 得点した順に、ボールが動き出す時刻と途中の点数（ミリ秒）を決める。 */
export function buildScoringTimeline(data: ScoringFigureData) {
  const events = (["home", "away"] as const)
    .flatMap((side) => [
      ...data[side].kicks.map((source) => ({ points: 3, side, source })),
      ...data[side].tries.map((source) => ({
        points: source.isPenaltyTry || source.converted ? 7 : 5,
        side,
        source,
      })),
    ])
    .sort(
      (a, b) =>
        (a.source.minute ?? Infinity) - (b.source.minute ?? Infinity) || 0,
    );
  const gap = Math.min(MAX_GAP_MS, MAX_TOTAL_MS / Math.max(events.length, 1));
  const startOf = new Map<Kick | Try, number>();
  const steps: Record<"home" | "away", ScoreStep[]> = { away: [], home: [] };
  const end = events.length
    ? Math.round(START_MS + (events.length - 1) * gap + BALL_MS)
    : 0;

  for (const side of ["home", "away"] as const)
    if (end) steps[side].push({ from: 0, until: end, value: 0 });

  events.forEach(({ points, side, source }, index) => {
    const start = Math.round(START_MS + index * gap);
    const current = steps[side].at(-1)!;
    startOf.set(source, start);
    current.until = start + BALL_MS;
    steps[side].push({
      from: start + BALL_MS,
      until: end,
      value: current.value + points,
    });
  });

  // 最後の点数は本来の表示に任せる。
  for (const side of ["home", "away"] as const)
    steps[side] = steps[side].filter((step) => step.until > step.from);

  return { end, startOf, steps };
}
