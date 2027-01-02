import { Fragment, type CSSProperties } from "react";

import { KitBadge } from "@/components/kit-badge";
import { ScoringReplay } from "@/components/scoring-replay";
import { ballSlots, type Ball } from "@/lib/format/scoring-balls";
import {
  BALL_MS,
  buildScoringTimeline,
  type ScoreStep,
} from "@/lib/format/scoring-timeline";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import { getTeamBadgeText } from "@/lib/format/team-kit";

import type {
  ScoringFigureData,
  ScoringFigureSide,
} from "@/lib/format/scoring-figure";
import type { ResolvedTeamKit } from "@/lib/format/team-kit";

type Team = {
  name: string;
  shortCode: string;
  slug: string;
  kit: ResolvedTeamKit;
};
type Language = "ja" | "en";
type Timeline = ReturnType<typeof buildScoringTimeline>;

const ms = (values: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, `${value}ms`]),
  ) as CSSProperties;

const CENTER = 450;
const GOLD = "#ffcf5c";
const KICK_LIMIT = 6;
const layouts = {
  wide: {
    halfWidth: 180,
    badgeY: 289,
    badgeWidth: 108,
    flagWidth: 126,
    tryLine: 392,
    nameOffset: 90,
    kickOffsets: [32, 88, 144],
    kickTop: 90,
    kickStep: 56,
    tryColumns: 7,
    tryOffset: 34,
    tryStepX: 56,
    tryTop: 34,
    tryStepY: 58,
    radius: 26,
    tryLimit: 14,
  },
  narrow: {
    halfWidth: 108,
    badgeY: 271,
    badgeWidth: 66,
    flagWidth: 78,
    tryLine: 336,
    nameOffset: 84,
    kickOffsets: [27, 76],
    kickTop: 86,
    kickStep: 44,
    tryColumns: 3,
    tryOffset: 30,
    tryStepX: 52,
    tryTop: 26,
    tryStepY: 60,
    radius: 23,
    tryLimit: 9,
  },
};

function BallSlot({
  end,
  kind,
  side,
  slot,
  x,
  y,
  radius,
  kit,
  summaryClassName = "",
  summaryColor,
  language,
}: {
  end: number;
  kind: "kick" | "try";
  side: -1 | 1;
  slot: Ball | number;
  x: number;
  y: number;
  radius: number;
  kit: ResolvedTeamKit;
  summaryClassName?: string;
  summaryColor: string;
  language: Language;
}) {
  if (typeof slot === "number") {
    return (
      <text
        className={`tl-scoring-late ${summaryClassName}`}
        data-scoring-overflow
        style={ms({ "--ball-start": end })}
        x={x}
        y={y + 8}
        fill={summaryColor}
      >
        {language === "en" ? `+${slot} more` : `ほか${slot}`}
      </text>
    );
  }
  return (
    <g
      className="tl-ball-x"
      data-scoring-ball
      style={
        {
          ...ms({ "--ball-start": slot.start ?? 0, "--ball-time": BALL_MS }),
          "--ball-x": `${side * (kind === "kick" ? 90 : 330)}px`,
          "--ball-y": kind === "kick" ? "430px" : "-150px",
        } as CSSProperties
      }
    >
      <g className={kind === "kick" ? "tl-ball-kick" : "tl-ball-try"}>
        <ellipse
          transform={`translate(${x} ${y}) rotate(-18)`}
          rx={radius}
          ry={radius * 0.7}
          fill={kit.accent}
          stroke={kit.ballStroke}
          strokeWidth={2.5}
        />
        <text x={x} y={y + 8} fill={kit.ballTextColor}>
          {slot.minute ?? "–"}
        </text>
        {slot.mark && (
          <text
            x={x}
            y={y + (slot.mark === "DG" ? 38 : 37)}
            fill={slot.mark === "DG" ? kit.accent : GOLD}
          >
            {slot.mark}
          </text>
        )}
      </g>
    </g>
  );
}

