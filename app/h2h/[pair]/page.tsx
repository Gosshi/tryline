import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import {
  HeadToHeadResults,
  HeadToHeadTally,
  type HeadToHeadResult,
} from "@/components/h2h-results";
import { KickoffCountdown } from "@/components/kickoff-countdown";
import { PitchFigure } from "@/components/pitch-figure";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { SpoilerScore } from "@/components/spoiler-score";
import { MotionNumber, TouchlineMotion } from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
import { UserStateProvider } from "@/components/user-state-provider";
import { JAPAN_SUBSCRIPTION, JAPAN_TEAM_SLUG } from "@/lib/calendar/subscribe";
import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getContentStatusForMatches } from "@/lib/db/queries/match-content";
import {
  getHeadToHeadPageData,
  listHeadToHeadPairs,
  normalizeHeadToHeadSlug,
  parseHeadToHeadSlug,
  summarizeHeadToHeadRecord,
} from "@/lib/db/queries/matches";
import {
  formatBroadcastVerifiedDate,
  getBroadcastKindLabel,
} from "@/lib/format/broadcast";
import {
  formatCompetitionName,
  formatCompetitionTitle,
  getCompetitionDisplayName,
} from "@/lib/format/competition";
import { inferCompetitionFamilyFromSlug } from "@/lib/format/japanese-names";
import {
  formatKickoffJst,
  formatKickoffJstDate,
  formatKickoffPoster,
} from "@/lib/format/kickoff";
import { formatVenueJa } from "@/lib/format/venue-ja";
import { SITE_URL } from "@/lib/site";

import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";
import type {
  HeadToHeadMatch,
  HeadToHeadPageData,
  HeadToHeadTeam,
} from "@/lib/db/queries/matches";
import type { Metadata } from "next";
import type { CSSProperties } from "react";

type HeadToHeadPageProps = {
  params: Promise<{
    pair: string;
  }>;
};

export const revalidate = 3600;

const H2H_NEXT_MATCH_DESCRIPTION_WINDOW_DAYS = 14;

const getNextMatchBroadcasts = cache(
  async (matchId: string): Promise<MatchBroadcast[]> => {
    try {
      const byMatch = await getMatchBroadcastsForMatches([matchId]);
      return [...(byMatch.get(matchId) ?? [])].sort(
        (a, b) => a.displayOrder - b.displayOrder,
      );
    } catch {
      console.error(`[h2h] Failed to load broadcasts for match ${matchId}`);
      return [];
    }
  },
);

function formatNextMatchDescription(
  match: HeadToHeadMatch,
  broadcasts: MatchBroadcast[],
): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ja-JP", {
      timeZone: "Asia/Tokyo",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(match.kickoffAt))
      .map((part) => [part.type, part.value]),
  );
  const kickoff = match.kickoffTimeTbd
    ? ""
    : `${parts.hour}:${parts.minute} JST キックオフ`;
  const services = broadcasts
    .slice(0, 3)
    .map((broadcast) => broadcast.serviceName)
    .join("・");
  const viewing = services
    ? `、${services}${broadcasts.length > 3 ? "など" : ""}で放送・配信`
    : "";
  return `次戦は${parts.month}月${parts.day}日(${parts.weekday})${kickoff}${viewing}。`;
}

export async function generateStaticParams() {
  const pairs = await listHeadToHeadPairs();

  return pairs.map((pair) => ({
    pair: pair.slug,
  }));
}

async function resolveHeadToHeadPage(pair: string) {
  const parsed = parseHeadToHeadSlug(pair);

  if (!parsed) {
    return null;
  }

  const canonicalSlug = normalizeHeadToHeadSlug(
    parsed.teamSlugA,
    parsed.teamSlugB,
  );

  if (pair !== canonicalSlug) {
    permanentRedirect(`/h2h/${canonicalSlug}`);
  }

  return getHeadToHeadPageData(parsed.teamSlugA, parsed.teamSlugB);
}

