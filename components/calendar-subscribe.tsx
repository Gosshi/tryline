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
  | "competition_hub"
  | "h2h"
  | "hub_hero"
  | "match_detail"
  | "round_hub"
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
  const options = [JAPAN_SUBSCRIPTION, ALL_MATCHES_SUBSCRIPTION, ...teams];
  const [selected, setSelected] =
    useState<CalendarSubscription>(JAPAN_SUBSCRIPTION);

  return (
    <section
      className="scroll-mt-20 border-t-[3px] border-[var(--color-ink)] pt-3.5 [border-top-style:double]"
      id="subscribe"
    >
      <h2 className="font-heading text-[23px] font-extrabold">
        試合を自分のカレンダーに入れる
      </h2>
      <div className="mt-2.5 space-y-3 border border-[var(--color-ink)] bg-card p-4 sm:px-6">
        <select
          aria-label="カレンダーに入れる試合"
          className={`bg-paper min-h-11 max-w-full rounded-full border border-[var(--color-ink)] px-4 text-base font-bold text-[var(--color-ink)] ${FOCUS_CLASS}`}
          onChange={(event) => {
            const option = options.find(
              ({ feed }) => feed === event.target.value,
            );
            if (option) setSelected(option);
          }}
          value={selected.feed}
        >
          {options.map((option) => (
            <option key={option.feed} value={option.feed}>
              {option.subject}の試合
            </option>
          ))}
        </select>
        <SubscribeActions
          key={selected.feed}
          location="calendar"
          subscription={selected}
        />
      </div>
    </section>
  );
}
