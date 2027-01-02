import Link from "next/link";
import { Suspense } from "react";

import { CheckoutSuccessTracker } from "@/components/checkout-success-tracker";
import {
  HomepageFavoriteTeams,
  HomepagePremiumCta,
  HomepageSpoilerScore,
} from "@/components/home-user-state";
import { MatchBand } from "@/components/match-band";
import { MatchPoster } from "@/components/match-poster";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import {
  TouchlineMotion,
  TouchlineTickerButton,
} from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
import { UpcomingCompetitions } from "@/components/upcoming-competitions";
import { UserStateProvider } from "@/components/user-state-provider";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";
import {
  listFamilies,
  listSeasonsByFamilies,
  selectLatestSeasonWithMatches,
  sortHomepageCompetitionLinks,
} from "@/lib/db/queries/competitions";
import {
  getMatchesInRange,
  getNextMatchForCompetition,
  getNextMatchForTeamSlug,
  getNextUpcomingMatch,
  getRecentlyReviewedCompetitionGroups,
  getUpcomingMatches,
} from "@/lib/db/queries/matches";
import { getStandingPositionLookupForCompetitions } from "@/lib/db/queries/standings";
import { listAllTeams } from "@/lib/db/queries/teams";
import { selectCalendarFocusMatchId } from "@/lib/format/calendar-focus";
import {
  formatCompetitionTitle,
  formatFamilyName,
  formatFamilyShortName,
} from "@/lib/format/competition";
import { getNextMatchCountdownLabel } from "@/lib/format/countdown";
import {
  formatKickoffJstDate,
  formatKickoffJstTime,
} from "@/lib/format/kickoff";
import { formatRoundLabel } from "@/lib/format/round-label";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamPosterName } from "@/lib/format/team-kit";
import { getCurrentJstWeekRangeUtc } from "@/lib/format/week";
import {
  selectHomeFutureMatches,
  selectHomeReviews,
  selectHomeTickerMatches,
} from "@/lib/home-selection";
import { SITE_URL } from "@/lib/site";

import type { UpcomingCompetition } from "@/components/upcoming-competitions";
import type { CompetitionRow } from "@/lib/db/queries/competitions";
import type { MatchListItem, UpcomingMatch } from "@/lib/db/queries/matches";
import type { Metadata } from "next";

export const revalidate = 60;

const SECTION_CLASS =
  "border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]";