export async function generateMetadata({
  params,
}: HeadToHeadPageProps): Promise<Metadata> {
  const { pair } = await params;
  const data = await resolveHeadToHeadPage(pair);

  if (!data) {
    return {
      title: "H2H Not Found",
    };
  }

  const matchupTitle = `${data.teamA.name} 対 ${data.teamB.name}`;
  const title = `ラグビー ${matchupTitle} 対戦成績`;
  const summary =
    data.history.length > 0
      ? summarizeHeadToHeadRecord(data.history, data.matches, data.teamA)
      : null;
  const existingDescription = summary
    ? `ラグビー${data.teamA.name}と${data.teamB.name}の通算対戦成績（${summary.total}試合 ${summary.wins}勝${summary.losses}敗${summary.draws ? `${summary.draws}分` : ""}）。過去の全対戦のスコアと、直近の日本語レビューへのリンク。`
    : `ラグビー${data.teamA.name}と${data.teamB.name}の対戦成績（Tryline 収録分）。直近の対戦結果とスコア、日本語レビューへのリンク。`;
  const now = Date.now();
  const nextMatch = selectNextHeadToHeadMatch(data.matches, now);
  const nextMatchDescription =
    !nextMatch ||
    Date.parse(nextMatch.kickoffAt) - now >
      H2H_NEXT_MATCH_DESCRIPTION_WINDOW_DAYS * 86_400_000
      ? ""
      : formatNextMatchDescription(
          nextMatch,
          await getNextMatchBroadcasts(nextMatch.id),
        );
  const description = nextMatchDescription + existingDescription;
  const canonical = `${SITE_URL}/h2h/${data.canonicalSlug}`;

  return {
    alternates: { canonical },
    description,
    openGraph: {
      description,
      locale: "ja_JP",
      title: `${title} | Tryline`,
      type: "website",
      url: canonical,
    },
    title: {
      absolute: `${title} | Tryline`,
    },
  };
}

