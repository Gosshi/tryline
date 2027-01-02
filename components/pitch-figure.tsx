import { useMemo } from "react";

import { KitBadge } from "@/components/kit-badge";
import { buildPitchShapes } from "@/lib/format/pitch-shapes";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import {
  getTeamBadgeText,
  getTeamPosterName,
  resolveMatchKits,
  type ResolvedTeamKit,
} from "@/lib/format/team-kit";

export type PitchTeam = { name: string; shortCode: string; slug: string };

const LAYOUTS = {
  narrow: {
    ballRadius: 13,
    flagWidth: 88,
    fontSize: 17,
    height: 236,
    markX: 66,
    nameY: 170,
    postHalfWidth: 58,
    postTop: 26,
    strokeWidth: 10,
    tryLine: 206,
    width: 390,
  },
  panorama: {
    ballRadius: 28,
    flagWidth: 176,
    fontSize: 30,
    height: 400,
    markX: 220,
    nameY: 270,
    postHalfWidth: 140,
    postTop: 24,
    strokeWidth: 12,
    tryLine: 346,
    width: 1088,
  },
  wide: {
    ballRadius: 26,
    flagWidth: 150,
    fontSize: 25,
    height: 390,
    markX: 114,
    nameY: 258,
    postHalfWidth: 128,
    postTop: 26,
    strokeWidth: 12,
    tryLine: 332,
    width: 720,
  },
};

type LayoutName = keyof typeof LAYOUTS;

/** 図の端とポールの間に収まる文字の大きさ。幅は全角 1、半角 0.62 で見積もる。 */
function fitFontSize(name: string, layout: LayoutName): number {
  const { fontSize, markX, postHalfWidth, strokeWidth, width } =
    LAYOUTS[layout];
  const toPost = width / 2 - postHalfWidth - strokeWidth - markX;
  const available = 2 * Math.min(markX, toPost) - 6;
  const units = [...name].reduce(
    (sum, character) => sum + (/[\x20-\x7e]/.test(character) ? 0.62 : 1),
    0,
  );

  return Math.min(fontSize, Math.floor((available / units) * 10) / 10);
}

function TeamMark({
  kit,
  language,
  layout,
  team,
  x,
}: {
  kit: ResolvedTeamKit;
  language: "en" | "ja";
  layout: LayoutName;
  team: PitchTeam;
  x: number;
}) {
  const { flagWidth, fontSize, nameY } = LAYOUTS[layout];
  const flag = getTeamFlagSvg(team.slug);
  const name = getTeamPosterName(team, language);
  const height = (flagWidth * 2) / 3;
  const centerY = nameY - fontSize * 1.35 - height / 2;
  const frame = {
    height,
    width: flagWidth,
    x: x - flagWidth / 2,
    y: centerY - height / 2,
  };

  return (
    <g className="tl-pitch-mark">
      {flag ? (
        <>
          <svg
            {...frame}
            dangerouslySetInnerHTML={{ __html: flag }}
            viewBox="0 0 3 2"
          />
          <rect {...frame} fill="none" stroke="#17191f" strokeWidth={5} />
          <rect {...frame} fill="none" stroke="#ffffff" strokeWidth={3} />
        </>
      ) : (
        <g
          transform={`translate(${x} ${centerY}) scale(${height / 29}) translate(-16 -16.5)`}
        >
          <KitBadge
            kit={kit}
            text={getTeamBadgeText(team.slug, team.shortCode)}
          />
        </g>
      )}
      <text
        className="font-body"
        fill={kit.nameColor}
        fontSize={fitFontSize(name, layout)}
        fontWeight={700}
        textAnchor="middle"
        x={x}
        y={nameY}
      >
        {name}
      </text>
    </g>
  );
}

/** 同じ内容で再描画されても中身を作り直さない。作り直すと動きが最初から始まる。 */
function PitchShapes({ html }: { html: string }) {
  const content = useMemo(() => ({ __html: html }), [html]);

  return <g dangerouslySetInnerHTML={content} />;
}

/** 両チームの色・国旗か盾・ゴールポスト。名前は図の外にも必ず文字で置く。 */
export function PitchFigure({
  away,
  desktop,
  home,
  language = "ja",
  showBall,
}: {
  away: PitchTeam;
  desktop: "narrow" | "panorama" | "wide";
  home: PitchTeam;
  language?: "en" | "ja";
  showBall: boolean;
}) {
  const kits = resolveMatchKits(home.slug, away.slug);

  return [...new Set(["narrow", desktop] as const)].map((layout) => {
    const pitch = LAYOUTS[layout];

    return (
      <svg
        aria-hidden
        className={`h-auto w-full ${desktop === "narrow" ? "" : layout === "narrow" ? "sm:hidden" : "hidden sm:block"}`}
        data-pitch-figure={layout}
        key={layout}
        viewBox={`0 0 ${pitch.width} ${pitch.height}`}
      >
        <PitchShapes
          html={buildPitchShapes({
              ...pitch,
              ...kits,
              ballRadius: showBall ? pitch.ballRadius : undefined,
            })}
        />
        <TeamMark
          kit={kits.home}
          language={language}
          layout={layout}
          team={home}
          x={pitch.markX}
        />
        <TeamMark
          kit={kits.away}
          language={language}
          layout={layout}
          team={away}
          x={pitch.width - pitch.markX}
        />
      </svg>
    );
  });
}
