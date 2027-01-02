import Link from "next/link";
import { Suspense } from "react";

import { CheckoutSuccessTracker } from "@/components/checkout-success-tracker";
import { FeaturedCompetitionCard } from "@/components/featured-competition-card";
import { HomeIntroFilm } from "@/components/home-intro-film";
import {
  getNextMatchCountdownLabel,
  HomeMatchdayBoard,
} from "@/components/home-matchday-board";
import {
  HomepageFavoriteTeams,
  HomepagePremiumCta,
  HomepageSpoilerScore,
} from "@/components/home-user-state";
import { MatchPoster } from "@/components/match-poster";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { StandingsTable } from "@/components/standings-table";
import {
  TouchlineMotion,
  TouchlineTickerButton,
} from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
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
  getNextUpcomingMatch,
  getRecentlyReviewedFamilies,
  getRecentlyReviewedCompetitionGroups,
  getRecentlyReviewedMatchById,
  getUpcomingMatches,
} from "@/lib/db/queries/matches";
import {
  getStandingPositionLookupForCompetitions,
  getStandingsForCompetition,
} from "@/lib/db/queries/standings";
import { listAllTeams } from "@/lib/db/queries/teams";
import { getFeaturedCompetition } from "@/lib/featured-competition";
import { selectCalendarFocusMatchId } from "@/lib/format/calendar-focus";
import {
  formatCompetitionTitle,
  formatFamilyName,
} from "@/lib/format/competition";
import {
  formatKickoffJstCompact,
  formatKickoffJstDate,
  formatKickoffJstTime,
} from "@/lib/format/kickoff";
import { getTeamColor } from "@/lib/format/team-identity";
import { getCurrentJstWeekRangeUtc } from "@/lib/format/week";
import {
  getHomeReviewExcerpt,
  selectHomeBoardMatches,
  selectHomeReviews,
  selectHomeTickerMatches,
} from "@/lib/home-selection";
import { getPrimarySampleMatchId } from "@/lib/sample-matches";
import { SITE_URL } from "@/lib/site";

import type { Metadata } from "next";

export const revalidate = 60;

