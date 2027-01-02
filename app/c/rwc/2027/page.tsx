import Link from "next/link";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { CompetitionViewingGuide } from "@/components/competition-viewing-guide";
import { MatchBand } from "@/components/match-band";
import { PoolTeamGrid } from "@/components/pool-team-grid";
import { SeasonMatchGroups } from "@/components/season-match-groups";
import { StandingsTable } from "@/components/standings-table";
import { TouchlineMotion } from "@/components/touchline-motion";
import { JAPAN_SUBSCRIPTION } from "@/lib/calendar/subscribe";
import {
  getCompetitionBySlug,
  getCompetitionGuide,
} from "@/lib/db/queries/competitions";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getContentStatusMap } from "@/lib/db/queries/match-content";
import {
  listMatchesForCompetition,
  type MatchListItem,
} from "@/lib/db/queries/matches";
import { getPoolStandingsForCompetition } from "@/lib/db/queries/standings";
import { formatPoolName } from "@/lib/format/competition";
import {
  formatKickoffJstDate,
  formatKickoffJstTime,
  getCountdownLabel,
} from "@/lib/format/kickoff";
import {
  getRoundFilterValue,
  groupMatchesByRound,
} from "@/lib/format/match-groups";
import {
  formatCompetitionBroadcastSentence,
  getSeasonBroadcastGuide,
} from "@/lib/format/season-summary";
import { listSeasonTeams } from "@/lib/format/season-teams";

import type { Metadata } from "next";

export const revalidate = 3600;

const RWC2027_OFFICIAL_URL =
  "https://www.rugbyworldcup.com/en/news/976797/about-mens-rugby-world-cup-2027";
const RWC2027_TOURNAMENT_DATES = "2027年10月1日〜11月13日";
const RWC2027_TOURNAMENT_MATCH_COUNT = 52;
const SECTION_CLASS =
  "border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]";
const VENUE_CITIES_JA: Record<string, string> = {
  Adelaide: "アデレード",
  Brisbane: "ブリスベン",
  Melbourne: "メルボルン",
  Newcastle: "ニューカッスル",
  Perth: "パース",
  Sydney: "シドニー",
  Townsville: "タウンズビル",
};

/** 「Newcastle Stadium, Newcastle」から都市名を取り出す。 */
function getRwcVenueCity(venue: string | null): string | null {
  const city = venue?.split(",").at(-1)?.trim();

  return city ? (VENUE_CITIES_JA[city] ?? city) : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const title =
    "ラグビーワールドカップ2027 日程（日本時間）・日本代表の試合・出場国";
  let matchIds: string[] = [];
  let japanSentence = "";
  try {
    const matches = await listMatchesForCompetition("rwc-2027");
    const japanMatches = matches
      .filter(isJapanMatch)
      .sort(
        (left, right) =>
          Date.parse(left.kickoffAt) - Date.parse(right.kickoffAt),
      );
    if (japanMatches.length > 0) {
      const formatter = new Intl.DateTimeFormat("ja-JP", {
        timeZone: "Asia/Tokyo",
        month: "long",
        day: "numeric",
      });
      const opponents = japanMatches.map((match) => {
        const opponent =
          match.homeTeam.slug === "japan"
            ? match.awayTeam.name
            : match.homeTeam.name;
        return `${opponent}（${formatter.format(new Date(match.kickoffAt))}）`;
      });
      japanSentence = `日本代表は${opponents.join("・")}と対戦。`;
    }
    matchIds = matches.map((match) => match.id);
  } catch (error) {
    console.error("[rwc-2027-metadata] Failed to load matches", error);
  }

  let description = `${RWC2027_TOURNAMENT_DATES}にオーストラリアで開催。${japanSentence}全${RWC2027_TOURNAMENT_MATCH_COUNT}試合の日程を日本時間で掲載し、プール順位表・決勝トーナメント表も確認できます。`;
  if (matchIds.length > 0) {
    try {
      const broadcastsByMatch = await getMatchBroadcastsForMatches(matchIds);
      const broadcastSentence =
        formatCompetitionBroadcastSentence(broadcastsByMatch);
      if (broadcastSentence) description += broadcastSentence;
    } catch (error) {
      console.error("[rwc-2027-metadata] Failed to load broadcasts", error);
    }
  }
  return { title, description };
}

function isJapanMatch(match: MatchListItem): boolean {
  return match.homeTeam.slug === "japan" || match.awayTeam.slug === "japan";
}

function findNextJapanMatch(matches: MatchListItem[]): MatchListItem | null {
  const now = Date.now();

  return (
    matches
      .filter(
        (match) =>
          isJapanMatch(match) &&
          match.status === "scheduled" &&
          new Date(match.kickoffAt).getTime() >= now,
      )
      .sort((left, right) =>
        left.kickoffAt.localeCompare(right.kickoffAt),
      )[0] ?? null
  );
}

function formatMatchKickoffJst(
  kickoffAt: string,
  kickoffTimeTbd = false,
): string {
  return `${formatKickoffJstDate(kickoffAt)} ${formatKickoffJstTime(kickoffAt, kickoffTimeTbd)}`;
}

