import Link from "next/link";

import { HomepageSpoilerScore } from "@/components/home-user-state";
import { TeamIcon } from "@/components/team-icon";
import {
  formatCompetitionTitle,
  formatFamilyShortName,
} from "@/lib/format/competition";
import { formatKickoffJstDate } from "@/lib/format/kickoff";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamKitOrNull, resolveTeamKit } from "@/lib/format/team-kit";

import type { PlayerMatchRow } from "@/lib/db/queries/players";

const VISIBLE_MATCHES = 8;

type Result = { label: "勝ち" | "引き分け" | "負け"; opponent: number; own: number };

function getSides(match: PlayerMatchRow) {
  return match.playerSide === "away"
    ? { opponent: match.homeTeam, own: match.awayTeam }
    : { opponent: match.awayTeam, own: match.homeTeam };
}

function getResult(match: PlayerMatchRow): Result | null {
  if (
    match.status !== "finished" ||
    match.homeScore === null ||
    match.awayScore === null
  ) {
    return null;
  }

  const [own, opponent] =
    match.playerSide === "away"
      ? [match.awayScore, match.homeScore]
      : [match.homeScore, match.awayScore];

  return {
    label: own > opponent ? "勝ち" : own < opponent ? "負け" : "引き分け",
    opponent,
    own,
  };
}

function getSeasonLabel(match: PlayerMatchRow): string {
  return match.competitionFamily
    ? formatCompetitionTitle(
        formatFamilyShortName(match.competitionFamily),
        match.competitionSeason,
      )
    : formatCompetitionTitle(match.competitionName, match.competitionSeason);
}

function PlayerMatchItem({ match }: { match: PlayerMatchRow }) {
  const { opponent, own } = getSides(match);
  const kit = resolveTeamKit(own.slug);
  const result = getResult(match);
  const [date, weekday] = formatKickoffJstDate(match.kickoffAt).split(" ");
  const [, month, day] = date!.split("-").map(Number);
  const opponentName = getTeamDisplayName(opponent);

  return (
    <li>
      <Link
        className="grid min-h-14 grid-cols-[28px_58px_33px_minmax(0,1fr)_auto] max-[359px]:grid-cols-[28px_40px_33px_minmax(0,1fr)_auto] items-center gap-2 border-b border-[var(--color-rule)] py-1 text-[15px] font-bold leading-snug transition-colors hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:grid-cols-[32px_80px_33px_minmax(0,1fr)_auto] sm:gap-3.5"
        href={`/matches/${match.matchId}`}
      >
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full border-2 font-number text-sm"
          style={{
            backgroundColor: match.isStarter ? kit.ground : "transparent",
            borderColor: match.isStarter ? "#17191f" : kit.lineColor,
            color: match.isStarter ? kit.nameColor : undefined,
          }}
        >
          <span className="sr-only">{match.isStarter ? "先発" : "控え"}</span>
          {match.jerseyNumber}
        </span>
        <time dateTime={date}>
          <span className="font-number text-base">
            {month}/{day}
          </span>
          <span className="text-xs font-normal max-[359px]:hidden">
            {weekday}
          </span>
        </time>
        <span className="flex justify-center">
          <TeamIcon
            kit={resolveTeamKit(opponent.slug)}
            team={opponent}
          />
        </span>
        <span className="whitespace-nowrap sm:hidden">
          {getTeamKitOrNull(opponent.slug)?.label ?? opponentName}
        </span>
        <span className="hidden sm:inline">{opponentName}</span>
        {result ? (
          <HomepageSpoilerScore
            className="min-h-11 px-2"
            location="player_matches"
          >
            <span className="flex items-baseline justify-end gap-2">
              <span className="text-xs">{result.label}</span>
              <span
                className={`min-w-7 text-right font-number text-[21px] tabular-nums ${result.label === "負け" ? "text-[#686b72]" : ""}`}
              >
                {result.own}
              </span>
              <span className="sr-only">対</span>
              <span className="min-w-6 text-right font-number text-[17px] tabular-nums text-[#686b72]">
                {result.opponent}
              </span>
            </span>
          </HomepageSpoilerScore>
        ) : (
          <span className="text-xs text-[var(--color-ink-muted)]">予定</span>
        )}
      </Link>
    </li>
  );
}

function MatchesBySeason({ matches }: { matches: PlayerMatchRow[] }) {
  const groups: PlayerMatchRow[][] = [];

  for (const match of matches) {
    const current = groups.at(-1);

    if (current && getSeasonLabel(current[0]!) === getSeasonLabel(match)) {
      current.push(match);
    } else {
      groups.push([match]);
    }
  }

  return groups.map((group) => (
    <div key={group[0]!.matchId}>
      <h3 className="mt-5 border-b border-[var(--color-ink)] pb-1.5 font-heading text-[17px] font-extrabold">
        {getSeasonLabel(group[0]!)}
      </h3>
      <ul>
        {group.map((match) => (
          <PlayerMatchItem key={match.matchId} match={match} />
        ))}
      </ul>
    </div>
  ));
}

export function PlayerMatches({
  matches,
  teamSlug,
}: {
  matches: PlayerMatchRow[];
  teamSlug: string;
}) {
  const results = matches.flatMap((match) => getResult(match) ?? []);
  const count = (label: Result["label"]) =>
    results.filter((result) => result.label === label).length;
  const wins = count("勝ち");
  const draws = count("引き分け");
  const losses = count("負け");
  const kit = resolveTeamKit(teamSlug);
  const hidden = matches.slice(VISIBLE_MATCHES);

  return (
    <>
      {results.length > 0 && (
        <p
          aria-label={`${wins}勝${draws > 0 ? `${draws}分` : ""}${losses}敗`}
          className="mt-3 flex h-10 border border-[var(--color-ink)] text-sm font-bold"
          data-spoiler-outcome
          role="img"
        >
          {[
            { label: `${wins}勝`, style: { backgroundColor: kit.ground, color: kit.nameColor }, value: wins },
            { label: `${draws}分`, style: { backgroundColor: "#d9d4c8", color: "#20232a" }, value: draws },
            { label: `${losses}敗`, style: { backgroundColor: "#686b72", color: "#ffffff" }, value: losses },
          ]
            .filter(({ value }) => value > 0)
            .map(({ label, style, value }) => (
              <span
                className="flex min-w-11 items-center justify-center whitespace-nowrap"
                key={label}
                style={{ ...style, flexGrow: value, flexBasis: 0 }}
              >
                {label}
              </span>
            ))}
        </p>
      )}
      <p className="mt-1.5 text-[13px] text-[var(--color-ink-muted)]">
        {results.length > 0 &&
          `直近${results.length}試合のチームの勝敗です。`}
        丸の数字は背番号で、色のない丸は控えです。
      </p>
      <MatchesBySeason matches={matches.slice(0, VISIBLE_MATCHES)} />
      {hidden.length > 0 && (
        <details className="group">
          <summary className="mt-4 inline-flex min-h-11 cursor-pointer list-none items-center rounded-full border border-[var(--color-ink)] px-4 text-sm font-bold marker:content-none hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] group-open:hidden [&::-webkit-details-marker]:hidden">
            残り{hidden.length}試合を表示
          </summary>
          <MatchesBySeason matches={hidden} />
        </details>
      )}
    </>
  );
}