function isFeaturedCompetitionMatch(
  match: { competition: { family: string; season: string } },
  featuredCompetition: { family: string; season: string },
) {
  return (
    match.competition.family === featuredCompetition.family &&
    match.competition.season === featuredCompetition.season
  );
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

export default async function HomePage() {
  const weekRange = getCurrentJstWeekRangeUtc();
  const sampleMatchId = await getPrimarySampleMatchId();
  const featuredCompetition = await getFeaturedCompetition();
  const [
    families,
    reviewedFamilies,
    recentReviewGroups,
    sampleMatch,
    weeklyMatches,
    upcomingMatches,
    featuredCompetitionNextMatch,
    allTeams,
  ] = await Promise.all([
    listFamilies(),
    getRecentlyReviewedFamilies(4),
    getRecentlyReviewedCompetitionGroups("ja"),
    getRecentlyReviewedMatchById(sampleMatchId, "ja"),
    getMatchesInRange(weekRange.startUtcIso, weekRange.endUtcIso),
    getUpcomingMatches(5),
    getNextMatchForCompetition({
      family: featuredCompetition.family,
      season: featuredCompetition.season,
    }),
    listAllTeams(),
  ]);
  const recentReviewGroup =
    recentReviewGroups.length === 1 ? recentReviewGroups[0] : null;
  const [recentReviewStandings, recentReviewNextMatch] = recentReviewGroup
    ? await Promise.all([
        getStandingsForCompetition(recentReviewGroup.competition.slug),
        getNextMatchForCompetition({
          family: recentReviewGroup.competition.family,
          season: recentReviewGroup.competition.season,
        }),
      ])
    : [[], null];
  const shouldShowRecentReviewStatusPane =
    recentReviewStandings.length > 0 || recentReviewNextMatch !== null;
  const seasonsByFamily = await listSeasonsByFamilies(families);
  const homepageCompetitionLinks = sortHomepageCompetitionLinks(
    (
      await Promise.all(
        families.filter((family) => !isRetiredCompetitionFamily(family)).map(async (family) => {
          const latestSeason = selectLatestSeasonWithMatches(
            seasonsByFamily.get(family) ?? [],
          );

          if (!latestSeason || latestSeason.matchCount === 0) {
            return null;
          }

          return {
            endDate: latestSeason.endDate,
            family,
            name: latestSeason.name,
            publishedContentCount: latestSeason.publishedContentCount,
            publishedRecapCount: latestSeason.publishedRecapCount,
            season: latestSeason.season,
          };
        }),
      )
    ).filter((link) => link !== null),
  );
  const now = new Date();
  const nowIso = now.toISOString();
  const tickerMatches = selectHomeTickerMatches(weeklyMatches, now);
  const homepageWeekMatches = weeklyMatches
    .filter((match) => match.kickoffAt > nowIso)
    .slice(0, 6);
  const homepageBoardMatches = selectHomeBoardMatches({
    weekMatches: weeklyMatches,
    upcomingMatches,
    now,
  });
  if (homepageBoardMatches.length === 0) {
    const nextMatch = await getNextUpcomingMatch();
    if (nextMatch) homepageBoardMatches.push(nextMatch);
  }
  const weekCompetitionIds = homepageBoardMatches
    .map((match) => match.competition.id)
    .filter((id): id is string => Boolean(id));
  const homepageStandingPositions =
    await getStandingPositionLookupForCompetitions(weekCompetitionIds);
  const homepageFocusMatchId = selectCalendarFocusMatchId(
    homepageWeekMatches,
    homepageStandingPositions,
  );
  const homepageFutureMatches = homepageBoardMatches.filter(
    (match) => match.status === "scheduled" && match.kickoffAt > nowIso,
  );
  const homepageHeroMatch =
    homepageFutureMatches.find((match) => match.id === homepageFocusMatchId) ??
    homepageFutureMatches[0];
  const homepageHeroNextMatch = homepageFutureMatches.find(
    (match) => match.id !== homepageHeroMatch?.id,
  );
  const featuredCompetitionMatches = homepageWeekMatches.filter((match) =>
    isFeaturedCompetitionMatch(match, featuredCompetition),
  );
  const featuredCompetitionLink = homepageCompetitionLinks.find(
    (competition) =>
      competition.family === featuredCompetition.family &&
      competition.season === featuredCompetition.season,
  );
  const featuredCompetitionStats = {
    nextMatchLabel: featuredCompetitionNextMatch
      ? `${formatKickoffJstDate(featuredCompetitionNextMatch.kickoffAt)} ${formatKickoffJstTime(featuredCompetitionNextMatch.kickoffAt, featuredCompetitionNextMatch.kickoffTimeTbd)}`
      : "次回日程を確認中",
    nextMatchSubLabel: featuredCompetitionNextMatch
      ? `${featuredCompetitionNextMatch.homeTeam.name} 対 ${featuredCompetitionNextMatch.awayTeam.name}`
      : "今季の予定は確認でき次第反映します",
    publishedReviewCount: featuredCompetitionLink?.publishedRecapCount ?? 0,
    weekMatchCount: featuredCompetitionMatches.length,
  };
  const homeReviews = selectHomeReviews(recentReviewGroups);
  const [leadReview, ...minorReviews] = homeReviews;
  const exploreLinks = new Map<string, { label: string; href: string }>();
  for (const competition of homepageCompetitionLinks) {
    const href = `/c/${competition.family}/${competition.season}`;
    exploreLinks.set(href, {
      href,
      label: `${formatFamilyName(competition.family)} ${competition.season} 最新シーズン`,
    });
    if (competition.family === "rwc") {
      exploreLinks.set("/c/rwc/2027", {
        href: "/c/rwc/2027",
        label: "ラグビーワールドカップ 2027",
      });
    }
  }
  // Keep every competition destination, including groups outside the three cards.
  for (const competition of [
    ...reviewedFamilies.map((item) => ({
      family: item.family,
      season: item.competitionSeason,
    })),
    ...recentReviewGroups.map((group) => group.competition),
  ]) {
    const href = `/c/${competition.family}/${competition.season}`;
    if (!exploreLinks.has(href))
      exploreLinks.set(href, {
        href,
        label: `${formatFamilyName(competition.family)} ${competition.season}`,
      });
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
              homepageHeroMatch
                ? "grid items-center lg:grid-cols-[minmax(0,1fr)_min(57vw,900px)] lg:gap-11 lg:py-10"
                : "mx-auto max-w-[1536px] py-8"
            }
          >
            {homepageHeroMatch && (
              <div className="min-w-0 lg:order-2">
                <MatchPoster
                  countdownLabel={getNextMatchCountdownLabel(
                    homepageHeroMatch.kickoffAt,
                    now,
                  )}
                  match={homepageHeroMatch}
                />
                {homepageHeroNextMatch && (
                  <Link
                    className="mx-4 flex min-h-11 flex-wrap items-center gap-x-4 border-b border-[var(--color-ink)] py-2 text-sm hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:mx-6 lg:ml-0 lg:mr-8"
                    href={`/matches/${homepageHeroNextMatch.id}`}
                  >
                    <span className="text-[13px] text-[var(--color-ink-muted)]">
                      ほかの試合
                    </span>
                    <span className="font-bold">
                      {homepageHeroNextMatch.homeTeam.name} 対{" "}
                      {homepageHeroNextMatch.awayTeam.name}
                    </span>
                    <span className="tabular-nums sm:ml-auto">
                      {formatKickoffJstCompact(
                        homepageHeroNextMatch.kickoffAt,
                        homepageHeroNextMatch.kickoffTimeTbd,
                      )}
                    </span>
                  </Link>
                )}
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
              {homepageWeekMatches.length === 0 && homepageHeroMatch && (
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

        {homepageBoardMatches.length > 0 && (
          <section
            aria-labelledby="home-week-heading"
            className="mx-auto max-w-[1536px] px-4 pt-6 sm:px-6 sm:pt-6 md:px-8"
          >
            <div className="tl-section-heading mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-rule)] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--color-brass)]">
                  Next matches / 日本時間
                </p>
                <h2
                  className="mt-2 text-3xl font-extrabold"
                  id="home-week-heading"
                >
                  これからの試合
                </h2>
              </div>
            </div>
            <HomeMatchdayBoard
              focusMatchId={homepageFocusMatchId}
              matches={homepageBoardMatches}
              standingPositions={homepageStandingPositions}
            />
            <TrackedLink
              analytics={{
                cta_id: "home_hero_calendar",
                cta_location: "home_hero",
                destination: "calendar",
                label: "今週の全試合を見る",
              }}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              href="/calendar"
            >
              今週の全試合を見る →
            </TrackedLink>
          </section>
        )}

        <HomepageFavoriteTeams allTeams={allTeams} />

        <div className="mx-auto max-w-[1536px] space-y-6 px-4 py-6 sm:px-6 sm:py-6 md:px-8">
          <section className="tl-editorial-section space-y-3">
            <h2 className="font-serif text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">
              注目大会
            </h2>
            <FeaturedCompetitionCard
              description={featuredCompetition.description}
              family={featuredCompetition.family}
              headline={featuredCompetition.headline}
              season={featuredCompetition.season}
              stats={featuredCompetitionStats}
            />
          </section>

          {leadReview && (
            <section
              aria-labelledby="home-reviews-heading"
              className="tl-editorial-section space-y-4"
            >
              <h2
                id="home-reviews-heading"
                className="border-b border-[var(--color-rule)] pb-3 text-3xl font-extrabold text-[var(--color-ink)]"
              >
                最近のレビュー
              </h2>
              <div
                className={`tl-editorial-reviews grid grid-cols-1 items-start gap-5 ${minorReviews.length > 0 || shouldShowRecentReviewStatusPane ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : ""}`}
              >
                <article
                  className="tl-review-card tl-review-lead tl-hover min-w-0"
                  data-review-size="lead"
                  style={
                    {
                      "--team-home": getTeamColor(leadReview.homeTeam.slug),
                      "--team-away": getTeamColor(leadReview.awayTeam.slug),
                    } as React.CSSProperties
                  }
                  key={leadReview.id}
                >
                  <Link
                    className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
                    href={`/matches/${leadReview.id}`}
                  >
                    <div
                      aria-label="最新レビューのスコア"
                      className="tl-review-visual"
                    >
                      <span className="tl-visual-code">
                        {leadReview.homeTeam.shortCode ||
                          leadReview.homeTeam.name}
                        <i aria-hidden="true">/</i>
                        {leadReview.awayTeam.shortCode ||
                          leadReview.awayTeam.name}
                      </span>
                      <strong className="tl-review-score tabular-nums">
                        <HomepageSpoilerScore location="home_results" className="min-h-11 text-white">
                          {leadReview.homeScore}–{leadReview.awayScore}
                        </HomepageSpoilerScore>
                      </strong>
                      <span className="tl-visual-footer">
                        <span>{leadReview.homeTeam.name}</span>
                        <span>対</span>
                        <span>{leadReview.awayTeam.name}</span>
                      </span>
                    </div>
                    <div className="tl-review-copy">
                      <p className="text-xs font-semibold text-[var(--color-brass)]">
                        {formatCompetitionTitle(
                          leadReview.competition,
                          leadReview.competition.season,
                        )}
                      </p>
                      <h3 className="mt-2 text-xl font-extrabold text-[var(--color-ink)] sm:text-2xl">
                        {leadReview.homeTeam.name} 対 {leadReview.awayTeam.name}
                      </h3>
                      <p data-spoiler-outcome className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                        {getHomeReviewExcerpt(leadReview.recapExcerpt)}
                      </p>
                      <span className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--color-accent)] group-hover:underline">
                        レビューを読む →
                      </span>
                    </div>
                  </Link>
                </article>
                {(minorReviews.length > 0 ||
                  shouldShowRecentReviewStatusPane) && (
                  <div className="tl-review-minors min-w-0 space-y-4">
                    {minorReviews.map((match) => (
                      <article
                        className="tl-review-card tl-review-small tl-hover"
                        data-review-size="minor"
                        style={
                          {
                            "--team-home": getTeamColor(match.homeTeam.slug),
                            "--team-away": getTeamColor(match.awayTeam.slug),
                          } as React.CSSProperties
                        }
                        key={match.id}
                      >
                        <Link
                          className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
                          href={`/matches/${match.id}`}
                        >
                          <div className="tl-review-visual">
                            <span className="tl-visual-code">
                              {match.homeTeam.shortCode || match.homeTeam.name}
                              <i aria-hidden="true">/</i>
                              {match.awayTeam.shortCode || match.awayTeam.name}
                            </span>
                            <strong className="tl-review-score tabular-nums">
                              <HomepageSpoilerScore location="home_results" className="min-h-11 max-w-full px-1 text-[10px] text-white">
                                {match.homeScore}–{match.awayScore}
                              </HomepageSpoilerScore>
                            </strong>
                          </div>
                          <div className="tl-review-copy min-w-0">
                            <p className="text-[11px] font-semibold text-[var(--color-brass)]">
                              {formatCompetitionTitle(
                                match.competition,
                                match.competition.season,
                              )}
                            </p>
                            <h3 className="mt-2 text-sm font-extrabold leading-relaxed text-[var(--color-ink)] sm:text-base">
                              {match.homeTeam.name} 対 {match.awayTeam.name}
                            </h3>
                            <span className="mt-2 inline-flex items-center text-xs font-semibold text-[var(--color-accent)] group-hover:underline">
                              レビューを読む →
                            </span>
                          </div>
                        </Link>
                      </article>
                    ))}
                    {recentReviewGroup && shouldShowRecentReviewStatusPane && (
                      <aside className="min-w-0 border-t border-[var(--color-rule)] pt-3">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-extrabold text-[var(--color-ink)]">
                            大会の現在地
                          </h3>
                          <span className="text-[11px] font-semibold text-[var(--color-ink-muted)]">
                            {formatCompetitionTitle(
                              recentReviewGroup.competition,
                              recentReviewGroup.competition.season,
                            )}
                          </span>
                        </div>
                        <div
                          className={`mt-3 grid grid-cols-1 gap-3 ${recentReviewStandings.length > 0 ? "xl:grid-cols-[minmax(0,1fr)_10rem]" : ""}`}
                        >
                          {recentReviewStandings.length > 0 && (
                            <div className="min-w-0">
                              <StandingsTable
                                compact
                                excerptThreshold={5}
                                highlightedTeams={[
                                  recentReviewGroup.hero.homeTeam.name,
                                  recentReviewGroup.hero.awayTeam.name,
                                ]}
                                standings={recentReviewStandings}
                                title="現在の順位"
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            {recentReviewNextMatch && (
                              <Link
                                className="group flex min-h-11 flex-wrap content-start items-start justify-between gap-3 rounded-sm border border-[var(--color-rule)] bg-card p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                                href={`/matches/${recentReviewNextMatch.id}`}
                              >
                                <div className="min-w-0">
                                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-ink-muted)]">
                                    次戦
                                  </p>
                                  <p className="mt-1 break-words text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-accent)]">
                                    {recentReviewNextMatch.homeTeam.name} 対{" "}
                                    {recentReviewNextMatch.awayTeam.name}
                                  </p>
                                </div>
                                <time
                                  className="shrink-0 text-right text-xs tabular-nums text-[var(--color-ink-muted)]"
                                  dateTime={
                                    recentReviewNextMatch.kickoffTimeTbd
                                      ? formatKickoffJstDate(
                                          recentReviewNextMatch.kickoffAt,
                                        ).slice(0, 10)
                                      : recentReviewNextMatch.kickoffAt
                                  }
                                >
                                  {formatKickoffJstDate(
                                    recentReviewNextMatch.kickoffAt,
                                  )}
                                  <br />
                                  {formatKickoffJstTime(
                                    recentReviewNextMatch.kickoffAt,
                                    recentReviewNextMatch.kickoffTimeTbd,
                                  )}
                                </time>
                              </Link>
                            )}
                            <Link
                              className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                              href={`/c/${recentReviewGroup.competition.family}/${recentReviewGroup.competition.season}`}
                            >
                              大会ページを見る →
                            </Link>
                          </div>
                        </div>
                      </aside>
                    )}
                  </div>
                )}
              </div>
              {(sampleMatch || PREMIUM_SALES_ENABLED) && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-[var(--color-rule)] pt-2">
                  {sampleMatch && (
                    <TrackedLink
                      analytics={{
                        content_type: "recap",
                        cta_id: "home_recent_reviews_sample_recap",
                        cta_location: "home_recent_reviews",
                        destination: "sample_match",
                        is_sample: true,
                        label: "無料サンプルを読む",
                        match_id: sampleMatch.id,
                      }}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                      href={`/matches/${sampleMatch.id}`}
                    >
                      無料サンプルを読む →
                    </TrackedLink>
                  )}
                  {PREMIUM_SALES_ENABLED && (
                    <TrackedLink
                      analytics={{
                        cta_id: "home_recent_reviews_pricing",
                        cta_location: "home_recent_reviews",
                        destination: "pricing",
                        label: "他のレビューも7日間無料で読む",
                      }}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                      href="/pricing"
                    >
                      他のレビューも 7 日間無料で読む
                    </TrackedLink>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="bg-[var(--color-ink-strong)] p-4 sm:p-6">
            <div className="mx-auto max-w-3xl">
              <HomeIntroFilm />
            </div>
          </section>

          <NewsletterSignup source="home" />

          <section
            aria-labelledby="home-competitions-heading"
            className="space-y-3 border-t border-[var(--color-rule)] pt-5"
          >
            <h2
              id="home-competitions-heading"
              className="text-xl font-extrabold text-[var(--color-ink)]"
            >
              大会から探す
            </h2>
            {exploreLinks.size === 0 ? (
              <p className="text-sm text-[var(--color-ink-muted)]">
                表示できる大会はありません
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 md:grid-cols-4">
                {[...exploreLinks.values()].map(({ href, label }) => (
                  <li className="min-w-0" key={href}>
                    <Link
                      className="inline-flex min-h-11 items-center py-2 text-xs leading-relaxed text-[var(--color-ink-muted)] hover:text-[var(--color-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                      href={href}
                      aria-label={label}
                    >
                      {label.replace(/ 最新シーズン$/, "")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </UserStateProvider>
    </TouchlineMotion>
  );
}