function PendingState({ matchCount }: { matchCount?: number }) {
  return (
    <div className="tl-rwc-pending mx-auto max-w-2xl px-6 py-16 text-center">
      <p className="text-xs font-semibold text-[var(--color-accent)]">
        準備中
      </p>
      <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-ink)]">
        ラグビーワールドカップ2027
      </h1>
      <p className="mt-6 text-base leading-relaxed text-[var(--color-ink-muted)]">
        2027年10〜11月、オーストラリア開催。
        <br />
        組分けと日程が決まりしだい掲載します。
      </p>
      {matchCount !== undefined && (
        <div className="mt-6 text-left">
          <PreTournamentBanner matchCount={matchCount} />
        </div>
      )}
      <div className="mt-8">
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-accent)] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent)]"
          href="/"
        >
          トップへ戻る
        </Link>
      </div>
    </div>
  );
}

function PreTournamentBanner({ matchCount }: { matchCount: number }) {
  return (
    <div className="tl-rwc-notice border border-[var(--color-rule)] px-5 py-4 text-sm leading-relaxed text-[var(--color-ink-muted)]">
      {RWC2027_TOURNAMENT_DATES}、オーストラリアで開催。24チーム・
      {RWC2027_TOURNAMENT_MATCH_COUNT}
      試合の大会です。Trylineでは現在{matchCount}
      試合の日程を掲載しています。開幕後、試合結果・日本語レビューを順次公開します。
    </div>
  );
}

