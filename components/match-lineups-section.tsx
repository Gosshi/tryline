import Link from "next/link";
import { Fragment } from "react";

import { TeamIcon } from "@/components/team-icon";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";
import { getTeamPosterName, resolveTeamKit } from "@/lib/format/team-kit";
import { playerNamesLikelyMatch } from "@/lib/stats/player-stats";

import type { MatchEventRow } from "@/lib/db/queries/match-events";
import type { MatchLineupPlayer } from "@/lib/db/queries/match-lineups";

type LineupTeam = { id: string; name: string; shortCode: string; slug: string };

type MatchLineupsSectionProps = {
  away: LineupTeam;
  events?: MatchEventRow[];
  home: LineupTeam;
  language?: "en" | "ja";
  players: MatchLineupPlayer[];
};

const LABELS = {
  en: { bench: "Replacements", title: "Line-ups", try: "Try" },
  ja: { bench: "控え", title: "出場選手", try: "トライ" },
} as const;

/** 両チームの出場選手を、背番号をまん中にして左右に並べる。 */
export function MatchLineupsSection({
  away,
  events = [],
  home,
  language = "ja",
  players,
}: MatchLineupsSectionProps) {
  if (players.length === 0) {
    return null;
  }

  const labels = LABELS[language];
  const triesByPlayer = new Map<MatchLineupPlayer, number>();

  for (const event of events) {
    if (event.type !== "try" || event.isPenaltyTry) continue;

    const scorers = players.filter(
      (player) =>
        player.teamId === event.teamId &&
        playerNamesLikelyMatch(player.playerName, event.playerName),
    );

    // 同じ姓の選手がいて 1 人に決まらないときは、印を付けない。
    if (scorers.length === 1) {
      triesByPlayer.set(
        scorers[0]!,
        (triesByPlayer.get(scorers[0]!) ?? 0) + 1,
      );
    }
  }

  const renderRows = (isStarter: boolean) => {
    const group = players.filter((player) => player.isStarter === isStarter);
    const numbers = [
      ...new Set(group.map((player) => player.jerseyNumber)),
    ].sort((left, right) => left - right);

    return (
      <ol>
        {numbers.map((number) => {
          const find = (isHome: boolean) =>
            group.find(
              (player) =>
                player.jerseyNumber === number &&
                (player.teamId === home.id) === isHome,
            );

          return (
            <li
              className="grid min-h-11 grid-cols-[minmax(0,1fr)_34px_minmax(0,1fr)] items-center gap-1.5 border-b border-[var(--color-rule)] text-sm font-bold leading-snug sm:text-base"
              key={number}
            >
              <PlayerCell
                className="text-right"
                label={labels.try}
                player={find(true)}
                tries={triesByPlayer}
              />
              <span className="text-center font-number text-[17px] text-[var(--color-ink-muted)]">
                {number}
              </span>
              <PlayerCell
                label={labels.try}
                player={find(false)}
                tries={triesByPlayer}
              />
            </li>
          );
        })}
      </ol>
    );
  };
  const hasBench = players.some((player) => !player.isStarter);

  return (
    <section className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]">
      <h2 className="font-heading text-2xl font-extrabold text-[var(--color-ink)]">
        {labels.title}
      </h2>
      <div className="grid grid-cols-2 gap-10 border-b border-[var(--color-ink)]">
        {[home, away].map((team, index) => (
          <Link
            className={`flex min-h-12 items-center gap-1.5 text-sm font-bold underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:text-base ${index === 0 ? "flex-row-reverse text-right" : ""}`}
            href={`/teams/${team.slug}`}
            key={team.id}
          >
            <TeamIcon kit={resolveTeamKit(team.slug)} team={team} />
            {getTeamPosterName(team, language)}
          </Link>
        ))}
      </div>
      {renderRows(true)}
      {hasBench && (
        <>
          <h3 className="border-b border-[var(--color-ink)] pb-1.5 pt-4 text-center font-heading text-[17px] font-extrabold">
            {labels.bench}
          </h3>
          {renderRows(false)}
        </>
      )}
    </section>
  );
}

function PlayerCell({
  className = "",
  label,
  player,
  tries,
}: {
  className?: string;
  label: string;
  player: MatchLineupPlayer | undefined;
  tries: Map<MatchLineupPlayer, number>;
}) {
  if (!player) {
    return <span />;
  }

  // カタカナの名前は「・」のうしろで折り返す。
  const name = (formatPlayerNameDisplay(player.playerName) ?? "")
    .split(/(?=・)/)
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 && "・"}
        {index > 0 && <wbr />}
        {part.replace("・", "")}
      </Fragment>
    ));
  const count = tries.get(player) ?? 0;

  const content = (
    <>
      <span>{name}</span>
      {count > 0 && (
        <span
          className="text-xs text-[var(--color-accent)]"
          data-spoiler-content="tries"
        >
          {label}
          {count > 1 && ` ${count}`}
        </span>
      )}
    </>
  );
  const contentClass = "flex min-h-11 flex-col justify-center py-1";

  return (
    <span
      className={`min-w-0 [overflow-wrap:anywhere] [word-break:keep-all] ${className}`}
    >
      {player.playerSlug ? (
        <Link
          className={`${contentClass} underline-offset-4 hover:text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]`}
          href={`/players/${player.playerSlug}`}
        >
          {content}
        </Link>
      ) : (
        <span className={contentClass}>{content}</span>
      )}
    </span>
  );
}
