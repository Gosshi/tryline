import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { HomepageSpoilerScore } from "@/components/home-user-state";
import { TrackedLink } from "@/components/tracked-link";
import { UserStateProvider } from "@/components/user-state-provider";
import { JAPAN_SUBSCRIPTION, JAPAN_TEAM_SLUG } from "@/lib/calendar/subscribe";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getContentStatusForMatches } from "@/lib/db/queries/match-content";
import {
  getHeadToHeadPageData,
  listHeadToHeadPairs,
  normalizeHeadToHeadSlug,
  parseHeadToHeadSlug,
  summarizeHeadToHeadRecord,
} from "@/lib/db/queries/matches";
import { formatBroadcastVerifiedDate } from "@/lib/format/broadcast";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { formatKickoffJst } from "@/lib/format/kickoff";
import { getTeamColor } from "@/lib/format/team-identity";
import { SITE_URL } from "@/lib/site";

import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";
import type {
  HeadToHeadHistoryRow,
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
  const latestFinishedMatch = selectLatestFinishedMatch(data.matches);
  const nextHeadToHeadMatch = selectNextHeadToHeadMatch(data.matches, now);
  const nextMatchBroadcasts = nextHeadToHeadMatch
    ? await getNextMatchBroadcasts(nextHeadToHeadMatch.id)
    : [];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(data);
  const recordSummary =
    data.history.length > 0
      ? summarizeHeadToHeadRecord(data.history, data.matches, data.teamA)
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
        <main className="tl-scope tl-h2h bg-paper min-h-screen">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 md:px-8">
            <nav aria-label="パンくずリスト">
              <ol className="flex flex-wrap items-center gap-1 text-sm text-[var(--color-ink-muted)]">
                <li>
                  <Link
                    className="transition-colors hover:text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                    href="/"
                  >
                    Tryline
                  </Link>
                </li>
                <li aria-hidden className="select-none">
                  /
                </li>
                <li className="text-[var(--color-ink-muted)]">対戦成績</li>
                <li aria-hidden className="select-none">
                  /
                </li>
                <li className="text-[var(--color-ink)]">
                  {data.teamA.name} 対 {data.teamB.name}
                </li>
              </ol>
            </nav>

            <section
              className="tl-h2h-cover"
              style={
                {
                  "--team-home": getTeamColor(data.teamA.slug),
                  "--team-away": getTeamColor(data.teamB.slug),
                } as CSSProperties
              }
            >
              <span className="tl-h2h-art" aria-hidden="true" />
              <div className="tl-h2h-heading">
                <TeamSummary align="right" team={data.teamA} />
                <div className="text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    Head to Head
                  </p>
                  <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                    {data.teamA.name} 対 {data.teamB.name}{" "}
                    <span className="inline-block">対戦成績</span>
                  </h1>
                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    {recordSummary ? (
                      "日本代表のテストマッチ一覧を照合し、Tryline の試合記録とあわせて表示しています。"
                    ) : (
                      <>
                        Tryline収録分の対戦を表示しています。全対戦の通算成績ではありません。
                      </>
                    )}
                  </p>
                </div>
                <TeamSummary align="left" team={data.teamB} />
              </div>

              <div className="tl-h2h-metrics">
                {recordSummary ? (
                  <>
                    <Metric label="通算" value={`${recordSummary.total}試合`} />
                    <Metric
                      label={data.teamA.name}
                      value={`${recordSummary.wins}勝 ${recordSummary.losses}敗${recordSummary.draws ? ` ${recordSummary.draws}分` : ""}`}
                    />
                    <Metric
                      label="初対戦"
                      value={
                        recordSummary.firstPlayedOn
                          ? `${Number(recordSummary.firstPlayedOn.slice(0, 4))}年`
                          : "—"
                      }
                    />
                  </>
                ) : (
                  <>
                    <Metric
                      label="収録対戦"
                      value={`${data.matches.length}試合`}
                    />
                    <Metric label="表示範囲" value="Tryline 収録分" />
                  </>
                )}
              </div>
            </section>

            {(recordSummary
              ? recordSummary.total < 5
              : data.matches.length < 2) && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                このカードは収録対戦データが少ないため、傾向の断定は避けています。
              </p>
            )}

            {(latestFinishedMatch || nextHeadToHeadMatch) && (
              <section className="grid gap-3 sm:grid-cols-2">
                {latestFinishedMatch && (
                  <LatestReviewCta
                    contentStatus={contentStatusMap[latestFinishedMatch.id]}
                    match={latestFinishedMatch}
                    teamA={data.teamA}
                    teamB={data.teamB}
                  />
                )}
                {nextHeadToHeadMatch && (
                  <NextMatchCta
                    broadcasts={nextMatchBroadcasts}
                    hasPreview={
                      contentStatusMap[nextHeadToHeadMatch.id]?.hasPreview ??
                      false
                    }
                    match={nextHeadToHeadMatch}
                    teamA={data.teamA}
                    teamB={data.teamB}
                  />
                )}
              </section>
            )}

            {[data.teamA.slug, data.teamB.slug].includes(JAPAN_TEAM_SLUG) ? (
              <CalendarSubscribe
                compact
                location="h2h"
                subscription={JAPAN_SUBSCRIPTION}
              />
            ) : (
              <TrackedLink
                analytics={{
                  cta_id: "h2h_calendar",
                  cta_location: "h2h",
                  destination: "calendar",
                  label: "今週の試合カレンダーを見る",
                }}
                className="inline-flex min-h-11 items-center self-start text-sm font-bold text-[var(--color-accent)] underline underline-offset-4 transition-colors hover:text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                href="/calendar"
              >
                今週の試合カレンダーを見る
              </TrackedLink>
            )}

            <section className="tl-section space-y-3">
              <h2 className="font-heading text-xl font-extrabold text-slate-950">
                収録対戦リスト
              </h2>
              <div className="tl-ledger divide-y divide-slate-200">
                {data.matches.map((match) => (
                  <HeadToHeadMatchRow
                    key={match.id}
                    match={match}
                    teamA={data.teamA}
                    teamB={data.teamB}
                  />
                ))}
              </div>
            </section>

            {recordSummary && (
              <section className="tl-section space-y-3">
                <h2 className="font-heading text-xl font-extrabold text-slate-950">
                  過去の対戦（{data.history.length}試合）
                </h2>
                <div className="tl-ledger divide-y divide-slate-200">
                  {data.history.slice(0, 10).map((row) => (
                    <HistoryMatchRow
                      key={row.playedOn}
                      row={row}
                      teamA={data.teamA}
                      teamB={data.teamB}
                    />
                  ))}
                  {data.history.length > 10 && (
                    <details className="group">
                      <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-[var(--color-accent)]">
                        残り {data.history.length - 10} 試合を表示
                      </summary>
                      {data.history.slice(10).map((row) => (
                        <HistoryMatchRow
                          key={row.playedOn}
                          row={row}
                          teamA={data.teamA}
                          teamB={data.teamB}
                        />
                      ))}
                    </details>
                  )}
                </div>
                {data.historyFetchedAt && (
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    出典: Wikipedia『List of Japan national rugby union test
                    matches』（{formatRetrievedDate(data.historyFetchedAt)}
                    取得）
                  </p>
                )}
              </section>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <TeamPageLink team={data.teamA} />
              <TeamPageLink team={data.teamB} />
            </div>
          </div>
        </main>
      </UserStateProvider>
    </>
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

function LatestReviewCta({
  contentStatus,
  match,
  teamA,
  teamB,
}: {
  contentStatus: { hasRecap: boolean } | undefined;
  match: HeadToHeadMatch;
  teamA: HeadToHeadTeam;
  teamB: HeadToHeadTeam;
}) {
  const teamAScore =
    match.homeTeam.slug === teamA.slug ? match.homeScore : match.awayScore;
  const teamBScore =
    match.homeTeam.slug === teamB.slug ? match.homeScore : match.awayScore;

  return (
    <aside className="tl-h2h-callout">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        直近の対戦
      </p>
      <p className="mt-2 text-sm font-bold text-slate-950">
        {teamA.name}{" "}
        <HomepageSpoilerScore location="head_to_head" className="inline-flex min-h-11 items-center text-sm">
          <span className="tl-h2h-score tabular-nums">
            {teamAScore ?? "—"} - {teamBScore ?? "—"}
          </span>
        </HomepageSpoilerScore>{" "}
        {teamB.name}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {formatKickoffJst(match.kickoffAt, match.kickoffTimeTbd)}
      </p>
      {contentStatus?.hasRecap && (
        <TrackedLink
          analytics={{
            cta_id: "h2h_latest_review",
            cta_location: "h2h_page",
            destination: "match",
            match_id: match.id,
          }}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          href={`/matches/${match.id}`}
        >
          直近の対戦のレビューを読む →
        </TrackedLink>
      )}
    </aside>
  );
}

function NextMatchCta({
  broadcasts,
  hasPreview,
  match,
  teamA,
  teamB,
}: {
  broadcasts: MatchBroadcast[];
  hasPreview: boolean;
  match: HeadToHeadMatch;
  teamA: HeadToHeadTeam;
  teamB: HeadToHeadTeam;
}) {
  const verifiedDate = formatBroadcastVerifiedDate(broadcasts);
  return (
    <aside className="tl-h2h-callout">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        次回対戦
      </p>
      <p className="mt-2 text-sm font-bold text-slate-950">
        {teamA.name} 対 {teamB.name}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {formatKickoffJst(match.kickoffAt, match.kickoffTimeTbd)}
      </p>
      {broadcasts.length > 0 && (
        <div className="mt-3">
          <ul aria-label="放送・配信" className="space-y-1 text-sm">
            {broadcasts.map((broadcast) => (
              <li
                key={`${broadcast.kind}:${broadcast.serviceName}`}
                className="flex items-center gap-2"
              >
                <span className="text-xs text-[var(--color-ink-muted)]">
                  {broadcast.kind === "tv" ? "放送" : "配信"}
                </span>
                {broadcast.url ? (
                  <a
                    className="inline-flex min-h-11 items-center gap-1 font-bold text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                    href={broadcast.url}
                    target="_blank"
                    rel="noopener noreferrer"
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
          {verifiedDate && (
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              確認日: {verifiedDate}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-x-4">
        <TrackedLink
          analytics={{
            cta_id: "h2h_next_match",
            cta_location: "h2h_page",
            destination: "match",
            match_id: match.id,
          }}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          href={`/matches/${match.id}`}
        >
          次回対戦の詳細を見る →
        </TrackedLink>
        {hasPreview && (
          <TrackedLink
            analytics={{
              cta_id: "h2h_next_match_preview",
              cta_location: "h2h_page",
              destination: "match",
              match_id: match.id,
            }}
            className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            href={`/matches/${match.id}`}
          >
            プレビューを読む →
          </TrackedLink>
        )}
      </div>
    </aside>
  );
}

function formatRetrievedDate(value: string) {
  const date = new Date(value);
  return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

function HistoryMatchRow({
  row,
  teamA,
  teamB,
}: {
  row: HeadToHeadHistoryRow;
  teamA: HeadToHeadTeam;
  teamB: HeadToHeadTeam;
}) {
  const japanFirst = row.teamSlug === "japan";
  const japan = teamA.slug === "japan" ? teamA : teamB;
  const opponent = teamA.slug === "japan" ? teamB : teamA;
  const score = japanFirst
    ? `${row.teamScore} - ${row.opponentScore}`
    : `${row.opponentScore} - ${row.teamScore}`;
  return (
    <div className="tl-history-row grid grid-cols-[7.25rem_minmax(0,1fr)] gap-3 px-4 py-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
      <time
        className="whitespace-nowrap text-[var(--color-ink-muted)]"
        dateTime={row.playedOn}
      >
        {formatHistoryDate(row.playedOn)}
      </time>
      <div className="min-w-0">
        <span className="inline-flex flex-wrap items-center gap-1 font-bold text-[var(--color-ink)]">
          <span className="whitespace-nowrap">{japan.name}</span>{" "}
          <HomepageSpoilerScore location="head_to_head" className="inline-flex min-h-11 items-center text-xs">
            <span className="tabular-nums">{score}</span>
          </HomepageSpoilerScore>{" "}
          <span className="whitespace-nowrap">{opponent.name}</span>
        </span>
        {row.venue && (
          <span className="ml-2 text-[var(--color-ink-muted)]">
            {row.venue}
          </span>
        )}
        {row.competitionLabel && (
          <span className="ml-2 text-[var(--color-ink-muted)]">
            {row.competitionLabel}
          </span>
        )}
      </div>
    </div>
  );
}

function formatHistoryDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));
}

function TeamSummary({
  align,
  team,
}: {
  align: "left" | "right";
  team: HeadToHeadTeam;
}) {
  return (
    <Link
      className={`tl-h2h-team group flex items-center gap-3 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
        align === "right" ? "justify-end lg:text-right" : "justify-start"
      }`}
      href={`/teams/${team.slug}`}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-950 text-sm font-black text-white">
        {team.shortCode}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-slate-950 group-hover:underline">
          {team.name}
        </span>
        <span className="block text-xs text-slate-500">チームページへ</span>
      </span>
    </Link>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="tl-h2h-metric">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-bold text-slate-950">{value}</p>
    </div>
  );
}

function HeadToHeadMatchRow({
  match,
  teamA,
  teamB,
}: {
  match: HeadToHeadMatch;
  teamA: HeadToHeadTeam;
  teamB: HeadToHeadTeam;
}) {
  const teamAScore =
    match.homeTeam.slug === teamA.slug ? match.homeScore : match.awayScore;
  const teamBScore =
    match.homeTeam.slug === teamB.slug ? match.homeScore : match.awayScore;
  const scoreText =
    match.status === "finished"
      ? `${teamAScore ?? "—"} - ${teamBScore ?? "—"}`
      : "試合前";

  return (
    <Link
      className="tl-hover tl-h2h-row grid gap-3 px-4 py-4 transition-colors hover:bg-[#f8fafc] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"
      href={`/matches/${match.id}`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-slate-500">
          {formatCompetitionTitle(match.competition, match.competition.season)}
          {" · "}
          {formatKickoffJst(match.kickoffAt, match.kickoffTimeTbd)}
        </span>
        <span className="mt-1 block text-sm font-bold text-slate-950">
          {teamA.name} 対 {teamB.name}
        </span>
      </span>
      <span className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="text-xs font-semibold text-slate-500">
          {teamA.shortCode}
        </span>
        <span className="tl-h2h-row-score">
          {match.status === "finished" ? (
            <HomepageSpoilerScore location="head_to_head" className="inline-flex min-h-11 items-center text-xs">
              <span className="tabular-nums">{scoreText}</span>
            </HomepageSpoilerScore>
          ) : (
            scoreText
          )}
        </span>
        <span className="text-xs font-semibold text-slate-500">
          {teamB.shortCode}
        </span>
      </span>
    </Link>
  );
}

function TeamPageLink({ team }: { team: HeadToHeadTeam }) {
  return (
    <Link
      className="tl-team-link min-h-11 border-b border-slate-200 px-5 py-4 text-sm font-bold text-slate-950 transition-colors hover:border-slate-300 hover:bg-[#f8fafc] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      href={`/teams/${team.slug}`}
    >
      {team.name}のページへ
      <span aria-hidden className="ml-1">
        →
      </span>
    </Link>
  );
}
