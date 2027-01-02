"use client";

import { useState } from "react";

import { trackCtaClick } from "@/lib/analytics";
import {
  ALL_MATCHES_SUBSCRIPTION,
  getCalendarSubscribeLinks,
  JAPAN_SUBSCRIPTION,
  type CalendarSubscription,
} from "@/lib/calendar/subscribe";

type CalendarSubscribeLocation =
  | "calendar"
  | "h2h"
  | "hub_hero"
  | "match_detail"
  | "team_page";

type CalendarSubscribeProps = {
  button?: boolean;
  buttonLabel?: string;
  compact?: boolean;
  location: CalendarSubscribeLocation;
  subscription: CalendarSubscription;
};

type CopyState = "copied" | "failed" | "idle";

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2";
const PRIMARY_CLASS = `inline-flex min-h-11 items-center rounded-full bg-[var(--color-accent)] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--color-ink)] ${FOCUS_CLASS}`;
const SECONDARY_CLASS = `inline-flex min-h-11 items-center rounded-full border border-[var(--color-rule)] bg-card px-4 py-2 text-sm font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] ${FOCUS_CLASS}`;

function getHeading(subject: string): string {
  return `${subject}の試合を、自分のカレンダーに自動で入れる`;
}

function SubscribeActions({
  location,
  subscription,
}: Omit<CalendarSubscribeProps, "button" | "buttonLabel" | "compact">) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const links = getCalendarSubscribeLinks(subscription.feed);

  function track(method: "apple" | "copy" | "google") {
    try {
      trackCtaClick({
        cta_id: `calendar_subscribe_${method}`,
        cta_location: location,
        destination: "calendar_subscription",
        label: subscription.feed,
      });
    } catch {
      // 計測の失敗で、登録やコピーを止めない。
    }
  }

  async function copyUrl() {
    track("copy");
    try {
      await navigator.clipboard.writeText(links.url);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-6 text-[var(--color-ink-muted)]">
        日程の変更も自動で反映されます。登録は無料で、会員登録はいりません。
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          className={PRIMARY_CLASS}
          href={links.google}
          onClick={() => track("google")}
          rel="noopener noreferrer"
          target="_blank"
        >
          Google カレンダー
        </a>
        <a
          className={SECONDARY_CLASS}
          href={links.apple}
          onClick={() => track("apple")}
        >
          iPhone・Mac
        </a>
        <button className={SECONDARY_CLASS} onClick={copyUrl} type="button">
          URL をコピー
        </button>
      </div>
      <p className="text-sm text-[var(--color-ink)] empty:hidden" role="status">
        {copyState === "copied" ? "コピーしました" : null}
        {copyState === "failed"
          ? "コピーできませんでした。下の URL を選んでコピーしてください。"
          : null}
      </p>
      {copyState === "failed" && (
        <input
          aria-label="カレンダーの URL"
          className={`min-h-11 w-full rounded-sm border border-[var(--color-rule)] bg-card px-3 text-base text-[var(--color-ink)] ${FOCUS_CLASS}`}
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          value={links.url}
        />
      )}
      <p className="text-xs leading-5 text-[var(--color-ink-muted)]">
        Google
        カレンダーはパソコンから登録してください。登録するとスマホにも出ます。
      </p>
    </div>
  );
}

export function CalendarSubscribe({
  button = false,
  buttonLabel = "カレンダーに追加",
  compact = false,
  location,
  subscription,
}: CalendarSubscribeProps) {
  const heading = getHeading(subscription.subject);

  if (button) {
    return (
      <details className="open:w-full">
        <summary
          className={`${PRIMARY_CLASS} cursor-pointer list-none marker:content-none [&::-webkit-details-marker]:hidden`}
        >
          {buttonLabel}
        </summary>
        <div className="mt-3 border border-[var(--color-rule)] bg-card p-4">
          <p className="mb-2 text-sm font-bold">{heading}</p>
          <SubscribeActions location={location} subscription={subscription} />
        </div>
      </details>
    );
  }

  if (compact) {
    return (
      <details className="group w-full border border-[var(--color-rule)] bg-card">
        <summary
          className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-[var(--color-ink)] marker:content-none [&::-webkit-details-marker]:hidden ${FOCUS_CLASS}`}
        >
          {heading}
          <span
            aria-hidden
            className="text-lg text-[var(--color-accent)] transition-transform group-open:rotate-45"
          >
            +
          </span>
        </summary>
        <div className="border-t border-[var(--color-rule)] px-4 py-4">
          <SubscribeActions location={location} subscription={subscription} />
        </div>
      </details>
    );
  }

  return (
    <section className="space-y-3 border border-[var(--color-rule)] bg-card px-4 py-5 sm:px-6">
      <h2 className="text-balance text-lg font-extrabold text-[var(--color-ink)]">
        {heading}
      </h2>
      <SubscribeActions location={location} subscription={subscription} />
    </section>
  );
}

export function CalendarSubscribePicker({
  teams,
}: {
  teams: CalendarSubscription[];
}) {
  const [selected, setSelected] =
    useState<CalendarSubscription>(JAPAN_SUBSCRIPTION);
  const selectedTeam = teams.find((team) => team.feed === selected.feed);

  return (
    <section
      className="scroll-mt-24 space-y-4 border border-[var(--color-rule)] bg-card px-4 py-5 sm:px-6"
      id="subscribe"
    >
      <h2
        aria-live="polite"
        className="text-balance text-xl font-extrabold text-[var(--color-ink)]"
      >
        {getHeading(selected.subject)}
      </h2>
      <div
        aria-label="カレンダーに入れる試合"
        className="flex flex-wrap gap-2"
        role="group"
      >
        {[JAPAN_SUBSCRIPTION, ALL_MATCHES_SUBSCRIPTION].map((option) => (
          <button
            aria-pressed={selected.feed === option.feed}
            className={`min-h-11 border px-4 text-sm font-bold transition-colors ${FOCUS_CLASS} ${
              selected.feed === option.feed
                ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                : "border-[var(--color-rule)] bg-card text-[var(--color-ink)] hover:border-[var(--color-ink)]"
            }`}
            key={option.feed}
            onClick={() => setSelected(option)}
            type="button"
          >
            {option.subject}
          </button>
        ))}
        <select
          aria-label="リーグワンのチーム"
          className={`min-h-11 max-w-full border bg-card px-3 text-base font-bold text-[var(--color-ink)] sm:text-sm ${FOCUS_CLASS} ${
            selectedTeam
              ? "border-[var(--color-ink)]"
              : "border-[var(--color-rule)]"
          }`}
          onChange={(event) => {
            const team = teams.find(
              (option) => option.feed === event.target.value,
            );
            if (team) setSelected(team);
          }}
          value={selectedTeam?.feed ?? ""}
        >
          <option disabled value="">
            リーグワンのチーム
          </option>
          {teams.map((team) => (
            <option key={team.feed} value={team.feed}>
              {team.subject}
            </option>
          ))}
        </select>
      </div>
      <SubscribeActions
        key={selected.feed}
        location="calendar"
        subscription={selected}
      />
    </section>
  );
}
