import { CalendarPoster } from "@/components/calendar/calendar-match";
import { TrackedLink } from "@/components/tracked-link";
import { formatKickoffPoster } from "@/lib/format/kickoff";
import {
  formatJstWeekTitle,
  getCurrentJstWeekStartDate,
  resolveJstWeekStartDate,
} from "@/lib/format/week";

import type { UpcomingMatch } from "@/lib/db/queries/matches";

export function EmptyWeekMessage({
  broadcasts,
  isCurrentWeek,
  nextMatch,
  now,
}: {
  broadcasts: string | null;
  isCurrentWeek: boolean;
  nextMatch: UpcomingMatch | null;
  now: number;
}) {
  const nextWeekStart = nextMatch
    ? getCurrentJstWeekStartDate(new Date(nextMatch.kickoffAt))
    : null;
  // The calendar falls back to the current week when a week is out of range.
  const isWeekReachable =
    nextWeekStart !== null &&
    resolveJstWeekStartDate(nextWeekStart) === nextWeekStart;

  return (
    <div className="mt-5">
      <p className="border border-[var(--color-rule)] bg-card p-4 font-bold">
        <span className="inline-block">
          {`${isCurrentWeek ? "今週は" : "この週は"}試合がありません。`}
        </span>
        <span className="inline-block">
          {nextMatch
            ? `次は${formatKickoffPoster(nextMatch.kickoffAt).date}です。`
            : "大会ページから過去シーズンの試合を確認できます。"}
        </span>
      </p>
      {nextMatch && (
        <CalendarPoster
          broadcasts={broadcasts}
          className="mt-3 max-w-[524px]"
          label="次の試合"
          match={nextMatch}
          now={now}
          showDate
        />
      )}
      {isWeekReachable && (
        <TrackedLink
          analytics={{
            cta_id: "calendar_empty_week_next_week",
            cta_location: "calendar_empty_week",
            destination: "calendar",
            label: "次の試合がある週",
          }}
          className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-4 py-2 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
          href={`/calendar?week=${nextWeekStart}`}
        >
          {formatJstWeekTitle(nextWeekStart)}を見る →
        </TrackedLink>
      )}
    </div>
  );
}
