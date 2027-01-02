"use client";

import { Fragment, useState, type CSSProperties, type ReactNode } from "react";

export type CalendarDay = {
  /** 日本時間の日付。例: 2027-01-09 */
  date: string;
  isToday: boolean;
  matches: {
    competition: string;
    id: string;
    marks: ReactNode;
    row: ReactNode;
  }[];
  weekday: string;
};

const MAX_MARKS = 8;
const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function formatMonthDay(date: string): string {
  return date.slice(5).split("-").map(Number).join("/");
}

function WeekStrip({ days }: { days: CalendarDay[] }) {
  let order = 0;

  return (
    <ol
      aria-label="1週間の試合"
      className="grid grid-cols-7 border border-[var(--color-ink)] bg-card"
    >
      {days.map((day) => {
        const count = day.matches.length;
        const heading = (
          <>
            <span>{day.weekday}</span>
            <span
              className={`font-number text-[22px] leading-tight sm:text-3xl ${
                day.isToday
                  ? "mt-0.5 min-w-[30px] rounded-full bg-[var(--color-accent)] text-center text-white sm:min-w-[46px]"
                  : ""
              }`}
            >
              {Number(day.date.slice(8))}
            </span>
          </>
        );
        const cellClass =
          "flex h-full min-h-[120px] flex-col items-center px-0.5 py-2 text-xs font-bold leading-tight sm:min-h-[180px] sm:py-3 sm:text-[13px]";

        return (
          <li
            aria-current={day.isToday ? "date" : undefined}
            className="min-w-0 border-l border-[var(--color-rule)] first:border-l-0"
            key={day.date}
          >
            {count === 0 ? (
              <div
                className={`${cellClass} bg-[#efebe1] text-[var(--color-ink-muted)]`}
              >
                {heading}
              </div>
            ) : (
              <a
                aria-label={`${formatMonthDay(day.date)} ${day.weekday}曜日 ${count}試合`}
                className={`${cellClass} transition-colors hover:bg-[#f3ecdc] ${FOCUS_CLASS}`}
                href={`#day-${day.date}`}
              >
                {heading}
                <span
                  aria-hidden
                  className="flex flex-col items-center gap-[3px] py-1.5 sm:gap-[5px]"
                >
                  {day.matches.slice(0, MAX_MARKS).map((match) => (
                    <span
                      className="tl-week-mark flex"
                      key={match.id}
                      style={
                        { "--tl-delay": `${order++ * 50}ms` } as CSSProperties
                      }
                    >
                      {match.marks}
                    </span>
                  ))}
                </span>
                <span className="mt-auto whitespace-nowrap text-[11px] sm:text-[13px]">
                  {count}試合
                </span>
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** 1 週間の表と日ごとの一覧。大会が重なる週だけ、大会で絞り込める。 */
export function WeekSchedule({
  children,
  days,
}: {
  /** 表と一覧の間に置く、週の移動と登録のボタン。 */
  children?: ReactNode;
  days: CalendarDay[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const competitions = [
    ...new Set(
      days.flatMap(({ matches }) => matches.map((match) => match.competition)),
    ),
  ];
  const competition =
    selected !== null && competitions.includes(selected) ? selected : null;
  const shownDays = days.map((day) => ({
    ...day,
    matches: day.matches.filter(
      (match) => competition === null || match.competition === competition,
    ),
  }));

  return (
    <>
      <WeekStrip days={shownDays} />
      {children}
      {competitions.length > 1 && (
        <div
          aria-label="大会で絞り込む"
          className="mt-3 flex flex-wrap gap-2"
          role="group"
        >
          {[null, ...competitions].map((option) => (
            <button
              aria-pressed={competition === option}
              className={`min-h-11 rounded-full border border-[var(--color-ink)] px-4 text-sm font-bold transition-colors ${FOCUS_CLASS} ${
                competition === option
                  ? "bg-[var(--color-ink-strong)] text-white"
                  : "hover:bg-card"
              }`}
              key={option ?? "all"}
              onClick={() => setSelected(option)}
              type="button"
            >
              {option ?? "すべて"}
            </button>
          ))}
        </div>
      )}
      {shownDays
        .filter(({ matches }) => matches.length > 0)
        .map((day) => (
          <section
            aria-labelledby={`day-${day.date}`}
            className="mt-8 border-t-[3px] border-[var(--color-ink)] [border-top-style:double]"
            key={day.date}
          >
            <h2
              className="flex scroll-mt-20 items-baseline gap-2 pb-1.5 pt-2.5 font-heading text-[23px] font-extrabold"
              id={`day-${day.date}`}
            >
              <span className="font-number text-[34px] font-bold leading-none">
                {formatMonthDay(day.date)}
              </span>
              {day.weekday}曜日
              <span className="ml-auto font-body text-[13px] font-bold text-[var(--color-ink-muted)]">
                {day.matches.length}試合
              </span>
            </h2>
            <div className="grid gap-x-10 md:grid-flow-dense md:grid-cols-2">
              {day.matches.map((match) => (
                <Fragment key={match.id}>{match.row}</Fragment>
              ))}
            </div>
          </section>
        ))}
    </>
  );
}