export default async function RWC2027Page() {
  const competition = await getCompetitionBySlug("rwc-2027");

  if (!competition) {
    return (
      <main className="tl-scope tl-rwc-page bg-paper min-h-screen">
        <PendingState />
      </main>
    );
  }

  const [poolStandings, matches, guide] = await Promise.all([
    getPoolStandingsForCompetition("rwc-2027"),
    listMatchesForCompetition("rwc-2027"),
    getCompetitionGuide("rwc"),
  ]);

  if (matches.length === 0) {
    return (
      <main className="tl-scope tl-rwc-page bg-paper min-h-screen">
        <PendingState matchCount={0} />
      </main>
    );
  }

  const tournamentStarted = matches.some(
    (match) => match.status === "finished" || match.status === "in_progress",
  );
  const matchIds = matches.map((match) => match.id);
  const [contentStatusMap, broadcastsByMatch] = await Promise.all([
    getContentStatusMap(matchIds),
    getMatchBroadcastsForMatches(matchIds),
  ]);
  const seasonBroadcastGuide = getSeasonBroadcastGuide(broadcastsByMatch);
  const groupedMatches = groupMatchesByRound(matches);
  const venues = [
    ...new Set(
      matches
        .map((match) => match.venue)
        .filter((venue): venue is string => Boolean(venue)),
    ),
  ];
  const nextJapanMatch = findNextJapanMatch(matches);
  const japanMatches = matches
    .filter((match) => isJapanMatch(match) && match.status !== "cancelled")
    .sort((left, right) => left.kickoffAt.localeCompare(right.kickoffAt));
  const rwcFaqs = [
    {
      answer: `ラグビーワールドカップ2027は${RWC2027_TOURNAMENT_DATES}に開催されます。`,
      question: "ラグビーワールドカップ2027はいつ開催されますか？",
    },
    {
      answer: `オーストラリアの${venues.length}会場で開催されます。`,
      question: "ラグビーワールドカップ2027はどこで開催されますか？",
    },
    {
      answer: seasonBroadcastGuide.answer,
      question: "ラグビーワールドカップ2027はどこで見られますか？",
    },
    {
      answer: nextJapanMatch
        ? `日本代表の次の試合は${formatMatchKickoffJst(nextJapanMatch.kickoffAt, nextJapanMatch.kickoffTimeTbd)}（日本時間）、${nextJapanMatch.homeTeam.name} 対 ${nextJapanMatch.awayTeam.name}です。`
        : "日本代表の次の試合は、対戦カードと日程の確定後にこのページでお知らせします。",
      question: "日本代表の次の試合はいつですか（日本時間）？",
    },
  ];
  const rwcFaqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: rwcFaqs.map((faq) => ({
      "@type": "Question",
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
      name: faq.question,
    })),
  };

  return (
    <TouchlineMotion
      className="tl-rwc-page bg-paper min-h-screen"
      page="season"
    >
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(rwcFaqJsonLd),
        }}
        type="application/ld+json"
      />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-4 sm:px-6 sm:py-6 md:px-8">
        <header>
          <div className="flex flex-wrap gap-x-4 border-b border-t-[3px] border-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-[13px] font-bold [border-top-style:double]">
            <p>10月1日〜11月13日</p>
            <p>オーストラリア</p>
            <p>24チーム</p>
          </div>
          <h1 className="pb-2 pt-3.5 font-heading text-[32px] font-extrabold leading-tight [word-break:keep-all] sm:text-[46px]">
            ラグビー
            <wbr />
            ワールドカップ
            <wbr />
            2027
          </h1>
          {japanMatches.length > 0 && (
            <section aria-labelledby="japan-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-[var(--color-ink)] py-3">
                <h2
                  className="font-heading text-2xl font-extrabold"
                  id="japan-heading"
                >
                  日本の{japanMatches.length}試合
                </h2>
                {nextJapanMatch && (
                  <p className="text-[13px] font-bold text-[var(--color-brass)]">
                    {nextJapanMatch.id === japanMatches[0]?.id
                      ? "初戦"
                      : "次の試合"}{" "}
                    {getCountdownLabel(nextJapanMatch.kickoffAt, Date.now())}
                  </p>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {japanMatches.map((match) => (
                  <MatchBand
                    contentStatus={contentStatusMap.get(match.id)}
                    key={match.id}
                    large
                    location="rwc_japan"
                    match={match}
                    showDate
                    venueLabel={getRwcVenueCity(match.venue)}
                  />
                ))}
              </div>
              <p className="mt-2 text-[13px] leading-6 text-[var(--color-ink-muted)]">
                時刻は日本時間です。
              </p>
              {nextJapanMatch && (
                <div className="mt-3">
                  <CalendarSubscribe
                    button
                    buttonLabel="日本の試合をカレンダーに追加"
                    location="hub_hero"
                    subscription={JAPAN_SUBSCRIPTION}
                  />
                </div>
              )}
            </section>
          )}
        </header>

        {tournamentStarted
          ? poolStandings.length > 0 && (
              <section className="tl-rwc-standings space-y-6">
                {poolStandings.map((pool) => (
                  <div className="space-y-3" key={pool.poolName}>
                    <h2 className="font-heading text-2xl font-extrabold text-[var(--color-ink)]">
                      {formatPoolName(pool.poolName)} 順位表
                    </h2>
                    <StandingsTable standings={pool.standings} />
                  </div>
                ))}
              </section>
            )
          : poolStandings.length > 0 && (
              <section className={SECTION_CLASS}>
                <h2 className="font-heading text-2xl font-extrabold">組分け</h2>
                <p className="mb-3 mt-1 text-[13px] text-[var(--color-ink-muted)]">
                  プールを押すと、そのプールの日程が見られます。
                </p>
                <PoolTeamGrid
                  ariaLabel="RWC 2027 プール分け"
                  getPoolHref={(poolName) =>
                    `/c/rwc/2027?round=${getRoundFilterValue(poolName)}#schedule`
                  }
                  poolStandings={poolStandings}
                  teams={listSeasonTeams(matches)}
                />
              </section>
            )}

        <section className={`scroll-mt-16 space-y-4 ${SECTION_CLASS}`} id="schedule">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-heading text-2xl font-extrabold">日程</h2>
            <Link
              className="inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              href="/c/rwc/2027/bracket"
            >
              決勝トーナメント表
            </Link>
          </div>
          <SeasonMatchGroups
            contentStatusMap={Object.fromEntries(contentStatusMap)}
            family="rwc"
            groupedMatches={groupedMatches}
            initialNow={new Date().toISOString()}
          />
          {!tournamentStarted && (
            <PreTournamentBanner matchCount={matches.length} />
          )}
        </section>

        {venues.length > 0 && (
          <section
            aria-labelledby="venues-heading"
            className="tl-rwc-venues space-y-4"
          >
            <h2
              className="font-heading text-2xl font-extrabold text-[var(--color-ink)]"
              id="venues-heading"
            >
              開催都市・会場
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {venues.map((venue) => (
                <li
                  className="border-b border-[var(--color-rule)] px-4 py-4 text-sm font-medium leading-relaxed text-[var(--color-ink)]"
                  key={venue}
                >
                  {venue}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          aria-labelledby="broadcast-heading"
          className="tl-rwc-notice border border-[var(--color-rule)] px-5 py-4 text-sm leading-relaxed text-[var(--color-ink-muted)]"
        >
          <h2
            className="font-heading text-lg font-extrabold text-[var(--color-ink)]"
            id="broadcast-heading"
          >
            日本での視聴方法
          </h2>
          <p className="mt-2">{seasonBroadcastGuide.answer}</p>
          <div className="flex flex-wrap gap-x-4">
            {seasonBroadcastGuide.services.map((service) => (
              <a
                className="inline-flex min-h-11 items-center text-[var(--color-accent)] underline underline-offset-4"
                href={service.url}
                key={service.serviceName}
                rel="noopener noreferrer"
                target="_blank"
              >
                {service.serviceName}
              </a>
            ))}
            <a
              className="inline-flex min-h-11 items-center text-[var(--color-accent)] underline underline-offset-4"
              href={RWC2027_OFFICIAL_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              大会公式サイト
            </a>
          </div>
        </section>

        <div className="tl-rwc-guide p-5 sm:p-6">
          <CompetitionViewingGuide
            markdown={guide?.guideJa ?? null}
            sourceUrl={guide?.sourceUrl ?? null}
            verifiedAt={guide?.verifiedAt ?? null}
          />
        </div>
      </div>
    </TouchlineMotion>
  );
}
