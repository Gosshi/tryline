import Link from "next/link";

import { KickoffCountdown } from "@/components/kickoff-countdown";
import { PitchFigure } from "@/components/pitch-figure";
import { SpoilerScore } from "@/components/spoiler-score";
import { TeamIcon } from "@/components/team-icon";
import { formatFamilyShortName } from "@/lib/format/competition";
import { formatKickoffPoster, getCountdownLabel } from "@/lib/format/kickoff";
import { getStatusPresentation } from "@/lib/format/status";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamColor } from "@/lib/format/team-identity";
import { resolveTeamKit } from "@/lib/format/team-kit";
import { formatVenueJa } from "@/lib/format/venue-ja";

import type {
  CalendarMatch,
  MatchListItem,
  UpcomingMatch,
} from "@/lib/db/queries/matches";
import type { CSSProperties } from "react";

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";
const LATE_NIGHT_END_HOUR = 4;

function toTeam(team: CalendarMatch["homeTeam"]) {
  return {
    name: getTeamDisplayName(team),
    shortCode: team.shortCode,
    slug: team.slug,
  };
}

/** 日曜 01:40 を「土曜の深夜」と添えて、日付の勘違いを防ぐ。 */
export function getLateNightLabel(
  kickoffAt: string,
  kickoffTimeTbd: boolean,
): string | null {
  const jst = new Date(Date.parse(kickoffAt) + 9 * 3_600_000);

  return kickoffTimeTbd || jst.getUTCHours() >= LATE_NIGHT_END_HOUR
    ? null
    : `${"土日月火水木金"[jst.getUTCDay()]}曜の深夜`;
}

export function CalendarMatchMarks({ match }: { match: CalendarMatch }) {
  return [match.homeTeam, match.awayTeam].map((team, index) => (
    <span
      className="flex h-[18px] w-[21px] items-center justify-center sm:h-[26px] sm:w-9"
      key={index}
    >
      <TeamIcon kit={resolveTeamKit(team.slug)} team={team} />
    </span>
  ));
}

type CalendarRowMatch = MatchListItem & {
  hasPreview: boolean;
  hasRecap: boolean;
};

export function CalendarMatchRow({
  broadcasts,
  label,
  location = "calendar",
  match,
}: {
  broadcasts: string | null;
  label: string | null;
  location?: string;
  match: CalendarRowMatch;
}) {
  const home = toTeam(match.homeTeam);
  const away = toTeam(match.awayTeam);
  const { awayScore, homeScore } = match;
  const isFinished = match.status === "finished";
  const hasScore = isFinished && homeScore !== null && awayScore !== null;
  const loser =
    !hasScore || homeScore === awayScore
      ? null
      : homeScore < awayScore
        ? "home"
        : "away";
  const lateNight = getLateNightLabel(match.kickoffAt, match.kickoffTimeTbd);
  const content = match.hasRecap
    ? "レビュー"
    : match.hasPreview && !isFinished
      ? "プレビュー"
      : null;

  return (
    <Link
      className={`relative grid content-start items-center gap-x-2.5 border-t border-[var(--color-rule)] py-3 leading-snug transition-colors hover:bg-card ${FOCUS_CLASS} ${
        hasScore
          ? "grid-cols-[52px_minmax(0,1fr)_auto]"
          : "grid-cols-[62px_minmax(0,1fr)_auto]"
      }`}
      data-match-layout="calendar"
      href={`/matches/${match.id}`}
      style={
        {
          "--team-away": getTeamColor(away.slug),
          "--team-home": getTeamColor(home.slug),
        } as CSSProperties
      }
    >
      <span className="text-[11px] font-bold text-[var(--color-brass)]">
        {match.kickoffTimeTbd ? (
          <span className="text-sm text-[var(--color-ink)]">時刻未定</span>
        ) : (
          <time
            className="block font-number text-xl leading-tight text-[var(--color-ink)] lg:text-[22px]"
            dateTime={match.kickoffAt}
          >
            {formatKickoffPoster(match.kickoffAt).time}
          </time>
        )}
        {lateNight}
      </span>
      <span className={hasScore ? "text-sm" : "text-[15px]"}>
        {(["home", "away"] as const).map((side) => {
          const team = side === "home" ? home : away;

          return (
            <span
              className={`flex min-h-[31px] items-center gap-2 font-bold ${loser === side ? "tl-calendar-loser" : ""}`}
              key={side}
            >
              <span className="flex w-[33px] shrink-0 justify-center">
                <TeamIcon kit={resolveTeamKit(team.slug)} team={team} />
              </span>
              <span className="min-w-0">{team.name}</span>
            </span>
          );
        })}
      </span>
      {hasScore ? (
        <SpoilerScore
          className="min-h-11 px-1.5"
          label="結果"
          location={location}
        >
          <span className="sr-only">
            {`${home.name} ${homeScore} - ${awayScore} ${away.name}`}
          </span>
          <span
            aria-hidden
            className="block text-right font-number text-[23px] font-bold tabular-nums leading-[31px]"
          >
            <span
              className={`block ${loser === "home" ? "text-[#686b72]" : ""}`}
            >
              {homeScore}
            </span>
            <span
              className={`block ${loser === "away" ? "text-[#686b72]" : ""}`}
            >
              {awayScore}
            </span>
          </span>
        </SpoilerScore>
      ) : (
        <span className="text-xs font-bold text-[var(--color-accent)]">
          {match.status === "scheduled" ? (
            <span aria-hidden>→</span>
          ) : (
            getStatusPresentation(match.status).label
          )}
        </span>
      )}
      <span className="col-start-2 col-end-4 mt-1 flex flex-wrap gap-x-3 text-xs leading-5 text-[var(--color-ink-muted)]">
        {content && (
          <span className="font-bold text-[var(--color-accent)]">
            {content} <span aria-hidden>→</span>
          </span>
        )}
        {label && (
          <span className="font-bold text-[var(--color-brass)]">{label}</span>
        )}
        {match.venue && <span>{formatVenueJa(match.venue)}</span>}
        {broadcasts && <span>{broadcasts}</span>}
      </span>
    </Link>
  );
}

