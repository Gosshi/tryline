import Link from "next/link";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { KickoffCountdown } from "@/components/kickoff-countdown";
import { PitchFigure } from "@/components/pitch-figure";
import { ScoringFigure } from "@/components/scoring-figure";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { MotionCountGate, MotionNumber } from "@/components/touchline-motion";
import {
  formatBroadcastVerifiedDate,
  getBroadcastKindLabel,
} from "@/lib/format/broadcast";
import { formatCompetitionTitle } from "@/lib/format/competition";
import {
  formatKickoffJst,
  formatKickoffJstDate,
  formatKickoffLocal,
  formatKickoffPoster,
} from "@/lib/format/kickoff";
import { formatRoundLabel } from "@/lib/format/round-label";
import { resolveMatchKits } from "@/lib/format/team-kit";
import { formatVenueJa } from "@/lib/format/venue-ja";
import {
  formatVenueDisplay,
  resolveVenueTimezone,
} from "@/lib/format/venue-timezone";

import { SpoilerScore } from "./spoiler-score";

import type { CalendarSubscription } from "@/lib/calendar/subscribe";
import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";
import type { MatchDetail } from "@/lib/db/queries/matches";
import type { ScoringFigureData } from "@/lib/format/scoring-figure";

type Language = "ja" | "en";

type MatchHeaderProps = {
  awayDisplayName?: string;
  calendarSubscription?: CalendarSubscription | null;
  /** 「あと7日」など。表示時刻で変わるため、サーバーで作って渡す。 */
  countdownLabel?: string | null;
  headToHeadHref?: string | null;
  homeDisplayName?: string;
  language?: Language;
  match: MatchDetail;
  scoring?: ScoringFigureData | null;
  /** 下の出場選手の欄からチームページへ行けるときは出さない。 */
  showTeamLinks?: boolean;
};

const BAND_LABELS = {
  en: {
    cancelled: "Cancelled",
    finished: "Full time",
    in_progress: "LIVE",
    postponed: "Postponed",
    tbd: "Time TBC",
    zone: "JST",
  },
  ja: {
    cancelled: "中止",
    finished: "試合終了",
    in_progress: "LIVE",
    postponed: "延期",
    tbd: "時刻未定",
    zone: "日本時間",
  },
};

