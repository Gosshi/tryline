import Link from "next/link";

import { TeamIcon } from "@/components/team-icon";
import { resolveTeamKit } from "@/lib/format/team-kit";

import type { CSSProperties } from "react";

export type SeasonRanking = {
  href: string | null;
  matchCount: number;
  ranking: Array<{ teamName: string; teamShortCode: string; teamSlug: string }>;
  season: string;
};

const ROW_CLASS =
  "grid grid-cols-[50px_minmax(0,1fr)_repeat(var(--places),35px)] items-center sm:grid-cols-[90px_minmax(0,1fr)_repeat(var(--places),100px)]";

/** 年ごとの順位を国旗で並べる。優勝だけはその国の色の帯にする。 */
export function SeasonRankings({ seasons }: { seasons: SeasonRanking[] }) {
  const places = Math.max(0, ...seasons.map(({ ranking }) => ranking.length)) - 1;
  const style = { "--places": Math.max(places, 1) } as CSSProperties;

  return (
    <div className="mt-2" style={style}>
      {places > 0 && (
        <div
          aria-hidden
          className={`${ROW_CLASS} pb-1 text-xs font-bold text-[var(--color-ink-muted)]`}
        >
          <span />
          <span>優勝</span>
          {Array.from({ length: places }, (_, index) => (
            <span className="text-center" key={index}>
              {index + 2}位
            </span>
          ))}
        </div>
      )}
      <ul className="border-b border-[var(--color-rule)]">
        {seasons.map(({ href, matchCount, ranking, season }) => {
          const [champion, ...others] = ranking;
          const kit = champion ? resolveTeamKit(champion.teamSlug) : null;
          const row = (
            <>
              <span className="font-number text-[19px] font-bold sm:text-[22px]">
                {season}
              </span>
              {champion && kit ? (
                <>
                  <span
                    className="mr-1 flex min-h-10 min-w-0 items-center gap-1.5 border border-[var(--color-ink)] px-1.5 text-[13px] font-bold sm:mr-4 sm:text-base [&_svg]:h-[18px] [&_svg]:w-[27px]"
                    style={{ backgroundColor: kit.ground, color: kit.nameColor }}
                  >
                    <TeamIcon
                      kit={kit}
                      team={{
                        shortCode: champion.teamShortCode,
                        slug: champion.teamSlug,
                      }}
                    />
                    <span className="sr-only">優勝 </span>
                    <span className="truncate max-[359px]:sr-only">
                      {champion.teamName}
                    </span>
                  </span>
                  {others.map((team, index) => (
                    <span
                      className="flex justify-center [&_svg]:h-[18px] [&_svg]:w-[27px] sm:[&_svg]:h-6 sm:[&_svg]:w-9"
                      key={team.teamSlug}
                    >
                      <TeamIcon
                        kit={resolveTeamKit(team.teamSlug)}
                        team={{
                          shortCode: team.teamShortCode,
                          slug: team.teamSlug,
                        }}
                      />
                      <span className="sr-only">
                        {index + 2}位 {team.teamName}
                      </span>
                    </span>
                  ))}
                </>
              ) : (
                <span
                  className={`col-[2/-1] text-sm ${href ? "underline underline-offset-4" : "text-[var(--color-ink-muted)]"}`}
                >
                  {href ? `${matchCount}試合の結果` : "準備中"}
                </span>
              )}
            </>
          );
          const rowClass = `${ROW_CLASS} relative min-h-[54px]`;

          return (
            <li className="border-t border-[var(--color-rule)]" key={season}>
              {href ? (
                <Link
                  className={`${rowClass} transition-colors hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]`}
                  href={href}
                >
                  {row}
                </Link>
              ) : (
                <div className={rowClass}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