const HEADING_CLASS = "font-heading text-2xl font-extrabold";
const PILL_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function CompetitionLinks({ links }: { links: Map<string, string> }) {
  return (
    <ul className="mt-1 grid gap-x-8 sm:grid-cols-2">
      {[...links].map(([href, label]) => (
        <li key={href}>
          <Link
            className="flex min-h-12 items-center border-b border-[var(--color-rule)] text-[15px] font-bold underline-offset-4 hover:text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            href={href}
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 並んだ試合がどれも同じ大会の同じ節なら、その節のページへ送る。 */
function getSharedRound(
  matches: UpcomingMatch[],
): { href: string; label: string } | null {
  const first = matches[0];

  if (
    !first ||
    first.round === null ||
    matches.some(
      (match) =>
        match.round !== first.round ||
        match.competition.slug !== first.competition.slug,
    )
  ) {
    return null;
  }

  return {
    href: `/c/${first.competition.family}/${first.competition.season}/round/${first.round}`,
    label: `${formatRoundLabel(first.round, first.competition.family)}の全試合を見る`,
  };
}

function getResultHeadline(match: MatchListItem): string | null {
  if (match.homeScore === null || match.awayScore === null) return null;

  const margin = match.homeScore - match.awayScore;
  if (margin === 0) return "引き分け";

  const winner = margin > 0 ? match.homeTeam : match.awayTeam;
  const name = getTeamPosterName({
    ...winner,
    name: getTeamDisplayName(winner),
  });

  return `${name} ${Math.abs(margin)}点差で勝利`;
}

export const metadata: Metadata = {
  alternates: { canonical: SITE_URL },
  description:
    "Six Nations・Nations Championship・リーグワンなど海外ラグビーの試合結果・順位表・日本語レビューを毎節お届け。英語情報を追い切れない週末も、日本語で試合の流れを深く追える試合コンパニオン。",
  openGraph: {
    description:
      "Six Nations・Nations Championship・リーグワンなど海外ラグビーの試合結果・順位表・日本語レビューを毎節お届け。",
    images: [
      {
        height: 630,
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
      },
    ],
    locale: "ja_JP",
    title: "Tryline — 海外ラグビーを日本語で深掘り",
    type: "website",
    url: SITE_URL,
  },
  title: { absolute: "海外ラグビー 試合結果・順位・日本語レビュー | Tryline" },
};

/** まだ始まっていない大会を、開幕の早い順に 2 つまで選ぶ。 */
async function listUpcomingCompetitions(
  seasons: (CompetitionRow | null)[],
  now: Date,
): Promise<UpcomingCompetition[]> {
  const today = formatKickoffJstDate(now.toISOString()).slice(0, 10);
  const waiting = seasons
    .filter(
      (season): season is CompetitionRow & { startDate: string } =>
        season !== null &&
        season.matchCount > 0 &&
        season.startDate !== null &&
        season.startDate > today,
    )
    .sort((left, right) => left.startDate.localeCompare(right.startDate))
    .slice(0, 2);

  if (waiting.length === 0) {
    return [];
  }

  const japanMatch = await getNextMatchForTeamSlug("japan", now.toISOString());
  const competitions = await Promise.all(
    waiting.map(async (season) => {
      const isJapanMatch = japanMatch?.competition.slug === season.slug;
      const match = isJapanMatch
        ? japanMatch
        : await getNextMatchForCompetition({
            family: season.family,
            season: season.season,
          });

      return match
        ? {
            href: `/c/${season.family}/${season.season}`,
            isJapanMatch,
            match,
            title: formatCompetitionTitle(season, season.season),
          }
        : null;
    }),
  );

  return competitions.filter((competition) => competition !== null);
}

export default async function HomePage() {
  const now = new Date();
  const weekRange = getCurrentJstWeekRangeUtc();
  const [
    families,
    recentReviewGroups,
    weeklyMatches,
    upcomingMatches,
    allTeams,
  ] = await Promise.all([
    listFamilies(),
    getRecentlyReviewedCompetitionGroups("ja"),
    getMatchesInRange(weekRange.startUtcIso, weekRange.endUtcIso),
    getUpcomingMatches(5),
    listAllTeams(),
  ]);
  const activeFamilies = families.filter(
    (family) => !isRetiredCompetitionFamily(family),
  );
  const seasonsByFamily = await listSeasonsByFamilies(activeFamilies);
  const latestSeasons = activeFamilies.map((family) =>
    selectLatestSeasonWithMatches(seasonsByFamily.get(family) ?? []),
  );
  const upcomingCompetitions = await listUpcomingCompetitions(
    latestSeasons,
    now,
  );
  const homepageCompetitionLinks = sortHomepageCompetitionLinks(
    latestSeasons.flatMap((season) =>
      season && season.matchCount > 0
        ? [
            {
              endDate: season.endDate,
              family: season.family,
              name: season.name,
              name_ja: season.nameJa,
              publishedContentCount: season.publishedContentCount,
              publishedRecapCount: season.publishedRecapCount,
              season: season.season,
            },
          ]
        : [],
    ),
  );
  const nowIso = now.toISOString();
  const tickerMatches = selectHomeTickerMatches(weeklyMatches, now);
  const homepageWeekMatches = weeklyMatches
    .filter((match) => match.kickoffAt > nowIso)
    .slice(0, 6);
  const futureMatches = selectHomeFutureMatches({
    now,
    upcomingMatches,
    weekMatches: weeklyMatches,
  });
  if (futureMatches.length === 0) {
    const nextMatch = await getNextUpcomingMatch();
    if (nextMatch) futureMatches.push(nextMatch);
  }
  const focusMatchId = selectCalendarFocusMatchId(
    homepageWeekMatches,
    await getStandingPositionLookupForCompetitions(
      futureMatches.flatMap((match) => match.competition.id ?? []),
    ),
  );
  const heroMatch =
    futureMatches.find((match) => match.id === focusMatchId) ??
    futureMatches[0];
  const nextMatches = futureMatches
    .filter((match) => match.id !== heroMatch?.id)
    .slice(0, 4);
  const hasSeveralCompetitions =
    new Set(nextMatches.map((match) => match.competition.slug)).size > 1;
  const sharedRound = getSharedRound(nextMatches);
  const reviews = selectHomeReviews(recentReviewGroups);
  const today = formatKickoffJstDate(nowIso).slice(0, 10);
  const currentLinks = new Map<string, string>();
  const finishedLinks = new Map<string, string>();
  for (const competition of homepageCompetitionLinks) {
    const isFinished =
      competition.endDate !== null && competition.endDate < today;
    (isFinished ? finishedLinks : currentLinks).set(
      `/c/${competition.family}/${competition.season}`,
      formatCompetitionTitle(
        {
          family: competition.family,
          name: competition.name,
          nameJa: competition.name_ja,
        },
        competition.season,
      ),
    );
    if (competition.family === "rwc") {
      currentLinks.set("/c/rwc/2027", "ラグビーワールドカップ 2027");
    }
  }
  for (const { competition } of recentReviewGroups) {
    const href = `/c/${competition.family}/${competition.season}`;
    if (!currentLinks.has(href) && !finishedLinks.has(href)) {
      finishedLinks.set(
        href,
        formatCompetitionTitle(competition, competition.season),
      );
    }
  }
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Tryline",
      potentialAction: {
        "@type": "SearchAction",
        "query-input": "required name=search_term_string",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/?q={search_term_string}`,
        },
      },
      url: SITE_URL,
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      logo: `${SITE_URL}/og-image.png`,
      name: "Tryline",
      sameAs: ["https://x.com/tryline_rugbyjp"],
      url: SITE_URL,
    },
  ];

  return (
    <TouchlineMotion page="home" className="bg-paper min-h-screen">
      <UserStateProvider>
        <script
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          type="application/ld+json"
        />
        <Suspense>
          <CheckoutSuccessTracker />
        </Suspense>
        <section className="tl-home-hero overflow-clip border-b border-[var(--color-rule)]">
          <div
            className={
              heroMatch
                ? "grid items-center lg:grid-cols-[minmax(0,1fr)_min(57vw,900px)] lg:gap-11 lg:py-10"
                : "mx-auto max-w-[1536px] py-8"
            }
          >
            {heroMatch && (
              <div className="min-w-0 lg:order-2">
                <MatchPoster
                  countdownLabel={getNextMatchCountdownLabel(
                    heroMatch.kickoffAt,
                    now,
                  )}
                  match={heroMatch}
                />
              </div>
            )}
            <div className="min-w-0 px-4 py-6 sm:px-6 md:px-8 lg:order-1 lg:pl-[max(2rem,calc((100vw-1536px)/2+2rem))] lg:pr-0">
              <h1 className="font-serif text-[clamp(1.5rem,7.9vw,2.75rem)] font-extrabold leading-[1.35] tracking-tight text-[var(--color-ink)] lg:text-[clamp(2.1rem,3.3vw,3.5rem)]">
                <span data-tl-motion="headline" className="block">
                  {homepageWeekMatches.length > 0
                    ? "今週の海外ラグビーを、"
                    : "次の海外ラグビーを、"}
                </span>
                <span data-tl-motion="headline" className="block">
                  {homepageWeekMatches.length > 0
                    ? "日本時間で追う。"
                    : "日本時間で待つ。"}
                </span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--color-ink-muted)]">
                日程と視聴方法、試合後の日本語レビューまで、ひとつのサイトで追えます。
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <TrackedLink
                  analytics={{
                    cta_id: "home_hero_calendar_subscribe",
                    cta_location: "home_hero",
                    destination: "calendar_subscription",
                    label: "カレンダーに追加",
                  }}
                  className="inline-flex min-h-11 items-center rounded-full bg-[var(--color-accent)] px-5 text-sm font-bold text-white transition-colors hover:bg-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
                  href="/calendar#subscribe"
                >
                  カレンダーに追加
                </TrackedLink>
                <TrackedLink
                  analytics={{
                    cta_id: "home_hero_calendar",
                    cta_location: "home_hero",
                    destination: "calendar",
                    label:
                      homepageWeekMatches.length > 0
                        ? "今週の試合を見る"
                        : "試合カレンダーを見る",
                  }}
                  className="inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  href="/calendar"
                >
                  {homepageWeekMatches.length > 0
                    ? "今週の試合を見る"
                    : "試合カレンダーを見る"}
                </TrackedLink>
                <HomepagePremiumCta />
              </div>
              {homepageWeekMatches.length === 0 && heroMatch && (
                <Link
                  className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--color-ink-muted)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                  href="/?notifications=open"
                >
                  通知設定を開く
                </Link>
              )}
            </div>
          </div>
        </section>

        {tickerMatches.length > 0 && (
          <aside
            aria-label="試合と結果"
            data-tl-loop="ticker"
            className="tl-ticker border-b border-[var(--color-rule)] bg-[var(--color-ink-strong)] text-white"
          >
            <div className="tl-ticker-window">
              <div className="tl-ticker-track">
                {[false, true].map((duplicate) => (
                  <div
                    aria-hidden={duplicate ? true : undefined}
                    className={
                      duplicate ? "tl-ticker-lap tl-duplicate" : "tl-ticker-lap"
                    }
                    inert={duplicate ? true : undefined}
                    key={String(duplicate)}
                  >
                    {tickerMatches.map((match) => (
                      <Link
                        className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                        href={`/matches/${match.id}`}
                        key={match.id}
                        tabIndex={duplicate ? -1 : undefined}
                      >
                        <span className="text-xs text-white/75">
                          {formatFamilyName(match.competition.family)} ·{" "}
                          {formatKickoffJstDate(match.kickoffAt)}
                        </span>
                        <span className="font-semibold">
                          {match.homeTeam.name}
                        </span>
                        <span className="inline-flex w-16 shrink-0 items-center justify-center">
                          {match.homeScore !== null &&
                          match.awayScore !== null ? (
                            <HomepageSpoilerScore location="home_results" className="min-h-11 max-w-full whitespace-normal px-1 text-[10px] text-white">
                              <span className="font-bold tabular-nums">
                                {match.homeScore}–{match.awayScore}
                              </span>
                            </HomepageSpoilerScore>
                          ) : (
                            <span className="text-white/75">対</span>
                          )}
                        </span>
                        <span className="font-semibold">
                          {match.awayTeam.name}
                        </span>
                        <span className="text-xs tabular-nums text-white/75">
                          {formatKickoffJstTime(
                            match.kickoffAt,
                            match.kickoffTimeTbd,
                          )}
                        </span>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <TouchlineTickerButton />
          </aside>
        )}

        <HomepageFavoriteTeams allTeams={allTeams} />

        <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 md:px-8">
          {nextMatches.length > 0 && (
            <section
              aria-labelledby="home-next-heading"
              className={SECTION_CLASS}
            >
              <h2 className={HEADING_CLASS} id="home-next-heading">
                このあとの試合
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
                {nextMatches.map((match) => (
                  <MatchBand
                    key={match.id}
                    location="home_board"
                    match={match}
                    showDate
                    tag={
                      hasSeveralCompetitions
                        ? formatFamilyShortName(match.competition.family)
                        : null
                    }
                    venueLabel={null}
                  />
                ))}
              </div>
              <TrackedLink
                analytics={{
                  cta_id: "home_next_matches",
                  cta_location: "home_next_matches",
                  destination: sharedRound ? "round" : "calendar",
                  label: sharedRound?.label ?? "試合カレンダーを見る",
                }}
                className={`mt-4 ${PILL_CLASS}`}
                href={sharedRound?.href ?? "/calendar"}
              >
                {sharedRound?.label ?? "試合カレンダーを見る"}
              </TrackedLink>
            </section>
          )}

          {reviews.length > 0 && (
            <section
              aria-labelledby="home-reviews-heading"
              className={SECTION_CLASS}
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  className={`${HEADING_CLASS} max-[359px]:text-[21px]`}
                  id="home-reviews-heading"
                >
                  最近のレビュー
                </h2>
                <SpoilerGuardToggle
                  className="shrink-0 border-[var(--color-ink)] max-[359px]:px-2"
                  location="home_reviews"
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
                {reviews.map((match) => (
                  <MatchBand
                    headline={getResultHeadline(match)}
                    key={match.id}
                    location="home_results"
                    match={match}
                    scoreLabel={
                      match.round !== null
                        ? formatRoundLabel(
                            match.round,
                            match.competition.family,
                          )
                        : undefined
                    }
                    tag={formatFamilyShortName(match.competition.family)}
                    venueLabel={null}
                  />
                ))}
              </div>
              {PREMIUM_SALES_ENABLED && (
                <TrackedLink
                  analytics={{
                    cta_id: "home_recent_reviews_pricing",
                    cta_location: "home_recent_reviews",
                    destination: "pricing",
                    label: "他のレビューも7日間無料で読む",
                  }}
                  className={`mt-4 ${PILL_CLASS}`}
                  href="/pricing"
                >
                  他のレビューも 7 日間無料で読む
                </TrackedLink>
              )}
            </section>
          )}

          <UpcomingCompetitions competitions={upcomingCompetitions} now={now} />

          <NewsletterSignup source="home" />

          <section
            aria-labelledby="home-competitions-heading"
            className={SECTION_CLASS}
          >
            <h2 className={HEADING_CLASS} id="home-competitions-heading">
              大会から探す
            </h2>
            {currentLinks.size + finishedLinks.size === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                表示できる大会はありません
              </p>
            ) : (
              <>
                <CompetitionLinks links={currentLinks} />
                {finishedLinks.size > 0 && (
                  <details>
                    <summary className="inline-flex min-h-12 cursor-pointer items-center text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
                      終わった大会を見る
                    </summary>
                    <CompetitionLinks links={finishedLinks} />
                  </details>
                )}
              </>
            )}
          </section>
        </div>
      </UserStateProvider>
    </TouchlineMotion>
  );
}