function ScoringTeamMark({
  team,
  x,
  layout,
}: {
  team: Team;
  x: number;
  layout: keyof typeof layouts;
}) {
  const { badgeY, badgeWidth, flagWidth } = layouts[layout];
  const flag = getTeamFlagSvg(team.slug);
  if (flag) {
    const height = (flagWidth * 2) / 3;
    const left = x - flagWidth / 2;
    const top = badgeY - height / 2;

    return (
      <g aria-hidden data-scoring-flag>
        <svg
          x={left}
          y={top}
          width={flagWidth}
          height={height}
          viewBox="0 0 3 2"
          dangerouslySetInnerHTML={{ __html: flag }}
        />
        <rect
          x={left}
          y={top}
          width={flagWidth}
          height={height}
          fill="none"
          stroke="#ffffff"
          strokeWidth={3}
        />
        <rect
          x={left - 2}
          y={top - 2}
          width={flagWidth + 4}
          height={height + 4}
          fill="none"
          stroke="#17191f"
          strokeWidth={1}
        />
      </g>
    );
  }

  return (
    <g
      aria-hidden
      data-scoring-badge
      transform={`translate(${x} ${badgeY}) scale(${badgeWidth / 26}) translate(-16 -16.5)`}
    >
      <KitBadge
        kit={team.kit}
        text={getTeamBadgeText(team.slug, team.shortCode)}
      />
    </g>
  );
}

function ScoringSide({
  team,
  side,
  layout,
  home,
  language,
  timeline,
}: {
  team: Team;
  timeline: Timeline;
  side: ScoringFigureSide;
  layout: keyof typeof layouts;
  home: boolean;
  language: Language;
}) {
  const l = layouts[layout];
  const direction = home ? -1 : 1;
  const poleX = CENTER + direction * (l.halfWidth + 6);
  const crossbarY = Math.round(l.tryLine - (l.halfWidth * 2 * 3) / 5.6);
  const kicks = ballSlots(
    side.kicks.map((kick) => ({
      minute: kick.minute,
      start: timeline.startOf.get(kick),
      mark: kick.kind === "drop_goal" ? "DG" : undefined,
    })),
    KICK_LIMIT,
    true,
  );
  const showTeamMark = language !== "en" || side.kicks.length <= KICK_LIMIT;
  const tries = ballSlots(
    side.tries.map((attempt) => ({
      minute: attempt.minute,
      start: timeline.startOf.get(attempt),
      mark: attempt.isPenaltyTry ? "PT" : attempt.converted ? "+2" : undefined,
    })),
    l.tryLimit,
  );
  return (
    <g
      data-scoring-side={home ? "home" : "away"}
      textAnchor="middle"
      fontSize={22}
      fontWeight={700}
    >
      <path
        d={`M${poleX} 58V${l.tryLine}`}
        fill="none"
        stroke="#f5f2eb"
        strokeWidth={12}
      />
      <path
        d={`M${poleX} 58V${l.tryLine - 5}M${CENTER} ${crossbarY}H${poleX + direction * 6}`}
        fill="none"
        stroke={team.kit.accent}
        strokeWidth={12}
      />
      <text
        x={CENTER + direction * l.nameOffset}
        y={42}
        fill={team.kit.nameColor}
        className="font-body"
      >
        {(language === "ja" && team.kit.label) || team.shortCode}
      </text>
      <g data-scoring-kicks className="font-number">
        {kicks.map((slot, i) => {
          const columns = l.kickOffsets.length;
          const row = Math.floor(i / columns);
          const column = i % columns;
          const rowLength = Math.min(columns, kicks.length - row * columns);
          const offset = l.kickOffsets[home ? rowLength - column - 1 : column]!;
          const englishOverflow = language === "en" && typeof slot === "number";
          return (
            <BallSlot
              end={timeline.end}
              key={i}
              kind="kick"
              side={direction}
              slot={slot}
              x={
                CENTER +
                direction * (englishOverflow ? l.halfWidth / 2 : offset)
              }
              y={
                englishOverflow ? crossbarY + 32 : l.kickTop + row * l.kickStep
              }
              radius={l.radius}
              kit={team.kit}
              summaryColor={team.kit.nameColor}
              language={language}
            />
          );
        })}
      </g>
      {showTeamMark && (
        <ScoringTeamMark
          team={team}
          x={CENTER + (direction * l.halfWidth) / 2}
          layout={layout}
        />
      )}
      <g data-scoring-tries className="font-number">
        {tries.map((slot, i) => (
          <BallSlot
            end={timeline.end}
            key={i}
            kind="try"
            side={direction}
            slot={slot}
            radius={l.radius}
            x={
              CENTER +
              direction *
                (l.tryOffset +
                  (i % l.tryColumns) * l.tryStepX +
                  (typeof slot === "number" && layout === "wide" ? l.radius : 0))
            }
            y={l.tryLine + l.tryTop + Math.floor(i / l.tryColumns) * l.tryStepY}
            kit={team.kit}
            summaryClassName={
              layout === "wide"
                ? ""
                : language === "ja"
                  ? "text-[21px]"
                  : "text-[18px]"
            }
            summaryColor="#ffffff"
            language={language}
          />
        ))}
      </g>
    </g>
  );
}