const SECONDARY_ACTION_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-3 py-2 text-[13px] sm:px-4 sm:text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function buildYouTubeSearchUrl(
  homeTeamName: string,
  awayTeamName: string,
  kickoffAt: string,
): string {
  const year = new Date(kickoffAt).getFullYear();
  const query = `${homeTeamName} vs ${awayTeamName} ${year} highlights`;

  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function formatPlayedAt(match: MatchDetail): string {
  const { date, time } = formatKickoffPoster(match.kickoffAt);

  return `${date} ${match.kickoffTimeTbd ? "時刻未定" : time}`;
}

function PosterBand({
  countdownLabel,
  language,
  match,
}: {
  countdownLabel?: string | null;
  language: Language;
  match: MatchDetail;
}) {
  const labels = BAND_LABELS[language];

  if (match.status === "scheduled") {
    const { date, time } = formatKickoffPoster(match.kickoffAt, language);

    return (
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-3 font-bold sm:px-7 sm:py-4">
        <time
          className="tl-pitch-when flex flex-wrap items-baseline gap-x-2 sm:gap-x-3"
          dateTime={
            match.kickoffTimeTbd
              ? formatKickoffJstDate(match.kickoffAt).slice(0, 10)
              : match.kickoffAt
          }
        >
          <span className="text-lg sm:text-2xl">{date}</span>
          {match.kickoffTimeTbd ? (
            <span className="text-lg sm:text-2xl">{labels.tbd}</span>
          ) : (
            <span className="whitespace-nowrap">
              <span className="font-number text-[34px] leading-none sm:text-[52px]">
                {time}
              </span>
              <span className="ml-2 text-[13px] text-[#d5b88b]">
                {labels.zone}
              </span>
            </span>
          )}
        </time>
        {countdownLabel && (
          <span className="text-[13px] text-[#d5b88b]">
            <KickoffCountdown
              initialLabel={countdownLabel}
              kickoffAt={match.kickoffAt}
              kickoffTimeTbd={match.kickoffTimeTbd}
            />
          </span>
        )}
      </div>
    );
  }

  const showScore =
    (match.status === "finished" || match.status === "in_progress") &&
    match.homeScore !== null &&
    match.awayScore !== null;

  return (
    <div className="flex min-h-20 flex-wrap items-center justify-center gap-x-4 px-4 py-3 text-center font-bold sm:min-h-24">
      {match.status === "in_progress" && (
        <span className="rounded-full bg-[var(--color-accent)] px-3 py-1 text-xs">
          {labels.in_progress}
        </span>
      )}
      {showScore ? (
        <SpoilerScore
          className="min-h-11 text-white"
          location="match_header"
        >
          <p className="flex items-center justify-center gap-3 font-number text-[52px] leading-none tabular-nums sm:text-[72px]">
            <MotionNumber value={match.homeScore ?? 0} />
            <span aria-hidden>-</span>
            <MotionNumber value={match.awayScore ?? 0} />
          </p>
        </SpoilerScore>
      ) : (
        match.status !== "in_progress" && (
          <p className="text-3xl">{labels[match.status]}</p>
        )
      )}
    </div>
  );
}

export function MatchHeader({
  awayDisplayName,
  calendarSubscription,
  countdownLabel,
  headToHeadHref,
  homeDisplayName,
  language = "ja",
  match,
  scoring,
  showTeamLinks = true,
}: MatchHeaderProps) {
  const localTimezone = resolveVenueTimezone(match.venue);
  const homeName = homeDisplayName ?? match.homeTeam.name;
  const awayName = awayDisplayName ?? match.awayTeam.name;
  const matchupConnector = language === "en" ? "vs" : "対";
  const verifiedDate = formatBroadcastVerifiedDate(match.broadcasts);
  const home = { ...match.homeTeam, name: homeName };
  const away = { ...match.awayTeam, name: awayName };
  const showCalendar =
    match.status === "scheduled" && Boolean(calendarSubscription);

  const poster = (
    <div className="overflow-hidden bg-[var(--color-ink-strong)] text-white">
      <PitchFigure
        away={away}
        desktop="panorama"
        home={home}
        language={language}
        showBall={
          match.status === "scheduled" || match.status === "in_progress"
        }
      />
      <PosterBand
        countdownLabel={countdownLabel}
        language={language}
        match={match}
      />
    </div>
  );

  return (
    <section className="min-w-0 text-[var(--color-ink)]">
      <h1 className="sr-only font-heading">
        {homeName} {matchupConnector} {awayName}
      </h1>

      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-t-[3px] border-b-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-xs font-semibold [border-top-style:double]">
        <Link
          className="underline underline-offset-4 hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          href={`/c/${match.competition.family}/${match.competition.season}`}
        >
          {formatCompetitionTitle(
            match.competition,
            match.competition.season,
            language,
          )}
        </Link>
        {match.round !== null && (
          <span>{formatRoundLabel(match.round, match.competition.family)}</span>
        )}
        {match.status !== "scheduled" && (
          <time
            dateTime={
              match.kickoffTimeTbd
                ? formatKickoffJstDate(match.kickoffAt).slice(0, 10)
                : match.kickoffAt
            }
          >
            {language === "en"
              ? formatKickoffJst(match.kickoffAt, match.kickoffTimeTbd)
              : formatPlayedAt(match)}
          </time>
        )}
        {!match.kickoffTimeTbd &&
          localTimezone !== null &&
          localTimezone !== "Asia/Tokyo" && (
            <time dateTime={match.kickoffAt}>
              {language === "en" ? "Local" : "現地"}{" "}
              {formatKickoffLocal(
                match.kickoffAt,
                localTimezone,
                match.kickoffTimeTbd,
              )}
            </time>
          )}
        {match.venue && (
          <span>
            {language === "en"
              ? formatVenueDisplay(match.venue)
              : formatVenueJa(match.venue)}
          </span>
        )}
      </div>

      {scoring ? (
        <>
          <ScoringFigureWithKits
            away={away}
            data={scoring}
            home={home}
            language={language}
          />
          <div data-spoiler-fallback>
            <MotionCountGate disabled>{poster}</MotionCountGate>
          </div>
        </>
      ) : (
        poster
      )}

      {showTeamLinks && (
      <div className="mt-2 grid grid-cols-2 gap-3">
        {[home, away].map((team) => (
          <Link
            className="inline-flex min-h-11 min-w-0 items-center justify-center break-words text-center text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)]"
            href={`/teams/${team.slug}`}
            key={team.slug}
          >
            {team.name}
          </Link>
        ))}
      </div>
      )}

      {(showCalendar || match.status === "finished" || headToHeadHref) && (
        <div className="mt-3 flex flex-wrap items-start gap-1.5 sm:gap-2">
          {match.status === "finished" && (
            <SpoilerGuardToggle
              className="border-[var(--color-ink)] text-[13px] sm:px-4 sm:text-sm"
              location="match_header"
            />
          )}
          {showCalendar && calendarSubscription && (
            <CalendarSubscribe
              button
              location="match_detail"
              subscription={calendarSubscription}
            />
          )}
          {match.status === "finished" && (
            <a
              className={SECONDARY_ACTION_CLASS}
              href={buildYouTubeSearchUrl(homeName, awayName, match.kickoffAt)}
              rel="noreferrer noopener"
              target="_blank"
            >
              {language === "en" ? "Find highlights" : "ハイライトを探す"}
            </a>
          )}
          {headToHeadHref && (
            <Link className={SECONDARY_ACTION_CLASS} href={headToHeadHref}>
              対戦成績
            </Link>
          )}
        </div>
      )}

      {match.status !== "finished" && (
        <Broadcasts
          broadcasts={match.broadcasts}
          language={language}
          verifiedDate={verifiedDate}
        />
      )}
    </section>
  );
}

function ScoringFigureWithKits({
  away,
  data,
  home,
  language,
}: {
  away: MatchDetail["awayTeam"];
  data: ScoringFigureData;
  home: MatchDetail["homeTeam"];
  language: Language;
}) {
  const kits = resolveMatchKits(home.slug, away.slug);

  return (
    <ScoringFigure
      away={{ ...away, kit: kits.away }}
      data={data}
      home={{ ...home, kit: kits.home }}
      language={language}
    />
  );
}

function Broadcasts({
  broadcasts,
  language,
  verifiedDate,
}: {
  broadcasts: MatchBroadcast[];
  language: Language;
  verifiedDate: string | null;
}) {
  if (broadcasts.length === 0) return null;

  return (
    <div
      className="mt-4 border border-[var(--color-ink)] bg-card p-4"
      id="broadcasts"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-heading text-lg font-extrabold">視聴方法</h2>
        {verifiedDate && (
          <p className="text-[11px] font-bold text-[var(--color-ink-muted)]">
            確認日: {verifiedDate}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {broadcasts.map((broadcast) => (
          <a
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--color-rule)] bg-white px-4 py-2 text-[13px] font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            href={broadcast.url}
            key={`${broadcast.kind}:${broadcast.serviceName}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            <span className="text-[11px] text-[var(--color-accent)]">
              {getBroadcastKindLabel(broadcast.kind)}
            </span>
            <span>{broadcast.serviceName}</span>
            <span aria-hidden className="text-[var(--color-accent)]">
              ↗
            </span>
          </a>
        ))}
      </div>
      {language !== "en" &&
        broadcasts.every((broadcast) => broadcast.scope === "competition") && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            大会の全試合を中継するサービスです。チャンネル・配信ページは各サービスの番組表でご確認ください。
          </p>
        )}
    </div>
  );
}
