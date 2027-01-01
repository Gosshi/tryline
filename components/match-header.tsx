import Link from "next/link";

import { KitBadge } from "@/components/kit-badge";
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
} from "@/lib/format/kickoff";
import { getMatchOutcome } from "@/lib/format/match-outcome";
import { formatRoundLabel } from "@/lib/format/round-label";
import { getTeamFlag } from "@/lib/format/team-identity";
import { getTeamBadgeText, resolveMatchKits } from "@/lib/format/team-kit";
import {
  formatVenueDisplay,
  resolveVenueTimezone,
} from "@/lib/format/venue-timezone";
import { cn } from "@/lib/utils";

import { SpoilerScore } from "./spoiler-score";
import { StatusBadge } from "./status-badge";
import { TeamBadge } from "./team-badge";

import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";
import type { MatchDetail } from "@/lib/db/queries/matches";
import type { ScoringFigureData } from "@/lib/format/scoring-figure";
import type { ResolvedTeamKit } from "@/lib/format/team-kit";

type MatchHeaderProps = {
  awayDisplayName?: string;
  headToHeadHref?: string | null;
  homeDisplayName?: string;
  language?: "ja" | "en";
  match: MatchDetail;
  scoring?: ScoringFigureData | null;
};

function buildYouTubeSearchUrl(
  homeTeamName: string,
  awayTeamName: string,
  kickoffAt: string,
): string {
  const year = new Date(kickoffAt).getFullYear();
  const query = `${homeTeamName} vs ${awayTeamName} ${year} highlights`;

  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function MatchHeader({
  awayDisplayName,
  headToHeadHref,
  homeDisplayName,
  language = "ja",
  match,
  scoring,
}: MatchHeaderProps) {
  const localTimezone = resolveVenueTimezone(match.venue);
  const outcome = getMatchOutcome(match);
  const kits = resolveMatchKits(match.homeTeam.slug, match.awayTeam.slug);
  const homeColor = kits.home.ground;
  const awayColor = kits.away.ground;
  const homeName = homeDisplayName ?? match.homeTeam.name;
  const awayName = awayDisplayName ?? match.awayTeam.name;
  const matchupConnector = language === "en" ? "vs" : "対";
  const showScore =
    (match.status === "finished" || match.status === "in_progress") &&
    match.homeScore !== null &&
    match.awayScore !== null;
  const verifiedDate = formatBroadcastVerifiedDate(match.broadcasts);
  const actionFocusRing = scoring
    ? "focus-visible:ring-[var(--color-accent)]"
    : "focus-visible:ring-white";

  const competitionLabel =
    formatCompetitionTitle(match.competition, match.competition.season) +
    (match.round !== null
      ? ` · ${formatRoundLabel(match.round, match.competition.family)}`
      : "");
  const teamBackground = (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 grid grid-cols-2"
    >
      <span data-tl-team="home" style={{ backgroundColor: homeColor }} />
      <span data-tl-team="away" style={{ backgroundColor: awayColor }} />
    </div>
  );
  const scoreBand = (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:mt-8 sm:gap-5">
      <TeamBlock
        kit={kits.home}
        dimmed={outcome === "away_win"}
        isWinner={outcome === "home_win"}
        name={homeName}
        slug={match.homeTeam.slug}
        shortCode={match.homeTeam.shortCode}
      />

      <div className="tl-score-box flex h-[104px] min-w-[5.5rem] items-center justify-center rounded-sm bg-[var(--color-ink-strong)] px-2 text-center sm:h-[116px] sm:min-w-[10rem] sm:px-4">
        {showScore ? (
          <SpoilerScore
            className="min-h-11 max-w-[9rem] text-white sm:max-w-[12rem]"
            location="match_header"
          >
            <p className="flex items-center justify-center gap-1.5 font-number text-[clamp(2.25rem,10vw,4rem)] font-bold tabular-nums leading-none sm:gap-3">
              <ScoreNumber
                isWinner={outcome === "home_win"}
                score={match.homeScore ?? 0}
              />
              <span className="text-xl font-medium text-white/55 sm:text-2xl">
                –
              </span>
              <ScoreNumber
                isWinner={outcome === "away_win"}
                score={match.awayScore ?? 0}
              />
            </p>
          </SpoilerScore>
        ) : (
          <p className="font-number text-xl font-bold text-white/80">VS</p>
        )}
      </div>

      <TeamBlock
        kit={kits.away}
        dimmed={outcome === "home_win"}
        isWinner={outcome === "away_win"}
        name={awayName}
        slug={match.awayTeam.slug}
        shortCode={match.awayTeam.shortCode}
      />
    </div>
  );
  const spoilerToggle = match.status === "finished" && (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <SpoilerGuardToggle location="match_header" />
      <p
        className={cn(
          "text-xs",
          scoring ? "text-[var(--color-ink-muted)]" : "text-white/80",
        )}
      >
        録画を見る前なら、スコアを隠せます
      </p>
    </div>
  );
  const kickoff = (
    <time
      className={
        scoring
          ? undefined
          : "rounded-none bg-[var(--color-ink-strong)] px-3 py-1.5 backdrop-blur-sm"
      }
      dateTime={
        match.kickoffTimeTbd
          ? formatKickoffJstDate(match.kickoffAt).slice(0, 10)
          : match.kickoffAt
      }
    >
      {formatKickoffJst(match.kickoffAt, match.kickoffTimeTbd)}
    </time>
  );
  const venue = match.venue && (
    <span
      className={
        scoring
          ? undefined
          : "rounded-none bg-[var(--color-ink-strong)] px-3 py-1.5 backdrop-blur-sm"
      }
    >
      {formatVenueDisplay(match.venue)}
    </span>
  );

  return (
    <section
      data-tl-motion={scoring ? undefined : "score"}
      data-tl-score={scoring ? undefined : true}
      className={
        scoring
          ? "min-w-0 text-[var(--color-ink)]"
          : "tl-score-hero relative isolate overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-ink-strong)] px-4 py-5 text-white shadow-[var(--shadow)] sm:px-7 sm:py-7"
      }
      style={
        {
          "--team-away": awayColor,
          "--team-home": homeColor,
        } as React.CSSProperties
      }
    >
      {!scoring && teamBackground}
      <h1 className="sr-only font-heading">
        {homeName} {matchupConnector} {awayName}
      </h1>

      {!scoring && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="rounded-none bg-[var(--color-ink-strong)] px-3 py-1.5 text-[11px] font-bold backdrop-blur-sm sm:text-xs">
            {competitionLabel}
          </p>
          {match.status === "in_progress" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent)] px-3 py-1 text-[11px] font-black text-white shadow-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              LIVE
            </span>
          ) : (
            <StatusBadge status={match.status} />
          )}
        </div>
      )}

      {scoring && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-t-[3px] border-b-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-xs font-semibold [border-top-style:double]">
          <span>{competitionLabel}</span>
          {kickoff}
          {venue}
        </div>
      )}
      {!scoring && spoilerToggle}
      {scoring ? (
        <>
          <ScoringFigure
            data={scoring}
            home={{
              name: homeName,
              slug: match.homeTeam.slug,
              shortCode: match.homeTeam.shortCode,
              kit: kits.home,
            }}
            away={{
              name: awayName,
              slug: match.awayTeam.slug,
              shortCode: match.awayTeam.shortCode,
              kit: kits.away,
            }}
            language={language}
          />
          <div
            data-spoiler-fallback
            className="tl-score-hero relative isolate overflow-hidden px-3 pb-4 text-white"
          >
            {teamBackground}
            <MotionCountGate disabled>{scoreBand}</MotionCountGate>
          </div>
          <div data-scoring-team-links className="mt-3 grid grid-cols-2 gap-3">
            <Link
              className="inline-flex min-h-11 items-center justify-center text-center text-sm font-bold underline underline-offset-4"
              href={`/teams/${match.homeTeam.slug}`}
            >
              {homeName}
            </Link>
            <Link
              className="inline-flex min-h-11 items-center justify-center text-center text-sm font-bold underline underline-offset-4"
              href={`/teams/${match.awayTeam.slug}`}
            >
              {awayName}
            </Link>
          </div>
          {spoilerToggle}
        </>
      ) : (
        scoreBand
      )}

      <div
        className={cn(
          "flex flex-wrap gap-2 text-[11px] font-bold sm:text-xs",
          scoring
            ? "mt-2 text-[var(--color-ink-muted)]"
            : "mt-6 text-white/95 sm:mt-7",
        )}
      >
        {!scoring && kickoff}
        {!match.kickoffTimeTbd &&
          localTimezone !== null &&
          localTimezone !== "Asia/Tokyo" && (
            <time
              className={
                scoring
                  ? undefined
                  : "rounded-none bg-[var(--color-ink-strong)] px-3 py-1.5 backdrop-blur-sm"
              }
              dateTime={
                match.kickoffTimeTbd
                  ? formatKickoffJstDate(match.kickoffAt).slice(0, 10)
                  : match.kickoffAt
              }
            >
              現地{" "}
              {formatKickoffLocal(
                match.kickoffAt,
                localTimezone,
                match.kickoffTimeTbd,
              )}
            </time>
          )}
        {!scoring && venue}
      </div>

      {match.broadcasts.length > 0 && (
        <div
          className={cn(
            "mt-5 rounded-sm border p-4",
            scoring
              ? "border-[var(--color-rule)]"
              : "border-white/20 bg-[var(--color-ink-strong)] backdrop-blur-sm",
          )}
          id="broadcasts"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2
              className={cn(
                "font-heading text-base font-extrabold",
                !scoring && "text-white",
              )}
            >
              視聴方法
            </h2>
            {verifiedDate && (
              <p
                className={cn(
                  "text-[11px] font-bold",
                  scoring ? "text-[var(--color-ink-muted)]" : "text-white/80",
                )}
              >
                確認日: {verifiedDate}
              </p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {match.broadcasts.map((broadcast) => (
              <a
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[var(--color-ink)] transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 active:scale-[0.98]",
                  actionFocusRing,
                )}
                href={broadcast.url}
                key={`${broadcast.kind}:${broadcast.serviceName}`}
                rel="noopener noreferrer"
                target="_blank"
              >
                <span className="bg-[var(--color-accent)]/10 rounded-full px-2 py-0.5 text-[10px] text-[var(--color-accent)]">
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
            match.broadcasts.every(
              (broadcast) => broadcast.scope === "competition",
            ) && (
              <p
                className={cn(
                  "mt-3 text-[11px]",
                  scoring ? "text-[var(--color-ink-muted)]" : "text-white/80",
                )}
              >
                大会の全試合を中継するサービスです。チャンネル・配信ページは各サービスの番組表でご確認ください。
              </p>
            )}
        </div>
      )}

      {(match.status === "finished" || headToHeadHref) && (
        <div
          className={cn(
            "mt-4 flex flex-wrap gap-2 border-t pt-4",
            scoring ? "border-[var(--color-rule)]" : "border-white/15",
          )}
        >
          {match.status === "finished" && (
            <a
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#b4232a] transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 active:scale-[0.98]",
                actionFocusRing,
              )}
              href={buildYouTubeSearchUrl(homeName, awayName, match.kickoffAt)}
              rel="noreferrer noopener"
              target="_blank"
            >
              <svg
                aria-hidden
                className="h-4 w-4"
                fill="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
              YouTube でハイライトを検索
            </a>
          )}
          {headToHeadHref && (
            <Link
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2",
                scoring
                  ? "border-[var(--color-rule)] bg-white hover:bg-[var(--color-panel)]"
                  : "border-white/30 bg-[var(--color-ink-strong)] text-white backdrop-blur-sm hover:bg-[#262930]",
                actionFocusRing,
              )}
              href={headToHeadHref}
            >
              両者の対戦成績
              <span aria-hidden className="ml-1">
                →
              </span>
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

function ScoreNumber({
  isWinner,
  score,
}: {
  isWinner: boolean;
  score: number;
}) {
  return (
    <span className="relative">
      <MotionNumber value={score} />
      {isWinner && (
        <span className="absolute -right-1 -top-3 rounded-md bg-white px-1.5 py-0.5 font-number text-[8px] font-bold leading-none text-[var(--color-accent)] sm:-right-2 sm:text-[9px]">
          WIN
        </span>
      )}
    </span>
  );
}

function TeamBlock({
  dimmed,
  isWinner,
  kit,
  name,
  slug,
  shortCode,
}: {
  dimmed: boolean;
  isWinner: boolean;
  kit: ResolvedTeamKit;
  name: string;
  slug: string;
  shortCode: string;
}) {
  const badgeText = getTeamBadgeText(slug, shortCode);

  return (
    <div className="min-w-0 text-center" style={{ color: kit.nameColor }}>
      <div
        data-spoiler-team-outcome
        className={cn(
          "mx-auto grid h-12 w-12 place-items-center rounded-sm border bg-white shadow-sm sm:h-14 sm:w-14",
          isWinner &&
            "ring-2 ring-current ring-offset-2 ring-offset-transparent",
        )}
        style={{ borderColor: kit.nameColor }}
      >
        {getTeamFlag(slug) === "🏉" ? (
          <svg
            aria-label={badgeText}
            role="img"
            height={36}
            width={36}
            viewBox="0 0 32 32"
          >
            <KitBadge kit={kit} text={badgeText} />
          </svg>
        ) : (
          <TeamBadge shortCode={shortCode} size={36} slug={slug} />
        )}
      </div>
      <span
        style={{ backgroundColor: kit.ground }}
        className="mt-0.5 block font-number text-xs font-bold tracking-[0.16em]"
      >
        {shortCode}
      </span>
      <Link
        style={{ backgroundColor: kit.ground }}
        className={cn(
          "mx-auto mt-2 flex min-h-11 max-w-full items-center justify-center whitespace-normal break-words text-sm leading-relaxed hover:underline sm:text-lg",
          dimmed ? "font-medium" : "font-bold",
        )}
        data-spoiler-team-outcome
        href={`/teams/${slug}`}
        title={name}
      >
        {name}
      </Link>
    </div>
  );
}
