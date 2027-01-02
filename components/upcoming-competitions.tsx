import Link from "next/link";

import { TeamIcon } from "@/components/team-icon";
import { getDaysUntilKickoff } from "@/lib/format/countdown";
import { formatKickoffPoster } from "@/lib/format/kickoff";
import { getTeamDisplayName } from "@/lib/format/team";
import { resolveTeamKit } from "@/lib/format/team-kit";

import type { UpcomingMatch } from "@/lib/db/queries/matches";

export type UpcomingCompetition = {
  href: string;
  /** 日本の初戦を数えているとき true。それ以外は開幕戦を数える。 */
  isJapanMatch: boolean;
  match: UpcomingMatch;
  title: string;
};

/** 参加国が毎年同じ大会は、全部の国旗を並べる。 */
const FIXED_TEAMS: Record<string, string[]> = {
  "six-nations": [
    "ireland",
    "england",
    "france",
    "wales",
    "scotland",
    "italy",
  ],
};

export function UpcomingCompetitions({
  competitions,
  now,
}: {
  competitions: UpcomingCompetition[];
  now: Date;
}) {
  if (competitions.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="upcoming-competitions-heading"
      className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]"
    >
      <h2
        className="font-heading text-2xl font-extrabold"
        id="upcoming-competitions-heading"
      >
        開幕を待つ大会
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
        {competitions.map(({ href, isJapanMatch, match, title }) => {
          const days = getDaysUntilKickoff(match.kickoffAt, now);
          const event = isJapanMatch ? "日本の初戦" : "開幕";
          const { date, time } = formatKickoffPoster(match.kickoffAt);
          const teams = FIXED_TEAMS[match.competition.family]?.map((slug) => ({
            shortCode: "",
            slug,
          })) ?? [match.homeTeam, match.awayTeam];

          return (
            <Link
              className="group block border border-[var(--color-ink)] bg-card p-4 transition-colors hover:bg-[#f3ecdc] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              href={href}
              key={href}
            >
              <span aria-hidden className="flex flex-wrap gap-1.5">
                {teams.map((team) => (
                  <TeamIcon
                    key={team.slug}
                    kit={resolveTeamKit(team.slug)}
                    team={team}
                  />
                ))}
              </span>
              <strong className="mt-2.5 block font-heading text-[19px] font-extrabold leading-snug group-hover:underline group-hover:underline-offset-4">
                {title}
              </strong>
              <span className="mt-1 flex items-baseline gap-1 text-[15px] font-bold">
                {days <= 1 ? (
                  `${days <= 0 ? "今日" : "明日"}、${event}`
                ) : (
                  <>
                    <span className="font-number text-[40px] leading-none">
                      {days}
                    </span>
                    日後に{event}
                  </>
                )}
              </span>
              <span className="mt-1 block text-[13px] leading-6 text-[var(--color-ink-muted)]">
                {date} {match.kickoffTimeTbd ? "時刻未定" : time}　
                {getTeamDisplayName(match.homeTeam)} 対{" "}
                {getTeamDisplayName(match.awayTeam)}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
