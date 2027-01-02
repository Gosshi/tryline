/* eslint-disable @next/next/no-img-element -- 画像生成では通常の img を使う。 */
import { formatKickoffPoster } from "@/lib/format/kickoff";
import { buildPitchShapes } from "@/lib/format/pitch-shapes";
import { ballSlots, type Ball } from "@/lib/format/scoring-balls";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import {
  getTeamBadgeText,
  getTeamPosterName,
  KIT_BADGE_PATH,
  resolveMatchKits,
  type ResolvedTeamKit,
} from "@/lib/format/team-kit";

import type {
  ScoringFigureData,
  ScoringFigureSide,
} from "@/lib/format/scoring-figure";
import type { MatchStatus } from "@/lib/format/status";

export const MATCH_OG_SIZE = { height: 630, width: 1200 };

type CardTeam = { name: string; shortCode: string; slug: string };

export type MatchOgCardProps = {
  away: CardTeam;
  awayScore: number | null;
  competition: string;
  home: CardTeam;
  homeScore: number | null;
  kickoffAt: string;
  kickoffTimeTbd: boolean;
  language: "en" | "ja";
  scoring: ScoringFigureData | null;
  status: MatchStatus;
};

const INK = "#17191f";
const SAND = "#d5b88b";
const BAND_TOP = 496;
const TRY_LINE = 430;
const POST_HALF_WIDTH = 186;
const FLAG = { height: 144, top: 102, width: 216 };
const NAME_TOP = 268;
const KICK_LIMIT = 6;
const TRY_LIMIT = 8;

const LABELS = {
  en: {
    cancelled: "Cancelled",
    finished: "Full time",
    in_progress: "Live",
    more: (count: number) => `+${count}`,
    postponed: "Postponed",
    tbd: "Time TBC",
    zone: "JST",
  },
  ja: {
    cancelled: "中止",
    finished: "試合終了",
    in_progress: "試合中",
    more: (count: number) => `ほか${count}`,
    postponed: "延期",
    tbd: "時刻未定",
    zone: "日本時間",
  },
};

function toDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function wrapSvg(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** 中心の x と上端で置く 1 行の文字 */
function Label({
  children,
  color,
  size,
  top,
  width = 400,
  x,
}: {
  children: string;
  color: string;
  size: number;
  top: number;
  width?: number;
  x: number;
}) {
  return (
    <div
      style={{
        color,
        display: "flex",
        fontSize: size,
        justifyContent: "center",
        left: x - width / 2,
        lineHeight: 1,
        position: "absolute",
        top,
        whiteSpace: "nowrap",
        width,
      }}
    >
      {children}
    </div>
  );
}

function TeamMark({
  kit,
  language,
  team,
  x,
}: {
  kit: ResolvedTeamKit;
  language: "en" | "ja";
  team: CardTeam;
  x: number;
}) {
  const flag = getTeamFlagSvg(team.slug);
  const name = getTeamPosterName(team, language);

  return (
    <>
      {flag ? (
        <img
          alt=""
          height={FLAG.height}
          src={toDataUri(flag)}
          style={{
            border: "5px solid #ffffff",
            left: x - FLAG.width / 2,
            outline: `1px solid ${INK}`,
            position: "absolute",
            top: FLAG.top,
          }}
          width={FLAG.width}
        />
      ) : (
        <>
          <img
            alt=""
            height={165}
            src={toDataUri(
              `<svg xmlns="http://www.w3.org/2000/svg" width="156" height="165" viewBox="2 1 28 31"><path d="${KIT_BADGE_PATH}" fill="${kit.accent}"/><path d="${KIT_BADGE_PATH}" fill="${kit.ground}" transform="translate(16 16.5) scale(.86) translate(-16 -16.5)"/></svg>`,
            )}
            style={{ left: x - 78, position: "absolute", top: 84 }}
            width={156}
          />
          <Label color={kit.nameColor} size={46} top={140} width={156} x={x}>
            {getTeamBadgeText(team.slug, team.shortCode)}
          </Label>
        </>
      )}
      <Label
        color={kit.nameColor}
        size={[...name].length > 6 ? 40 : 46}
        top={NAME_TOP}
        x={x}
      >
        {name}
      </Label>
    </>
  );
}

function Balls({
  balls,
  color,
  direction,
  kit,
  limit,
  more,
  place,
  radius,
}: {
  balls: Ball[];
  color: string;
  direction: -1 | 1;
  kit: ResolvedTeamKit;
  limit: number;
  more: (count: number) => string;
  place: (index: number, count: number) => { offset: number; y: number };
  radius: number;
}) {
  const slots = ballSlots(balls, limit, true);
  const width = radius * 2 + 6;
  const ball = toDataUri(
    wrapSvg(
      width,
      width,
      `<ellipse transform="translate(${width / 2} ${width / 2}) rotate(-18)" rx="${radius}" ry="${radius * 0.7}" fill="${kit.accent}" stroke="${kit.ballStroke}" stroke-width="2.5"/>`,
    ),
  );

  return (
    <>
      {slots.map((slot, index) => {
        const { offset, y } = place(index, slots.length);
        const x = 600 + direction * offset;

        if (typeof slot === "number") {
          return (
            <Label color={color} key={index} size={22} top={y - 11} width={90} x={x}>
              {more(slot)}
            </Label>
          );
        }

        return (
          <div key={index} style={{ display: "flex" }}>
            <img
              alt=""
              height={width}
              src={ball}
              style={{
                left: x - width / 2,
                position: "absolute",
                top: y - width / 2,
              }}
              width={width}
            />
            <Label
              color={kit.ballTextColor}
              size={22}
              top={y - 11}
              width={60}
              x={x}
            >
              {slot.minute === null ? "–" : String(slot.minute)}
            </Label>
            {slot.mark ? (
              <Label
                color={slot.mark === "DG" ? color : "#ffcf5c"}
                size={17}
                top={y + radius * 0.7 + 2}
                width={60}
                x={x}
              >
                {slot.mark}
              </Label>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function ScoringSide({
  direction,
  kit,
  more,
  side,
}: {
  direction: -1 | 1;
  kit: ResolvedTeamKit;
  more: (count: number) => string;
  side: ScoringFigureSide;
}) {
  return (
    <>
      <Balls
        balls={side.kicks.map((kick) => ({
          mark: kick.kind === "drop_goal" ? "DG" : undefined,
          minute: kick.minute,
        }))}
        color={kit.nameColor}
        direction={direction}
        kit={kit}
        limit={KICK_LIMIT}
        more={more}
        place={(index, count) => {
          // 試合ページの得点図と同じく、各段を左から時刻順に並べる。
          const row = Math.floor(index / 3);
          const column = index % 3;
          const rowLength = Math.min(3, count - row * 3);

          return {
            offset:
              34 + (direction === -1 ? rowLength - column - 1 : column) * 58,
            y: 84 + row * 62,
          };
        }}
        radius={26}
      />
      <Balls
        balls={side.tries.map((attempt) => ({
          mark: attempt.isPenaltyTry
            ? "PT"
            : attempt.converted
              ? "+2"
              : undefined,
          minute: attempt.minute,
        }))}
        color="#ffffff"
        direction={direction}
        kit={kit}
        limit={TRY_LIMIT}
        more={more}
        place={(index) => ({ offset: 34 + index * 62, y: TRY_LINE + 27 })}
        radius={23}
      />
    </>
  );
}

function Logo({ top }: { top: number }) {
  return (
    <div
      style={{
        alignItems: "center",
        color: "#ffffff",
        display: "flex",
        fontSize: 28,
        justifyContent: "flex-end",
        left: 952,
        lineHeight: 1,
        position: "absolute",
        top,
        width: 200,
      }}
    >
      <div
        style={{
          background: "#c93a40",
          borderRadius: 99,
          height: 14,
          marginRight: 8,
          width: 14,
        }}
      />
      Tryline
    </div>
  );
}

function Band({
  awayScore,
  competition,
  homeScore,
  kickoffAt,
  kickoffTimeTbd,
  language,
  status,
}: MatchOgCardProps) {
  const labels = LABELS[language];
  const competitionSize = [...competition].length > 20 ? 21 : 28;

  if (status === "scheduled") {
    const { date, time } = formatKickoffPoster(kickoffAt, language);

    return (
      <>
        <div
          style={{
            alignItems: "baseline",
            color: "#ffffff",
            display: "flex",
            gap: 24,
            left: 48,
            lineHeight: 1,
            position: "absolute",
            top: kickoffTimeTbd ? 540 : 524,
          }}
        >
          <div style={{ fontSize: 42 }}>{date}</div>
          <div style={{ fontSize: kickoffTimeTbd ? 42 : 72 }}>
            {kickoffTimeTbd ? labels.tbd : time}
          </div>
          {kickoffTimeTbd ? null : (
            <div style={{ color: SAND, fontSize: 26 }}>{labels.zone}</div>
          )}
        </div>
        <div
          style={{
            color: "#ffffff",
            display: "flex",
            fontSize: competitionSize,
            justifyContent: "flex-end",
            left: 652,
            lineHeight: 1,
            position: "absolute",
            top: 530,
            width: 500,
          }}
        >
          {competition}
        </div>
        <Logo top={574} />
      </>
    );
  }

  const score =
    status === "finished" && homeScore !== null && awayScore !== null
      ? `${homeScore} - ${awayScore}`
      : null;

  return (
    <>
      <div
        style={{
          alignItems: "center",
          color: "#ffffff",
          display: "flex",
          fontSize: 24,
          height: 630 - BAND_TOP,
          left: 48,
          lineHeight: 1.2,
          position: "absolute",
          top: BAND_TOP,
          width: 350,
        }}
      >
        {competition}
      </div>
      <Label
        color="#ffffff"
        size={score ? 100 : 52}
        top={score ? 512 : 538}
        x={600}
      >
        {score ?? labels[status]}
      </Label>
      <Logo top={550} />
    </>
  );
}

export function MatchOgCard(props: MatchOgCardProps) {
  const { away, home, language, scoring, status } = props;
  const kits = resolveMatchKits(home.slug, away.slug);
  const { more } = LABELS[language];
  const shapes = wrapSvg(
    MATCH_OG_SIZE.width,
    MATCH_OG_SIZE.height,
    buildPitchShapes({
      ...kits,
      ballRadius:
        status === "scheduled" || status === "in_progress" ? 52 : undefined,
      height: BAND_TOP,
      postHalfWidth: POST_HALF_WIDTH,
      postTop: 46,
      strokeWidth: 14,
      tryLine: TRY_LINE,
      width: MATCH_OG_SIZE.width,
    }) +
      `<rect y="${BAND_TOP}" width="1200" height="${630 - BAND_TOP}" fill="${INK}"/>`,
  );

  return (
    <div
      style={{
        display: "flex",
        fontFamily: "Outfit, Noto Sans JP",
        fontWeight: 700,
        height: "100%",
        position: "relative",
        width: "100%",
      }}
    >
      <img
        alt=""
        height={630}
        src={toDataUri(shapes)}
        style={{ left: 0, position: "absolute", top: 0 }}
        width={1200}
      />
      <TeamMark kit={kits.home} language={language} team={home} x={205} />
      <TeamMark kit={kits.away} language={language} team={away} x={995} />
      {status === "finished" && scoring ? (
        <>
          <ScoringSide
            direction={-1}
            kit={kits.home}
            more={more}
            side={scoring.home}
          />
          <ScoringSide
            direction={1}
            kit={kits.away}
            more={more}
            side={scoring.away}
          />
        </>
      ) : null}
      <Band {...props} />
    </div>
  );
}
