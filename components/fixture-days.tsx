import Link from "next/link";

import { DayHeading } from "@/components/day-heading";
import { TeamIcon } from "@/components/team-icon";
import { formatKickoffJstDate, formatKickoffPoster } from "@/lib/format/kickoff";
import { groupMatchesByDay } from "@/lib/format/match-groups";
import { getStatusPresentation } from "@/lib/format/status";
import { getTeamDisplayName } from "@/lib/format/team";
import { resolveMatchKits } from "@/lib/format/team-kit";

import type { MatchListItem } from "@/lib/db/queries/matches";
import type { CSSProperties } from "react";

/** 帯の半分に収まらない長さの名前は、短い呼び名にする。 */
const MAX_NAME_LENGTH = 7;

/** これからの試合を 1 行で見せる細い帯。スコアは出さない。 */
export function FixtureStrip({ match }: { match: MatchListItem }) {
  const kits = resolveMatchKits(match.homeTeam.slug, match.awayTeam.slug);
  const sides = [
    { kit: kits.home, team: match.homeTeam },
    { kit: kits.away, team: match.awayTeam },
  ].map(({ kit, team }, index) => {
    const name = getTeamDisplayName(team);
    const length = [...name].length;

    return (
      <span
        className={`flex min-w-0 items-center gap-1 px-1 min-[360px]:gap-1.5 min-[360px]:px-2 max-[359px]:[&>svg]:h-[18px] max-[359px]:[&>svg]:w-auto ${index === 1 ? "order-last flex-row-reverse" : ""}`}
        key={index}
        style={{ backgroundColor: kit.ground, color: kit.nameColor }}
      >
        <TeamIcon kit={kit} team={team} />
        <span aria-hidden className={`whitespace-nowrap text-[11px] sm:text-sm ${length === MAX_NAME_LENGTH ? "min-[360px]:text-xs" : "min-[360px]:text-sm"}`}>
          {length > MAX_NAME_LENGTH ? (kit.label ?? team.shortCode) : name}
        </span>
        <span className="sr-only">{name}</span>
      </span>
    );
  });

  return (
    <Link
      className="group relative grid min-h-[50px] grid-cols-[1fr_auto_1fr] border border-[var(--color-ink-strong)] bg-[var(--color-ink-strong)] font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
      data-match-layout="strip"
      href={`/matches/${match.id}`}
      style={
        {
          "--team-away": kits.away.ground,
          "--team-home": kits.home.ground,
        } as CSSProperties
      }
    >
      {sides}
      <span className="flex min-w-[58px] items-center justify-center px-1 group-hover:underline min-[360px]:min-w-[72px]">
        {match.status !== "scheduled" ? (
          <span className="text-xs">
            {getStatusPresentation(match.status).label}
          </span>
        ) : match.kickoffTimeTbd ? (
          <time
            className="text-xs"
            dateTime={formatKickoffJstDate(match.kickoffAt).slice(0, 10)}
          >
            時刻未定
          </time>
        ) : (
          <time className="font-number text-[19px]" dateTime={match.kickoffAt}>
            {formatKickoffPoster(match.kickoffAt).time}
          </time>
        )}
      </span>
    </Link>
  );
}

/** これからの試合を日ごとに並べる。 */
export function FixtureDays({ matches }: { matches: MatchListItem[] }) {
  return groupMatchesByDay(matches).map((dayMatches) => (
    <div className="mt-3" key={dayMatches[0]!.id}>
      <DayHeading
        count={dayMatches.length}
        kickoffAt={dayMatches[0]!.kickoffAt}
      />
      <div className="grid gap-2 pt-1 sm:grid-cols-2 sm:gap-x-4">
        {dayMatches.map((match) => (
          <FixtureStrip key={match.id} match={match} />
        ))}
      </div>
    </div>
  ));
}