export function CalendarPoster({
  broadcasts,
  className = "",
  label,
  match,
  now,
  showDate = false,
}: {
  broadcasts: string | null;
  className?: string;
  label: string;
  match: UpcomingMatch;
  now: number;
  showDate?: boolean;
}) {
  const home = toTeam(match.homeTeam);
  const away = toTeam(match.awayTeam);
  const kickoff = formatKickoffPoster(match.kickoffAt);
  const lateNight = getLateNightLabel(match.kickoffAt, match.kickoffTimeTbd);

  return (
    <Link
      aria-label={`${home.name} 対 ${away.name} の試合ページ`}
      className={`block self-start overflow-hidden bg-[var(--color-ink-strong)] font-bold text-white ${FOCUS_CLASS} ${className}`}
      href={`/matches/${match.id}`}
    >
      <PitchFigure away={away} desktop="narrow" home={home} showBall />
      <div className="px-4 pb-3.5 pt-2.5 sm:px-6">
        <p className="flex flex-wrap justify-between gap-x-3 text-[13px] text-[#d5b88b]">
          <span>
            {label}{" "}
            <span className="ml-1">
              {formatFamilyShortName(match.competition.family)}
            </span>
          </span>
          <KickoffCountdown
            initialLabel={getCountdownLabel(match.kickoffAt, now)}
            kickoffAt={match.kickoffAt}
            kickoffTimeTbd={match.kickoffTimeTbd}
          />
        </p>
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          {showDate && <span>{kickoff.date}</span>}
          {match.kickoffTimeTbd ? (
            <span className="text-lg">時刻未定</span>
          ) : (
            <span className="font-number text-[34px] leading-tight lg:text-[44px]">
              {kickoff.time}
            </span>
          )}
          {lateNight && (
            <span className="text-[13px] text-[#d5b88b]">{lateNight}</span>
          )}
          <span className="ml-auto text-sm">試合ページへ →</span>
        </p>
        <p className="flex flex-wrap gap-x-3 text-xs leading-5 text-[var(--color-rule)]">
          {match.venue && <span>{formatVenueJa(match.venue)}</span>}
          {broadcasts && <span>{broadcasts}</span>}
        </p>
      </div>
    </Link>
  );
}