export default async function HeadToHeadPage({ params }: HeadToHeadPageProps) {
  const { pair } = await params;
  const data = await resolveHeadToHeadPage(pair);

  if (!data) {
    notFound();
  }

  const contentStatusMap = await getContentStatusForMatches(
    data.matches.map((match) => match.id),
  );
  const now = Date.now();
  const { teamA, teamB } = data;
  const latestFinishedMatch = selectLatestFinishedMatch(data.matches);
  const nextMatch = selectNextHeadToHeadMatch(data.matches, now);
  const nextHasPreview = nextMatch
    ? (contentStatusMap[nextMatch.id]?.hasPreview ?? false)
    : false;
  const nextMatchBroadcasts = nextMatch
    ? await getNextMatchBroadcasts(nextMatch.id)
    : [];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(data);
  const recordSummary =
    data.history.length > 0
      ? summarizeHeadToHeadRecord(data.history, data.matches, teamA)
      : null;
  const results = buildResults(data, contentStatusMap);
  const latestResult = results[0];
  const otherMatches = data.matches.filter(
    (match) => !hasResult(match) && match.id !== nextMatch?.id,
  );
  const calendarSubscription = [teamA.slug, teamB.slug].includes(
    JAPAN_TEAM_SLUG,
  )
    ? JAPAN_SUBSCRIPTION
    : nextMatch &&
        !isRetiredCompetitionFamily(
          inferCompetitionFamilyFromSlug(nextMatch.competition.slug),
        )
      ? {
          feed: nextMatch.competition.slug,
          subject: formatCompetitionTitle(
            nextMatch.competition,
            nextMatch.competition.season,
          ),
        }
      : null;

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd),
        }}
        type="application/ld+json"
      />
      <UserStateProvider>
        <TouchlineMotion className="bg-paper min-h-screen" page="h2h">
          <div className="mx-auto w-full max-w-[1088px] px-3 pb-16 pt-5 text-[var(--color-ink)] sm:px-6 sm:pt-7">
            <nav aria-label="パンくずリスト" className="mb-3">
              <ol className="flex flex-wrap items-center gap-1 text-xs text-[var(--color-ink-muted)]">
                <li>
                  <Link
                    className={`transition-colors hover:text-[var(--color-ink)] ${FOCUS_CLASS}`}
                    href="/"
                  >
                    Tryline
                  </Link>
                </li>
                <li aria-hidden>/</li>
                <li>
                  {teamA.name} 対 {teamB.name}
                </li>
              </ol>
            </nav>

            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-t-[3px] border-b-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-xs font-semibold [border-top-style:double]">
              <span>対戦成績</span>
              {recordSummary ? (
                <span>
                  通算 {recordSummary.total}試合
                  {recordSummary.firstPlayedOn &&
                    ` · ${recordSummary.firstPlayedOn.slice(0, 4)}年から`}
                </span>
              ) : (
                results.length > 0 && (
                  <span>Tryline収録 {results.length}試合</span>
                )
              )}
            </div>

            <h1
              className="tl-h2h-title mb-3.5 font-heading font-extrabold"
              style={
                {
                  "--title-units": Math.max(
                    measureTitle(`${teamA.name} 対`),
                    measureTitle(teamB.name),
                  ),
                } as CSSProperties
              }
            >
              <span>{teamA.name} 対</span> <span>{teamB.name}</span>{" "}
              <span className="sr-only">対戦成績</span>
            </h1>

            <div className="overflow-hidden bg-[var(--color-ink-strong)] text-white">
              <PitchFigure
                away={teamB}
                desktop="panorama"
                home={teamA}
                showBall={Boolean(nextMatch)}
              />
              {nextMatch ? (
                <NextMatchBand match={nextMatch} now={now} />
              ) : (
                latestResult && <LatestResultBand result={latestResult} />
              )}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-3">
              {[teamA, teamB].map((team) => (
                <Link
                  className="inline-flex min-h-11 min-w-0 items-center justify-center break-words text-center text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)]"
                  href={`/teams/${team.slug}`}
                  key={team.slug}
                >
                  {team.name}
                </Link>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap items-start gap-2">
              {calendarSubscription ? (
                <CalendarSubscribe
                  button
                  buttonLabel={
                    calendarSubscription === JAPAN_SUBSCRIPTION
                      ? "日本代表の試合をカレンダーに追加"
                      : undefined
                  }
                  location="h2h"
                  subscription={calendarSubscription}
                />
              ) : (
                <TrackedLink
                  analytics={{
                    cta_id: "h2h_calendar",
                    cta_location: "h2h",
                    destination: "calendar",
                    label: "今週の試合カレンダーを見る",
                  }}
                  className={ACTION_CLASS}
                  href="/calendar"
                >
                  今週の試合カレンダーを見る
                </TrackedLink>
              )}
              {nextMatch && (
                <TrackedLink
                  analytics={{
                    cta_id: nextHasPreview
                      ? "h2h_next_match_preview"
                      : "h2h_next_match",
                    cta_location: "h2h_page",
                    destination: "match",
                    match_id: nextMatch.id,
                  }}
                  className={ACTION_CLASS}
                  href={`/matches/${nextMatch.id}`}
                >
                  {nextHasPreview
                    ? "次の試合のプレビューを読む →"
                    : "次の試合のページへ →"}
                </TrackedLink>
              )}
              {latestFinishedMatch &&
                contentStatusMap[latestFinishedMatch.id]?.hasRecap && (
                  <TrackedLink
                    analytics={{
                      cta_id: "h2h_latest_review",
                      cta_location: "h2h_page",
                      destination: "match",
                      match_id: latestFinishedMatch.id,
                    }}
                    className={ACTION_CLASS}
                    href={`/matches/${latestFinishedMatch.id}`}
                  >
                    直近の対戦のレビューを読む →
                  </TrackedLink>
                )}
            </div>

            <NextMatchBroadcasts broadcasts={nextMatchBroadcasts} />

            <section className="mt-9 border-t-[3px] border-[var(--color-ink)] pt-3.5 [border-top-style:double]">
              <h2 className="font-heading text-2xl font-extrabold">
                これまでの結果
              </h2>
              {results.length > 0 ? (
                <>
                  {recordSummary && (
                    <HeadToHeadTally
                      draws={recordSummary.draws}
                      losses={recordSummary.losses}
                      teamA={teamA}
                      teamB={teamB}
                      total={recordSummary.total}
                      wins={recordSummary.wins}
                    />
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <SpoilerGuardToggle location="h2h" />
                    <p className="text-xs leading-6 text-[var(--color-ink-muted)]">
                      帯は勝ったチームの側へ、点差の分だけ伸びます。
                      {!recordSummary &&
                        "Trylineに収録した試合だけで、全対戦の通算ではありません。"}
                    </p>
                  </div>
                  <HeadToHeadResults
                    results={results}
                    teamA={teamA}
                    teamB={teamB}
                  />
                </>
              ) : (
                <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                  Trylineに収録した結果は、まだありません。
                </p>
              )}
              {data.history.length > 0 && data.historyFetchedAt && (
                <p className="mt-3 text-xs leading-5 text-[var(--color-ink-muted)]">
                  出典: Wikipedia『List of Japan national rugby union test
                  matches』（{formatRetrievedDate(data.historyFetchedAt)}
                  取得）
                </p>
              )}
            </section>

            {otherMatches.length > 0 && (
              <section className="mt-9 border-t-[3px] border-[var(--color-ink)] pt-3.5 [border-top-style:double]">
                <h2 className="font-heading text-2xl font-extrabold">
                  そのほかの試合
                </h2>
                <ul className="mt-2 border-t border-[var(--color-rule)]">
                  {otherMatches.map((match) => (
                    <li key={match.id}>
                      <Link
                        className={`flex min-h-11 items-center justify-between gap-3 border-b border-[var(--color-rule)] py-3 text-sm hover:bg-[var(--color-panel)] ${FOCUS_CLASS}`}
                        href={`/matches/${match.id}`}
                      >
                        <span>
                          <span className="block text-xs text-[var(--color-ink-muted)]">
                            {formatCompetitionTitle(
                              match.competition,
                              match.competition.season,
                            )}
                          </span>
                          {formatKickoffJst(
                            match.kickoffAt,
                            match.kickoffTimeTbd,
                          )}
                        </span>
                        <span className="shrink-0 font-bold">
                          {getStatusLabel(match, now)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </TouchlineMotion>
      </UserStateProvider>
    </>
  );
}

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";
const ACTION_CLASS = `inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-4 py-2 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] ${FOCUS_CLASS}`;

/** 見出しの 1 行の幅を全角の文字数で見積もる。 */
function measureTitle(text: string): number {
  return [...text].reduce(
    (sum, character) => sum + (/[\x20-\x7e]/.test(character) ? 0.62 : 1),
    0,
  );
}

function hasResult(match: HeadToHeadMatch): boolean {
  return (
    match.status === "finished" &&
    match.homeScore !== null &&
    match.awayScore !== null
  );
}

function buildResults(
  data: HeadToHeadPageData,
  contentStatusMap: Record<string, { hasRecap: boolean } | undefined>,
): HeadToHeadResult[] {
  const recorded = data.matches.filter(hasResult).map((match) => {
    const teamAIsHome = match.homeTeam.slug === data.teamA.slug;

    return {
      date: formatKickoffJstDate(match.kickoffAt).slice(0, 10),
      hasRecap: contentStatusMap[match.id]?.hasRecap ?? false,
      label: formatCompetitionName(
        getCompetitionDisplayName(match.competition),
      ),
      matchId: match.id,
      scoreA: (teamAIsHome ? match.homeScore : match.awayScore) ?? 0,
      scoreB: (teamAIsHome ? match.awayScore : match.homeScore) ?? 0,
      sortKey: Date.parse(match.kickoffAt),
    };
  });
  const history = data.history.map((row) => {
    const teamAFirst = row.teamSlug === data.teamA.slug;

    return {
      date: row.playedOn,
      hasRecap: false,
      label: [formatVenueJa(row.venue), row.competitionLabel]
        .filter(Boolean)
        .join(" · "),
      matchId: null,
      scoreA: teamAFirst ? row.teamScore : row.opponentScore,
      scoreB: teamAFirst ? row.opponentScore : row.teamScore,
      sortKey: Date.parse(row.playedOn),
    };
  });

  return [...recorded, ...history]
    .sort((left, right) => right.sortKey - left.sortKey)
    .map(({ sortKey: _sortKey, ...result }) => result);
}

function getStatusLabel(match: HeadToHeadMatch, now: number): string {
  switch (match.status) {
    case "cancelled":
      return "中止";
    case "postponed":
      return "延期";
    case "in_progress":
      return "LIVE";
    case "finished":
      return "結果未収録";
    default:
      return Date.parse(match.kickoffAt) >= now ? "試合前" : "結果待ち";
  }
}

function getCountdownLabel(kickoffAt: string, now: number): string {
  const day = (value: number) =>
    Math.floor((value + 9 * 3_600_000) / 86_400_000);
  const days = day(Date.parse(kickoffAt)) - day(now);

  return days <= 0 ? "今日" : days === 1 ? "明日" : `あと${days}日`;
}

function NextMatchBand({
  match,
  now,
}: {
  match: HeadToHeadMatch;
  now: number;
}) {
  const { date, time } = formatKickoffPoster(match.kickoffAt);

  return (
    <div className="px-4 py-3 font-bold sm:px-7 sm:py-4">
      <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-[#d5b88b]">
        <p>
          次の対戦{" "}
          <span className="ml-1">
            {formatCompetitionTitle(
              match.competition,
              match.competition.season,
            )}
          </span>
        </p>
        <KickoffCountdown
          initialLabel={getCountdownLabel(match.kickoffAt, now)}
          kickoffAt={match.kickoffAt}
          kickoffTimeTbd={match.kickoffTimeTbd}
        />
      </div>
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
          <span className="text-lg sm:text-2xl">時刻未定</span>
        ) : (
          <span className="whitespace-nowrap">
            <span className="font-number text-[34px] leading-none sm:text-[52px]">
              {time}
            </span>
            <span className="ml-2 text-[13px] text-[#d5b88b]">日本時間</span>
          </span>
        )}
      </time>
    </div>
  );
}

function LatestResultBand({ result }: { result: HeadToHeadResult }) {
  return (
    <div className="px-4 py-3 text-center font-bold sm:py-4">
      <p className="mb-1 text-[13px] text-[#d5b88b]">
        直近の対戦{" "}
        <time className="ml-1" dateTime={result.date}>
          {result.date.replaceAll("-", "/")}
        </time>
      </p>
      <SpoilerScore className="min-h-11 text-white" location="head_to_head">
        <p className="flex items-center justify-center gap-3 font-number text-[52px] tabular-nums leading-none sm:text-[72px]">
          <MotionNumber value={result.scoreA} />
          <span aria-hidden>-</span>
          <MotionNumber value={result.scoreB} />
        </p>
      </SpoilerScore>
    </div>
  );
}

function NextMatchBroadcasts({ broadcasts }: { broadcasts: MatchBroadcast[] }) {
  if (broadcasts.length === 0) return null;
  const verifiedDate = formatBroadcastVerifiedDate(broadcasts);

  return (
    <section
      aria-label="次の対戦の視聴方法"
      className="mt-3 border border-[var(--color-rule)] bg-card px-4 py-3 text-sm"
    >
      <p className="font-bold">
        視聴方法
        {verifiedDate && (
          <span className="ml-3 text-xs font-normal text-[var(--color-ink-muted)]">
            確認日: {verifiedDate}
          </span>
        )}
      </p>
      <ul aria-label="放送・配信" className="flex flex-wrap gap-x-5">
        {broadcasts.map((broadcast) => (
          <li
            className="flex items-center gap-2"
            key={`${broadcast.kind}:${broadcast.serviceName}`}
          >
            <span className="text-xs text-[var(--color-ink-muted)]">
              {getBroadcastKindLabel(broadcast.kind)}
            </span>
            {broadcast.url ? (
              <a
                className={`inline-flex min-h-11 items-center gap-1 font-bold text-[var(--color-accent)] hover:underline ${FOCUS_CLASS}`}
                href={broadcast.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {broadcast.serviceName} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center font-bold">
                {broadcast.serviceName}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function buildBreadcrumbJsonLd(data: HeadToHeadPageData) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        item: SITE_URL,
        name: "Tryline",
        position: 1,
      },
      {
        "@type": "ListItem",
        item: `${SITE_URL}/h2h/${data.canonicalSlug}`,
        name: "対戦成績",
        position: 2,
      },
      {
        "@type": "ListItem",
        item: `${SITE_URL}/h2h/${data.canonicalSlug}`,
        name: `${data.teamA.name} 対 ${data.teamB.name}`,
        position: 3,
      },
    ],
  };
}

function selectLatestFinishedMatch(matches: HeadToHeadMatch[]) {
  return matches.reduce<HeadToHeadMatch | undefined>((latest, match) => {
    if (match.status !== "finished") {
      return latest;
    }

    const matchKickoffAt = Date.parse(match.kickoffAt);

    if (!Number.isFinite(matchKickoffAt)) {
      return latest;
    }

    if (!latest || matchKickoffAt > Date.parse(latest.kickoffAt)) {
      return match;
    }

    return latest;
  }, undefined);
}

function selectNextHeadToHeadMatch(matches: HeadToHeadMatch[], now: number) {
  return matches.reduce<HeadToHeadMatch | undefined>((next, match) => {
    if (match.status !== "scheduled") {
      return next;
    }

    const matchKickoffAt = Date.parse(match.kickoffAt);

    if (!Number.isFinite(matchKickoffAt) || matchKickoffAt < now) {
      return next;
    }

    if (!next || matchKickoffAt < Date.parse(next.kickoffAt)) {
      return match;
    }

    return next;
  }, undefined);
}

function formatRetrievedDate(value: string) {
  const date = new Date(value);
  return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}
