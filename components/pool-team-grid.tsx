import Link from "next/link";

import { TeamIcon } from "@/components/team-icon";
import { formatPoolName } from "@/lib/format/competition";
import { resolveTeamKit } from "@/lib/format/team-kit";

import type { PoolStanding } from "@/lib/db/queries/standings";

export type PoolTeam = { name: string; shortCode: string; slug: string };

type PoolTeamGridProps = {
  ariaLabel: string;
  /** プールを押したときの行き先。渡さなければ押せない枠になる。 */
  getPoolHref?: (poolName: string) => string;
  poolStandings: PoolStanding[];
  teams?: PoolTeam[];
};

export function PoolTeamGrid({
  ariaLabel,
  getPoolHref,
  poolStandings,
  teams = [],
}: PoolTeamGridProps) {
  if (poolStandings.length === 0) {
    return null;
  }

  const teamByName = new Map(teams.map((team) => [team.name, team]));
  const hasPools = poolStandings.length > 1;

  return (
    <section
      aria-label={ariaLabel}
      className={`grid gap-px border border-[var(--color-ink)] bg-[var(--color-ink)] ${hasPools ? "grid-cols-2 sm:grid-cols-3" : ""}`}
    >
      {poolStandings.map((pool) => {
        const label = formatPoolName(pool.poolName);
        const letter = /^プール([A-Z])$/.exec(label)?.[1];
        const rows = pool.standings
          .map((row) => ({ row, team: teamByName.get(row.teamName) }))
          .sort(
            (left, right) =>
              Number(right.team?.slug === "japan") -
              Number(left.team?.slug === "japan"),
          );
        const hasJapan = rows[0]?.team?.slug === "japan";
        const content = (
          <>
            {pool.poolName && (
              <span
                className={`block font-bold leading-none ${letter ? "font-number text-2xl" : "text-base"} ${hasJapan ? "text-[#bf1a2f]" : ""}`}
              >
                {letter && <span className="sr-only">プール</span>}
                {letter ?? label}
              </span>
            )}
            <ul
              className={`space-y-1.5 ${pool.poolName ? "mt-2.5" : ""} ${hasPools ? "" : "sm:columns-2"}`}
            >
              {rows.map(({ row, team }) => (
                <li
                  className="flex min-h-7 items-center gap-2 text-[13px] font-bold leading-snug max-[359px]:gap-1.5 max-[359px]:text-[11px] max-[359px]:tracking-tighter sm:text-sm"
                  key={row.position}
                >
                  {team && (
                    <TeamIcon kit={resolveTeamKit(team.slug)} team={team} />
                  )}
                  {row.teamName === "-" ? (
                    <span className="text-[var(--color-ink-muted)]">
                      未確定
                    </span>
                  ) : (
                    <span
                      className={
                        team?.slug === "japan"
                          ? "underline decoration-[#bf1a2f] decoration-[3px] underline-offset-4"
                          : undefined
                      }
                    >
                      {row.teamName}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        );

        return getPoolHref && pool.poolName ? (
          <Link
            className="block bg-card p-2.5 pb-3 transition-colors hover:bg-[#f3ecdc] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)] sm:p-4"
            href={getPoolHref(pool.poolName)}
            key={pool.poolName}
          >
            {content}
          </Link>
        ) : (
          <div className="bg-card p-2.5 pb-3 sm:p-4" key={pool.poolName}>
            {content}
          </div>
        );
      })}
    </section>
  );
}
