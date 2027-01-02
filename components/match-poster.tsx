import Link from "next/link";

import { KitBadge } from "@/components/kit-badge";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { formatKickoffPoster } from "@/lib/format/kickoff";
import { buildPitchShapes } from "@/lib/format/pitch-shapes";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import {
  getTeamBadgeText,
  getTeamPosterName,
  resolveMatchKits,
  type ResolvedTeamKit,
} from "@/lib/format/team-kit";

import type { HomeBoardMatch } from "@/lib/home-selection";

const LAYOUTS = {
  narrow: {
    ballRadius: 13,
    className: "sm:hidden",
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
  wide: {
    ballRadius: 26,
    className: "hidden sm:block",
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

type PosterTeam = HomeBoardMatch["homeTeam"];

function TeamMark({
  kit,
  layout,
  team,
  x,
}: {
  kit: ResolvedTeamKit;
  layout: keyof typeof LAYOUTS;
  team: PosterTeam;
  x: number;
}) {
  const { flagWidth, fontSize, nameY } = LAYOUTS[layout];
  const flag = getTeamFlagSvg(team.slug);
  const height = (flagWidth * 2) / 3;
  const centerY = nameY - fontSize * 1.35 - height / 2;
  const frame = { height, width: flagWidth, x: x - flagWidth / 2, y: centerY - height / 2 };

  return (
    <>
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
          <KitBadge kit={kit} text={getTeamBadgeText(team.slug, team.shortCode)} />
        </g>
      )}
      <text
        className="font-body"
        fill={kit.nameColor}
        fontSize={fontSize}
        fontWeight={700}
        textAnchor="middle"
        x={x}
        y={nameY}
      >
        {getTeamPosterName(team)}
      </text>
    </>
  );
}

export function MatchPoster({
  countdownLabel,
  match,
}: {
  countdownLabel: string;
  match: HomeBoardMatch;
}) {
  const kickoff = formatKickoffPoster(match.kickoffAt);
  const kits = resolveMatchKits(match.homeTeam.slug, match.awayTeam.slug);

  return (
    <Link
      aria-label={`${match.homeTeam.name} 対 ${match.awayTeam.name} の試合ページ`}
      className="block border-y border-[var(--color-ink-strong)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--color-accent)] lg:border-l"
      href={`/matches/${match.id}`}
    >
      {(["narrow", "wide"] as const).map((layout) => {
        const { className, markX, ...pitch } = LAYOUTS[layout];

        return (
          <svg
            aria-hidden
            className={`h-auto w-full ${className}`}
            key={layout}
            viewBox={`0 0 ${pitch.width} ${pitch.height}`}
          >
            <g
              dangerouslySetInnerHTML={{
                __html: buildPitchShapes({ ...pitch, ...kits }),
              }}
            />
            <TeamMark
              kit={kits.home}
              layout={layout}
              team={match.homeTeam}
              x={markX}
            />
            <TeamMark
              kit={kits.away}
              layout={layout}
              team={match.awayTeam}
              x={pitch.width - markX}
            />
          </svg>
        );
      })}
      <div className="bg-[var(--color-ink-strong)] px-4 py-3 text-white sm:px-6">
        <p className="flex flex-wrap justify-between gap-x-4 text-[13px] font-bold text-[#d5b88b]">
          <span>
            {formatCompetitionTitle(
              match.competition,
              match.competition.season,
            )}
          </span>
          <span>{countdownLabel}</span>
        </p>
        <p className="flex items-baseline justify-between gap-3 font-bold">
          <span className="flex flex-wrap items-baseline gap-x-2 sm:gap-x-3">
            <span className="text-lg">{kickoff.date}</span>
            {match.kickoffTimeTbd ? (
              <span className="text-lg">時刻未定</span>
            ) : (
              <span className="whitespace-nowrap">
                <span className="font-number text-3xl sm:text-4xl">
                  {kickoff.time}
                </span>
                <span className="ml-2 text-[13px] text-[#d5b88b]">
                  日本時間
                </span>
              </span>
            )}
          </span>
          <span className="shrink-0 text-sm">試合ページへ →</span>
        </p>
      </div>
    </Link>
  );
}