function scoringLabel(
  data: ScoringFigureData,
  home: Team,
  away: Team,
  language: Language,
) {
  const ja = language === "ja";
  const head = ja
    ? `${home.name}${data.home.score}、${away.name}${data.away.score}。`
    : `${home.name} ${data.home.score}, ${away.name} ${data.away.score}. `;
  const describe = (team: Team, side: ScoringFigureSide) => {
    const kicks = side.kicks.map(({ kind, minute }) => ({
      label:
        kind === "drop_goal"
          ? ja
            ? "ドロップゴール"
            : "Drop goal"
          : ja
            ? "ペナルティゴール"
            : "Penalty goal",
      minute,
    }));
    const tries = side.tries.map(({ minute, converted, isPenaltyTry }) => ({
      label: ja
        ? isPenaltyTry
          ? "ペナルティトライ"
          : converted
            ? "コンバージョン成功のトライ"
            : "トライ"
        : isPenaltyTry
          ? "Penalty try"
          : converted
            ? "Converted try"
            : "Try",
      minute,
    }));
    const byKind = new Map<string, string[]>();
    for (const { label, minute } of [...kicks, ...tries]) {
      const time = ja
        ? minute === null
          ? "時刻不明"
          : `${minute}分`
        : minute === null
          ? "time unknown"
          : `${minute} min`;
      byKind.set(label, [...(byKind.get(label) ?? []), time]);
    }
    if (!byKind.size)
      return ja ? `${team.name}は得点なし。` : `${team.name} did not score. `;
    const details = [...byKind].map(
      ([kind, times]) =>
        `${kind}${ja ? "" : " at "}${times.join(ja ? "・" : ", ")}`,
    );
    return ja
      ? `${team.name}は${details.join("、")}。`
      : `${team.name}: ${details.join("; ")}. `;
  };
  return (head + describe(home, data.home) + describe(away, data.away)).trim();
}

function RunningScore({
  anchor,
  steps,
  x,
}: {
  anchor: "end" | "start";
  steps: ScoreStep[];
  x: number;
}) {
  return steps.map(({ from, until, value }) => (
    <text
      aria-hidden
      className="tl-score-step"
      data-score-step
      key={from}
      style={
        {
          ...ms({ "--step-from": from, "--step-time": until - from }),
          "--step-color": value ? "#ffcf5c" : "#ffffff",
        } as CSSProperties
      }
      textAnchor={anchor}
      x={x}
      y={602}
    >
      {value}
    </text>
  ));
}

