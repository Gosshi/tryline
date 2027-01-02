import { resolveMatchKits } from "@/lib/format/team-kit";

import type { ScorePoint } from "@/lib/format/match-timeline";

type GraphTeam = { name: string; shortCode: string; slug: string };

type ScoreGraphProps = {
  away: GraphTeam;
  finalAwayScore: number;
  finalHomeScore: number;
  home: GraphTeam;
  language?: "en" | "ja";
  timeline: ScorePoint[];
};

/** 右端の余白は、最も長い 7 文字のチーム名が収まる幅 */
const WIDTH = 380;
const HEIGHT = 214;
const PLOT = { bottom: 178, left: 6, right: 286, top: 30 };
/** 右端の点数とチーム名どうしが重ならない間隔 */
const LABEL_GAP = 42;

const LABELS = {
  en: { end: "Full time", half: "Half time", start: "Kick-off" },
  ja: { end: "終了", half: "前半終了", start: "開始" },
} as const;

export function ScoreGraph({
  away,
  finalAwayScore,
  finalHomeScore,
  home,
  language = "ja",
  timeline,
}: ScoreGraphProps) {
  const labels = LABELS[language];
  const kits = resolveMatchKits(home.slug, away.slug);
  const maxMinute = Math.max(80, ...timeline.map((point) => point.minute));
  const maxScore = Math.max(finalHomeScore, finalAwayScore, 10);
  const toX = (minute: number) =>
    PLOT.left + (minute / maxMinute) * (PLOT.right - PLOT.left);
  const toY = (score: number) =>
    PLOT.bottom - (score / maxScore) * (PLOT.bottom - PLOT.top);
  const half = timeline.filter((point) => point.minute <= 40).at(-1);
  const halfScore = `${half?.homeScore ?? 0}-${half?.awayScore ?? 0}`;
  const sides = [
    {
      kit: kits.home,
      name: (language === "ja" && kits.home.label) || home.shortCode,
      score: finalHomeScore,
      scoreKey: "homeScore" as const,
    },
    {
      kit: kits.away,
      name: (language === "ja" && kits.away.label) || away.shortCode,
      score: finalAwayScore,
      scoreKey: "awayScore" as const,
    },
    // 点の多いほうを奥に塗り、少ないほうが隠れないようにする。
  ].sort((left, right) => right.score - left.score);
  const line = (scoreKey: "awayScore" | "homeScore") =>
    timeline.reduce(
      (path, point) =>
        `${path}H${toX(point.minute).toFixed(1)}V${toY(point[scoreKey]).toFixed(1)}`,
      `M${toX(0)} ${toY(0)}`,
    ) + `H${toX(maxMinute)}`;
  const topLabelY = Math.min(
    toY(sides[0]!.score) + 8,
    toY(sides[1]!.score) + 8 - LABEL_GAP,
  );
  const labelY = [
    Math.max(topLabelY, 22),
    Math.max(toY(sides[1]!.score) + 8, Math.max(topLabelY, 22) + LABEL_GAP),
  ];
  // いちばん下の名前が時間の目盛りに重なる分だけ、両方を持ち上げる。
  const lift = Math.max(0, labelY[1]! - (PLOT.bottom - 18));

  return (
    <svg
      aria-label={
        language === "ja"
          ? `得点の流れ。前半は${halfScore}、試合終了で${finalHomeScore}-${finalAwayScore}。`
          : `Score flow. ${halfScore} at half time, ${finalHomeScore}-${finalAwayScore} at full time.`
      }
      className="tl-score-graph block h-auto w-full max-w-[640px]"
      data-tl-motion="chart"
      role="img"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      <g data-tl-lines strokeLinejoin="round">
        {sides.map(({ kit, scoreKey }) => (
          <path
            d={`${line(scoreKey)}V${PLOT.bottom}Z`}
            fill={kit.ground}
            key={scoreKey}
          />
        ))}
        {sides.map(({ scoreKey }) => (
          <path
            d={line(scoreKey)}
            fill="none"
            key={scoreKey}
            stroke="#20232a"
            strokeWidth={1.25}
          />
        ))}
      </g>
      <path
        d={`M${toX(40)} 20V${PLOT.bottom}`}
        stroke="#20232a"
        strokeDasharray="3 4"
      />
      <path
        d={`M${PLOT.left} ${PLOT.bottom}H${PLOT.right}`}
        stroke="#20232a"
        strokeWidth={2}
      />
      <text
        className="font-number font-bold"
        fill="#20232a"
        fontSize={16}
        textAnchor="middle"
        x={toX(40)}
        y={14}
      >
        {halfScore}
      </text>
      {[
        { anchor: "start", label: labels.start, minute: 0 },
        { anchor: "middle", label: labels.half, minute: 40 },
        { anchor: "end", label: labels.end, minute: maxMinute },
      ].map(({ anchor, label, minute }) => (
        <text
          className="font-body font-bold"
          fill="#5c6069"
          fontSize={12}
          key={label}
          textAnchor={anchor as "end" | "middle" | "start"}
          x={toX(minute)}
          y={PLOT.bottom + 20}
        >
          {label}
        </text>
      ))}
      {sides.map(({ kit, name, score, scoreKey }, index) => {
        const y = labelY[index]! - lift;

        return (
          <g key={scoreKey}>
            <rect
              fill={kit.ground}
              height={33}
              stroke="#20232a"
              width={5}
              x={PLOT.right + 6}
              y={y - 17}
            />
            <text
              className="font-number font-bold"
              fill="#20232a"
              fontSize={23}
              x={PLOT.right + 16}
              y={y}
            >
              {score}
            </text>
            <text
              className="font-body font-bold"
              fill="#20232a"
              fontSize={11}
              x={PLOT.right + 16}
              y={y + 14}
            >
              {name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
