import { TrackedLink } from "@/components/tracked-link";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { formatKickoffJstCompact } from "@/lib/format/kickoff";
import {
  formatJstWeekRangeLabel,
  getCurrentJstWeekStartDate,
  resolveJstWeekStartDate,
} from "@/lib/format/week";

import type { UpcomingMatch } from "@/lib/db/queries/matches";

type EmptyWeekMessageProps = {
  nextMatch: UpcomingMatch | null;
};

export function EmptyWeekMessage({ nextMatch }: EmptyWeekMessageProps) {
  if (!nextMatch) {
    return (
      <p>
        この週に表示できる試合はありません。大会ページから過去シーズンの試合を確認できます。
      </p>
    );
  }

  const nextWeekStart = getCurrentJstWeekStartDate(
    new Date(nextMatch.kickoffAt),
  );
  // The calendar falls back to the current week when a week is out of range.
  const isWeekReachable =
    resolveJstWeekStartDate(nextWeekStart) === nextWeekStart;

  return (
    <>
      <p>この週に表示できる試合はありません。</p>
      <h2 className="mt-5 text-base font-bold text-[var(--color-ink)]">
        次の試合
      </h2>
      <p className="mt-1">
        <span className="block font-number font-semibold text-[var(--color-ink)]">
          {formatKickoffJstCompact(
            nextMatch.kickoffAt,
            nextMatch.kickoffTimeTbd,
          )}
        </span>
        <span className="block">
          {formatCompetitionTitle(
            nextMatch.competition,
            nextMatch.competition.season,
          )}
        </span>
      </p>
      <TrackedLink
        analytics={{
          cta_id: "calendar_empty_week_next_match",
          cta_location: "calendar_empty_week",
          destination: "match_detail",
          label: "次の試合",
        }}
        className="inline-flex min-h-11 items-center text-base font-bold text-[var(--color-ink)] underline underline-offset-4 transition-colors hover:text-[var(--color-accent)]"
        href={`/matches/${nextMatch.id}`}
      >
        {nextMatch.homeTeam.name} 対 {nextMatch.awayTeam.name}
      </TrackedLink>
      {isWeekReachable && (
        <p className="mt-3">
          <TrackedLink
            analytics={{
              cta_id: "calendar_empty_week_next_week",
              cta_location: "calendar_empty_week",
              destination: "calendar",
              label: "次の試合がある週",
            }}
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--color-ink)] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--color-accent)]"
            href={`/calendar?week=${nextWeekStart}`}
          >
            {formatJstWeekRangeLabel(nextWeekStart)} の試合を見る
          </TrackedLink>
        </p>
      )}
    </>
  );
}