function FigureSvg({
  timeline,
  layout,
  data,
  home,
  away,
  label,
  language,
}: {
  timeline: Timeline;
  layout: keyof typeof layouts;
  data: ScoringFigureData;
  home: Team;
  away: Team;
  label: string;
  language: Language;
}) {
  const line = layouts[layout].tryLine;
  return (
    <svg
      data-scoring-layout={layout}
      aria-label={label}
      role="img"
      viewBox="0 0 900 620"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
    >
      <rect width={450} height={620} fill={home.kit.ground} />
      <rect x={450} width={450} height={620} fill={away.kit.ground} />
      <rect y={line - 20} width={900} height={300} fill="#2c6344" />
      <path d={`M0 ${line}H900`} stroke="#f5f2eb" strokeWidth={10} />
      <path d={`M450 ${line}V526`} stroke="#f5f2eb" strokeWidth={2} />
      <ScoringSide
        home
        team={home}
        timeline={timeline}
        side={data.home}
        layout={layout}
        language={language}
      />
      <ScoringSide
        home={false}
        team={away}
        timeline={timeline}
        side={data.away}
        layout={layout}
        language={language}
      />
      <rect y={524} width={900} height={96} fill="#17191f" />
      <path d="M438 574H462" stroke="#ffffff" strokeWidth={8} />
      <g
        className="font-number"
        fontSize={80}
        fontWeight={700}
        fill="#ffffff"
        letterSpacing={-3}
      >
        <RunningScore anchor="end" steps={timeline.steps.home} x={424} />
        <RunningScore anchor="start" steps={timeline.steps.away} x={474} />
        <text
          className="tl-score-final"
          style={ms({ "--ball-start": timeline.end })}
          x={424}
          y={602}
          textAnchor="end"
          textLength={data.home.score >= 100 ? 130 : undefined}
          lengthAdjust={data.home.score >= 100 ? "spacingAndGlyphs" : undefined}
        >
          {data.home.score}
        </text>
        <text
          className="tl-score-final"
          style={ms({ "--ball-start": timeline.end })}
          x={474}
          y={602}
          textAnchor="start"
          textLength={data.away.score >= 100 ? 130 : undefined}
          lengthAdjust={data.away.score >= 100 ? "spacingAndGlyphs" : undefined}
        >
          {data.away.score}
        </text>
      </g>
    </svg>
  );
}

function verticalText(text: string) {
  return text.split(/([A-Za-z0-9]+)/).map((part, i) =>
    /^[A-Za-z0-9]{1,2}$/.test(part) ? (
      <span key={i} className="tl-scoring-combine">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export function ScoringFigure({
  data,
  home,
  away,
  language,
}: {
  data: ScoringFigureData;
  home: Team;
  away: Team;
  language: Language;
}) {
  const label = scoringLabel(data, home, away, language);
  const timeline = buildScoringTimeline(data);
  const margin = data.home.score - data.away.score;
  const winner = margin > 0 ? home : away;
  const sides = [data.home, data.away];
  const hasDrop = sides.some((side) =>
    side.kicks.some((kick) => kick.kind === "drop_goal"),
  );
  const hasConversion = sides.some((side) =>
    side.tries.some((attempt) => attempt.converted),
  );
  const hasPenaltyTry = sides.some((side) =>
    side.tries.some((attempt) => attempt.isPenaltyTry),
  );
  return (
    <div data-spoiler-content="scoring-figure">
      <ScoringReplay language={language}>
        <div className="tl-scoring-layout">
          <div className="tl-scoring-art">
            <div className="tl-scoring-frame">
              <FigureSvg
                layout="wide"
                timeline={timeline}
                data={data}
                home={home}
                away={away}
                label={label}
                language={language}
              />
              <FigureSvg
                layout="narrow"
                timeline={timeline}
                data={data}
                home={home}
                away={away}
                label={label}
                language={language}
              />
            </div>
          </div>
          {language === "ja" && (
            <p
              className="tl-scoring-headline tl-scoring-late"
              data-scoring-headline
              style={ms({ "--ball-start": timeline.end })}
            >
              {margin === 0 ? (
                "引き分け"
              ) : (
                <>
                  <span>
                    {verticalText(winner.kit.label ?? winner.shortCode)}
                  </span>
                  <span>{verticalText(`${Math.abs(margin)}点差で勝利`)}</span>
                </>
              )}
            </p>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
          {language === "ja" ? (
            <>
              ポールの間がペナルティゴール、芝の上がトライ。数字は決めた時刻（分）。位置はイメージ。
              {hasDrop && "（DGはドロップゴール）"}
              {hasConversion && "（+2はコンバージョン成功）"}
              {hasPenaltyTry && "（PTはペナルティトライ、7点）"}
            </>
          ) : (
            <>
              Penalty goals are between the posts and tries are on the grass.
              Numbers show the scoring minute. Positions are illustrative.
              {hasDrop && " (DG: drop goal)"}
              {hasConversion && " (+2: successful conversion)"}
              {hasPenaltyTry && " (PT: penalty try, 7 points)"}
            </>
          )}
        </p>
      </ScoringReplay>
    </div>
  );
}
