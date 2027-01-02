import Link from "next/link";

import { ScoreDuel } from "@/components/score-duel";
import { TeamIcon } from "@/components/team-icon";
import {
  formatKickoffJstDate,
  formatKickoffPoster,
} from "@/lib/format/kickoff";
import { resolveMatchKits, resolveTeamKit } from "@/lib/format/team-kit";
import { formatVenueJa } from "@/lib/format/venue-ja";

import type { ReactNode } from "react";

export type TeamPageOpponent = {
  name: string;
  shortCode: string;
  slug: string;
};

export type TeamFixture = {
  broadcasts: string;
  id: string;
  kickoffAt: string;
  kickoffTimeTbd: boolean;
  opponent: TeamPageOpponent;
  venue: string | null;
};

export type TeamResult = {
  hasRecap: boolean;
  id: string;
  kickoffAt: string;
  opponent: TeamPageOpponent;
  opponentScore: number;
  teamScore: number;
};

const ROW_CLASS =
  "border-b border-[var(--color-rule)] transition-colors hover:bg-[var(--color-panel)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function FoldedRows({ rows, visible }: { rows: ReactNode[]; visible: number }) {
  const hidden = rows.slice(visible);

  return (
    <>
      <ol>{rows.slice(0, visible)}</ol>
      {hidden.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center py-3 text-sm font-bold text-[var(--color-accent)]">
            残り {hidden.length} 試合を表示
          </summary>
          <ol>{hidden}</ol>
        </details>
      )}
    </>
  );
}

function formatMonthDay(kickoffAt: string): string {
  return formatKickoffJstDate(kickoffAt)
    .slice(5, 10)
    .split("-")
    .map(Number)
    .join("/");
}

function formatWeekday(kickoffAt: string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    weekday: "short",
  }).format(new Date(kickoffAt));
}

/** 放送局が全試合で同じなら 1 行にまとめ、違えば試合ごとに出す。 */
export function TeamFixtures({ fixtures }: { fixtures: TeamFixture[] }) {
  const shared =
    fixtures[0]?.broadcasts &&
    fixtures.every(({ broadcasts }) => broadcasts === fixtures[0]!.broadcasts)
      ? fixtures[0].broadcasts
      : null;

  return (
    <>
      {shared && (
        <p className="mt-1 text-xs leading-6 text-[var(--color-ink-muted)]">
          放送・配信は{fixtures.length > 1 ? "どの試合も" : ""} {shared} です。
        </p>
      )}
      <FoldedRows
        rows={fixtures.map((fixture) => (
          <li key={fixture.id}>
            <Link
              className={`grid grid-cols-[68px_33px_1fr_auto] items-center gap-2.5 py-2.5 leading-snug sm:grid-cols-[104px_40px_1fr_auto] ${ROW_CLASS}`}
              href={`/matches/${fixture.id}`}
            >
              <time
                className="text-[13px] font-bold"
                dateTime={
                  fixture.kickoffTimeTbd
                    ? formatKickoffJstDate(fixture.kickoffAt).slice(0, 10)
                    : fixture.kickoffAt
                }
              >
                {formatMonthDay(fixture.kickoffAt)}(
                {formatWeekday(fixture.kickoffAt)})
                <span className="block font-number text-xl leading-tight">
                  {fixture.kickoffTimeTbd
                    ? "未定"
                    : formatKickoffPoster(fixture.kickoffAt).time}
                </span>
              </time>
              <span className="flex justify-center">
                <TeamIcon
                  kit={resolveTeamKit(fixture.opponent.slug)}
                  team={fixture.opponent}
                />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold">
                  {fixture.opponent.name}
                </span>
                {fixture.venue && (
                  <span className="block text-xs text-[var(--color-ink-muted)]">
                    {formatVenueJa(fixture.venue)}
                  </span>
                )}
                {!shared && fixture.broadcasts && (
                  <span className="block text-xs text-[var(--color-ink-muted)]">
                    {fixture.broadcasts}
                  </span>
                )}
              </span>
              <span aria-hidden className="text-[var(--color-accent)]">
                →
              </span>
            </Link>
          </li>
        ))}
        visible={4}
      />
    </>
  );
}

const SAME_SEASON_MS = 330 * 86_400_000;

export function TeamResults({
  now,
  results,
  team,
}: {
  now: number;
  results: TeamResult[];
  team: TeamPageOpponent;
}) {
  const largestMargin = Math.max(
    1,
    ...results.map(({ opponentScore, teamScore }) =>
      Math.abs(opponentScore - teamScore),
    ),
  );

  return (
    <FoldedRows
      rows={results.map((result) => (
        <li data-tl-motion="bar" key={result.id}>
          <Link
            className={`block pb-2.5 pt-2 ${ROW_CLASS}`}
            href={`/matches/${result.id}`}
          >
            <span className="flex items-center gap-2 text-[13px] leading-snug">
              <time
                className="w-10 shrink-0 text-[var(--color-ink-muted)]"
                dateTime={formatKickoffJstDate(result.kickoffAt).slice(0, 10)}
              >
                {now - Date.parse(result.kickoffAt) > SAME_SEASON_MS && (
                  <span className="block text-[11px] leading-none">
                    {formatKickoffJstDate(result.kickoffAt).slice(0, 4)}年
                  </span>
                )}
                {formatMonthDay(result.kickoffAt)}
              </time>
              <span className="flex w-[33px] shrink-0 justify-center">
                <TeamIcon
                  kit={resolveTeamKit(result.opponent.slug)}
                  team={result.opponent}
                />
              </span>
              <span className="min-w-0 flex-1 font-bold">
                {result.opponent.name}
              </span>
              <span className="shrink-0 font-bold text-[var(--color-accent)]">
                {result.hasRecap && "レビュー "}
                <span aria-hidden>→</span>
              </span>
            </span>
            <ScoreDuel
              kits={resolveMatchKits(team.slug, result.opponent.slug)}
              largestMargin={largestMargin}
              location="team_page"
              scoreA={result.teamScore}
              scoreB={result.opponentScore}
              teamA={team.name}
              teamB={result.opponent.name}
            />
          </Link>
        </li>
      ))}
      visible={5}
    />
  );
}
