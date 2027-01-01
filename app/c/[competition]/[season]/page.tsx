import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { CompetitionCalendarLinks } from "@/components/competition-calendar-links";
import { CompetitionViewingGuide } from "@/components/competition-viewing-guide";
import { IosAppCta } from "@/components/ios-app-cta";
import { JapanMatchesBlock } from "@/components/japan-matches-block";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { PoolTeamGrid } from "@/components/pool-team-grid";
import { PremiumUpsellBanner } from "@/components/premium-upsell-banner";
import { ScheduleCoverageNotice } from "@/components/schedule-coverage-notice";
import { SeasonMatchGroups } from "@/components/season-match-groups";
import { SeasonSwitcher } from "@/components/season-switcher";
import { SeasonWatchGuide } from "@/components/season-watch-guide";
import { StandingsTable } from "@/components/standings-table";
import { TouchlineMotion } from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { getCompetitionHeroImage } from "@/lib/competition-hero-images";
import { getCompetitionRetirementNotice } from "@/lib/competitions/retired";
import {
  getCompetitionBySlug,
  getCompetitionGuide,
  listFamilies,
  listSeasonsByFamily,
} from "@/lib/db/queries/competitions";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getContentStatusForMatches } from "@/lib/db/queries/match-content";
import {
  countHeadToHeadMatches,
  getNextMatchForTeamSlug,
  listMatchesForCompetition,
  normalizeHeadToHeadSlug,
} from "@/lib/db/queries/matches";
import {
  getPoolStandingsForCompetition,
  getStandingsForCompetition,
} from "@/lib/db/queries/standings";
import {
  formatCompetitionTitle,
  formatFamilyName,
  getCompetitionFamilyColor,
  formatPoolName,
} from "@/lib/format/competition";
import { getCompetitionMetadataTeams } from "@/lib/format/competition-metadata";
import { groupMatchesByRound } from "@/lib/format/match-groups";
import {
  hasIncompleteSchedule,
  hasMissingScheduleData,
} from "@/lib/format/schedule-coverage";
import {
  type CompetitionHubState,
  findNextScheduledMatch,
  formatCompetitionBroadcastSentence,
  formatMatchKickoffJst,
  getCompetitionHubState,
  getJapanMatchesNote,
  getLeaderLabel,
  getMatchLabel,
  getSeasonBroadcastGuide,
  getSeasonDisplayDates,
  getSeasonMatchNotes,
  isJapanMatch,
  selectStandingsExcerpt,
} from "@/lib/format/season-summary";
import { getWatchReasons } from "@/lib/format/watch-reasons";
import { isSeasonNotStarted } from "@/lib/season-standings";
import { createCompetitionOgImage } from "@/lib/seo/og-image";
import { SITE_URL } from "@/lib/site";

import type { MatchListItem } from "@/lib/db/queries/matches";
import type { StandingRow } from "@/lib/db/queries/standings";
import type { Metadata } from "next";

type Props = {
  params: Promise<{ competition: string; season: string }>;
};

export const revalidate = 3600;

function listDedicatedSeasonRouteKeys(): Set<string> {
  const competitionRoutesDirectory = join(process.cwd(), "app", "c");
  const routeKeys = new Set<string>();

  for (const competitionEntry of readdirSync(competitionRoutesDirectory, {
    withFileTypes: true,
  })) {
    if (
      !competitionEntry.isDirectory() ||
      competitionEntry.name.startsWith("[")
    ) {
      continue;
    }

    const competitionDirectory = join(
      competitionRoutesDirectory,
      competitionEntry.name,
    );

    for (const seasonEntry of readdirSync(competitionDirectory, {
      withFileTypes: true,
    })) {
      if (
        seasonEntry.isDirectory() &&
        !seasonEntry.name.startsWith("[") &&
        existsSync(join(competitionDirectory, seasonEntry.name, "page.tsx"))
      ) {
        routeKeys.add(`${competitionEntry.name}/${seasonEntry.name}`);
      }
    }
  }

  return routeKeys;
}

export async function generateStaticParams() {
  const families = await listFamilies();
  const dedicatedSeasonRouteKeys = listDedicatedSeasonRouteKeys();
  const params = (
    await Promise.all(
      families.map(async (competition) => {
        const seasons = await listSeasonsByFamily(competition);

        return seasons.map((season) => ({
          competition,
          season: season.season,
        }));
      }),
    )
  ).flat();

  return params.filter(
    ({ competition, season }) =>
      !dedicatedSeasonRouteKeys.has(`${competition}/${season}`),
  );
}

function formatDateJa(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);

  return new Intl.DateTimeFormat("ja-JP", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getWebcalUrl(url: string): string {
  return url.replace(/^https?:/, "webcal:");
}

function formatDateRange(
  startDate: string | null,
  endDate: string | null,
): string | null {
  if (!startDate && !endDate) {
    return null;
  }

  return [startDate, endDate]
    .filter((date): date is string => date !== null)
    .map(formatDateJa)
    .join(" 〜 ");
}

type SeasonProgress = {
  completedRounds: number;
  nextMatch: MatchListItem | null;
  nextRound: number;
  totalRounds: number;
};

function getSeasonProgress(
  matches: MatchListItem[],
  totalRounds: number | null,
): SeasonProgress | null {
  const matchesByRound = new Map<number, MatchListItem[]>();

  for (const match of matches) {
    if (match.round === null) {
      continue;
    }

    const roundMatches = matchesByRound.get(match.round) ?? [];
    roundMatches.push(match);
    matchesByRound.set(match.round, roundMatches);
  }

  if (matchesByRound.size === 0) {
    return null;
  }

  const rounds = [...matchesByRound.entries()].sort(
    ([left], [right]) => left - right,
  );
  const completedRounds = rounds.filter(([, roundMatches]) =>
    roundMatches.every((match) => match.status === "finished"),
  ).length;
  const nextRound = rounds.find(([, roundMatches]) =>
    roundMatches.some((match) => match.status !== "finished"),
  );

  return {
    completedRounds,
    nextMatch: nextRound
      ? ([...nextRound[1]].sort((left, right) =>
          left.kickoffAt.localeCompare(right.kickoffAt),
        )[0] ?? null)
      : null,
    nextRound: nextRound?.[0] ?? rounds.at(-1)?.[0] ?? 0,
    totalRounds: totalRounds ?? rounds.length,
  };
}

const MAX_TEAMS_IN_METADATA_TITLE = 4;
const MAX_METADATA_TITLE_LENGTH = 72;
const TRYLINE_TITLE_SUFFIX = " | Tryline";

function getCompetitionHubMetadataCopy({
  hasRecap,
  hasStandings,
  state,
}: {
  hasRecap: boolean;
  hasStandings: boolean;
  state: CompetitionHubState;
}): { description: string; title: string } {
  switch (state) {
    case "information":
      return {
        description: "大会情報・見どころを掲載。",
        title: "大会情報・見どころ",
      };
    case "pre":
      return {
        description: "日程・見どころを掲載。",
        title: "日程・見どころ",
      };
    case "post":
      return hasRecap
        ? {
            description: "全試合結果と日本語レビューを掲載。",
            title: "全試合結果・日本語レビュー",
          }
        : {
            description: "全試合結果を掲載。",
            title: "全試合結果",
          };
    case "active":
      return hasStandings
        ? {
            description: "最新結果・次戦・日程・順位を掲載。",
            title: "順位・最新結果・次戦・日程",
          }
        : {
            description: "最新結果・次戦・日程を掲載。",
            title: "最新結果・次戦・日程",
          };
  }
}

function formatMetadataTitle(
  competitionTitle: string,
  metadataCopyTitle: string,
  teams: string[],
): string {
  const metadataTitle = `${competitionTitle} ${metadataCopyTitle}`;

  if (teams.length < 2 || teams.length > MAX_TEAMS_IN_METADATA_TITLE) {
    return metadataTitle;
  }

  const teamTitle = `${metadataTitle} ${teams.join("・")}`;

  return teamTitle.length + TRYLINE_TITLE_SUFFIX.length <=
    MAX_METADATA_TITLE_LENGTH
    ? teamTitle
    : metadataTitle;
}

function formatMetadataDate(kickoffAt: string): string {
  const date = new Date(kickoffAt);

  return new Intl.DateTimeFormat("ja-JP", {
    day: "numeric",
    month: "numeric",
    timeZone: "Asia/Tokyo",
    year: "numeric",
  }).format(date);
}

function formatMetadataDateRange(matches: MatchListItem[]): string | null {
  const kickoffTimes = matches
    .filter((match) => match.status !== "cancelled")
    .map((match) => match.kickoffAt)
    .sort();
  const firstKickoff = kickoffTimes[0];
  const lastKickoff = kickoffTimes.at(-1);

  if (!firstKickoff || !lastKickoff) {
    return null;
  }

  const firstDate = formatMetadataDate(firstKickoff);
  const lastDate = formatMetadataDate(lastKickoff);

  return firstDate === lastDate ? firstDate : `${firstDate}〜${lastDate}`;
}

function formatCompetitionHubDescription({
  competitionTitle,
  hasRecap,
  hasStandings,
  matches,
  metadataCopy,
  hasIncompleteSchedule,
  teams,
}: {
  competitionTitle: string;
  hasRecap: boolean;
  hasStandings: boolean;
  hasIncompleteSchedule: boolean;
  matches: MatchListItem[];
  metadataCopy: { description: string; title: string };
  teams: string[];
}): string {
  const activeMatches = matches.filter((match) => match.status !== "cancelled");
  const dateRange = formatMetadataDateRange(matches);

  if (activeMatches.length === 0 || !dateRange) {
    return `${competitionTitle} の${metadataCopy.description}`;
  }

  const participants =
    teams.length > 0 && teams.length <= MAX_TEAMS_IN_METADATA_TITLE
      ? teams.join("・")
      : `${teams.length}チーム`;
  const details = [
    hasStandings ? "順位表" : null,
    hasRecap && !metadataCopy.title.includes("日本語レビュー") ? "日本語レビュー" : null,
  ]
    .filter((detail): detail is string => detail !== null)
    .join("・");
  const suffix = details ? `・${details}` : "";

  if (hasIncompleteSchedule) {
    const observedParticipants = teams.length > 0 ? `${participants}の` : "";

    return `${competitionTitle}の掲載中${activeMatches.length}試合。${observedParticipants}確認できた日程・見どころ${suffix}を掲載。`;
  }

  return `${competitionTitle}は${participants}が参加する全${activeMatches.length}試合。${dateRange}の${metadataCopy.title}${suffix}を掲載。`;
}

function SeasonSummaryBand({
  latestReviewMatch,
  competition,
  nextJapanCompetitionLabel,
  nextJapanMatch,
  nextMatch,
  season,
}: {
  competition: string;
  latestReviewMatch: MatchListItem | null;
  nextJapanCompetitionLabel: string | null;
  nextJapanMatch: MatchListItem | null;
  nextMatch: MatchListItem | null;
  season: string;
}) {
  const items = [
    nextMatch
      ? {
          href: `/matches/${nextMatch.id}`,
          analytics: {
            competition_slug: competition,
            cta_id: "hub_summary_next_match",
            cta_location: "hub_summary",
            destination: "match",
            label: "次戦",
            match_id: nextMatch.id,
            season,
          },
          label: "次戦",
          primary: getMatchLabel(nextMatch),
          secondary: formatMatchKickoffJst(
            nextMatch.kickoffAt,
            nextMatch.kickoffTimeTbd,
          ),
        }
      : null,
    latestReviewMatch
      ? {
          href: `/matches/${latestReviewMatch.id}`,
          analytics: {
            competition_slug: competition,
            cta_id: "hub_summary_latest_review",
            cta_location: "hub_summary",
            destination: "match",
            label: "最新レビュー",
            match_id: latestReviewMatch.id,
            season,
          },
          label: "最新レビュー",
          primary: getMatchLabel(latestReviewMatch),
          secondary: formatMatchKickoffJst(
            latestReviewMatch.kickoffAt,
            latestReviewMatch.kickoffTimeTbd,
          ),
        }
      : null,
    nextJapanMatch
      ? {
          href: `/matches/${nextJapanMatch.id}`,
          analytics: {
            competition_slug: competition,
            cta_id: "hub_summary_japan_next_match",
            cta_location: "hub_summary",
            destination: "match",
            label: "日本代表の次戦",
            match_id: nextJapanMatch.id,
            season,
          },
          label: "日本代表の次戦",
          primary: getMatchLabel(nextJapanMatch),
          secondary: [
            formatMatchKickoffJst(
              nextJapanMatch.kickoffAt,
              nextJapanMatch.kickoffTimeTbd,
            ),
            nextJapanCompetitionLabel,
          ]
            .filter(Boolean)
            .join(" · "),
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="シーズン要約"
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
    >
      {items.map((item) => {
        const content = (
          <>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--color-accent)]">
              {item.label}
            </p>
            <p className="mt-1 text-sm font-bold text-[var(--color-ink)]">
              {item.primary}
            </p>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {item.secondary}
            </p>
          </>
        );

        return item.href ? (
          <TrackedLink
            analytics={item.analytics}
            className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 transition-colors hover:border-slate-200 hover:bg-white"
            href={item.href}
            key={item.label}
          >
            {content}
          </TrackedLink>
        ) : (
          <div
            className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3"
            key={item.label}
          >
            {content}
          </div>
        );
      })}
    </section>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competition, season } = await params;
  const comp = await getCompetitionBySlug(`${competition}-${season}`);

  if (!comp) {
    return { title: "Tryline" };
  }

  const [matches, standings] = await Promise.all([
    listMatchesForCompetition(comp.slug),
    getStandingsForCompetition(comp.slug),
  ]);
  const matchIds = matches.map((match) => match.id);
  const contentStatusMap = await getContentStatusForMatches(matchIds);
  const hubState = getCompetitionHubState(matches);
  const metadataCopy = getCompetitionHubMetadataCopy({
    hasRecap: Object.values(contentStatusMap).some((status) => status.hasRecap),
    hasStandings: standings.length > 0,
    state: hubState,
  });
  const competitionTitle = formatCompetitionTitle(comp, comp.season);
  const teams = getCompetitionMetadataTeams(matches, standings);
  let title = formatMetadataTitle(
    competitionTitle,
    metadataCopy.title,
    teams,
  );
  const competitionDescriptionTitle =
    comp.family === "six-nations"
      ? `${competitionTitle}（6カ国対抗）`
      : competitionTitle;
  const metadataIngestedRoundCount = new Set(
    matches
      .map((match) => match.round)
      .filter((round): round is number => round !== null),
  ).size;
  const hasIncompleteMetadataSchedule = hasMissingScheduleData(
    hasIncompleteSchedule({
      ingestedRegularSeasonFixtureCount: matches.filter(
        (match) => match.round !== null,
      ).length,
      ingestedRoundCount: metadataIngestedRoundCount,
      standingTeamCount: standings.length,
      totalRounds: comp.totalRounds,
    }),
  );
  let description = formatCompetitionHubDescription({
    competitionTitle: competitionDescriptionTitle,
    hasRecap: Object.values(contentStatusMap).some((status) => status.hasRecap),
    hasStandings: standings.length > 0,
    hasIncompleteSchedule: hasIncompleteMetadataSchedule,
    matches,
    metadataCopy,
    teams,
  });
  try {
    const broadcastsByMatch = await getMatchBroadcastsForMatches(matchIds);
    const broadcastSentence =
      formatCompetitionBroadcastSentence(broadcastsByMatch);
    if (broadcastSentence) {
      description += broadcastSentence;
      if (hubState === "pre") {
        title = formatMetadataTitle(competitionTitle, "日程・放送予定・見どころ", teams);
      }
    }
  } catch (error) {
    console.error(
      "[competition-season-metadata] Failed to load broadcasts",
      error,
    );
  }

  return {
    alternates: { canonical: `${SITE_URL}/c/${competition}/${season}` },
    description,
    robots:
      comp.seasonStatus === "not_held"
        ? { index: false, follow: true }
        : undefined,
    openGraph: {
      description,
      images: [
        createCompetitionOgImage({
          accentColor: getCompetitionFamilyColor(comp.family),
          familyName: formatFamilyName(comp.family),
          season: comp.season,
        }),
      ],
      title: `${title} | Tryline`,
      type: "website",
      url: `${SITE_URL}/c/${competition}/${season}`,
    },
    title,
  };
}

export default async function SeasonPage({ params }: Props) {
  const { competition, season } = await params;
  const comp = await getCompetitionBySlug(`${competition}-${season}`);

  if (!comp) {
    const available = await listSeasonsByFamily(competition);
    const latest = available[0];

    if (latest) {
      redirect(`/c/${competition}/${latest.season}`);
    }

    notFound();
  }

  const [matches, standings, poolStandings, seasons, guide] = await Promise.all(
    [
      listMatchesForCompetition(comp.slug),
      getStandingsForCompetition(comp.slug),
      getPoolStandingsForCompetition(comp.slug),
      listSeasonsByFamily(comp.family),
      getCompetitionGuide(comp.family),
    ],
  );
  const matchIds = matches.map((match) => match.id);
  const japanMatches = matches
    .filter((match) => match.status !== "cancelled" && isJapanMatch(match))
    .sort((left, right) => left.kickoffAt.localeCompare(right.kickoffAt))
    .slice(0, 6);
  const opponentsBySlug = new Map(
    japanMatches.map((match) => [
      match.homeTeam.slug === "japan"
        ? match.awayTeam.slug
        : match.homeTeam.slug,
      match,
    ]),
  );
  const [contentStatusMap, broadcastsByMatch, headToHeadCounts] =
    await Promise.all([
      getContentStatusForMatches(matchIds),
      getMatchBroadcastsForMatches(matchIds),
      Promise.all(
        [...opponentsBySlug.keys()].map(async (opponentSlug) => {
          try {
            return [
              opponentSlug,
              await countHeadToHeadMatches("japan", opponentSlug),
            ] as const;
          } catch (error) {
            console.error("Failed to count Japan head-to-head matches", {
              competitionSlug: comp.slug,
              error,
              opponentSlug,
            });

            return [opponentSlug, null] as const;
          }
        }),
      ),
    ]);
  const headToHeadCountByOpponent = new Map(headToHeadCounts);
  const headToHeadHrefByMatchId = Object.fromEntries(
    japanMatches.flatMap((match) => {
      const opponentSlug =
        match.homeTeam.slug === "japan"
          ? match.awayTeam.slug
          : match.homeTeam.slug;

      return (headToHeadCountByOpponent.get(opponentSlug) ?? 0) >= 2
        ? [[match.id, `/h2h/${normalizeHeadToHeadSlug("japan", opponentSlug)}`]]
        : [];
    }),
  );
  const seasonBroadcastGuide = getSeasonBroadcastGuide(broadcastsByMatch);
  const hasAnyContent = Object.values(contentStatusMap).some(
    (status) => status.hasPreview || status.hasRecap,
  );
  const groupedMatches = groupMatchesByRound(matches);
  const hubState = getCompetitionHubState(matches);
  const showWatchGuide =
    seasonBroadcastGuide.services.length > 0 && (hubState === "pre" || hubState === "active");
  const showGuideSection = !showWatchGuide || Boolean(guide?.guideJa?.trim());
  const family = comp.family;
  const accentColor = getCompetitionFamilyColor(family);
  const pageUrl = `${SITE_URL}/c/${competition}/${season}`;
  const competitionCalendarFeedUrl = `${SITE_URL}/api/calendar/${comp.slug}.ics`;
  const competitionTitle = formatCompetitionTitle(comp, comp.season);
  const familyTitle = formatFamilyName(family);
  const nextMatch = findNextScheduledMatch(matches);
  const hasJapanInSeason = matches.some(isJapanMatch);
  const nextJapanMatchInSeason = findNextScheduledMatch(
    matches.filter(isJapanMatch),
  );
  const nextJapanMatchAcrossCompetitions = hasJapanInSeason
    ? await getNextMatchForTeamSlug("japan", new Date().toISOString())
    : null;
  const nextJapanMatch =
    nextJapanMatchAcrossCompetitions &&
    (!nextJapanMatchInSeason ||
      nextJapanMatchAcrossCompetitions.kickoffAt <
        nextJapanMatchInSeason.kickoffAt)
      ? nextJapanMatchAcrossCompetitions
      : nextJapanMatchInSeason;
  const hasStandings =
    standings.length > 0 ||
    poolStandings.some((pool) => pool.standings.length > 0);
  const seasonNotStarted = isSeasonNotStarted(
    matches,
    standings,
    poolStandings,
  );
  const latestReviewMatch =
    matches
      .filter(
        (match) =>
          match.status === "finished" && contentStatusMap[match.id]?.hasRecap,
      )
      .sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt))[0] ?? null;
  const nextJapanCompetitionLabel =
    nextJapanMatchAcrossCompetitions &&
    nextJapanMatch === nextJapanMatchAcrossCompetitions &&
    (nextJapanMatchAcrossCompetitions.competition.family !== comp.family ||
      nextJapanMatchAcrossCompetitions.competition.season !== comp.season)
      ? formatCompetitionTitle(
          nextJapanMatchAcrossCompetitions.competition,
          nextJapanMatchAcrossCompetitions.competition.season,
        )
      : null;
  const leaderLabel = getLeaderLabel({
    poolStandings,
    seasonNotStarted,
    standings,
  });
  const seasonProgress = getSeasonProgress(matches, comp.totalRounds);
  const ingestedRoundCount = new Set(
    matches
      .map((match) => match.round)
      .filter((round): round is number => round !== null),
  ).size;
  const incompleteScheduleCoverage = hasIncompleteSchedule({
    ingestedRegularSeasonFixtureCount: matches.filter(
      (match) => match.round !== null,
    ).length,
    ingestedRoundCount,
    standingTeamCount: standings.length,
    totalRounds: comp.totalRounds,
  });
  const hasIncompleteScheduleCoverage = hasMissingScheduleData(
    incompleteScheduleCoverage,
  );
  const dateRange = formatDateRange(
    ...getSeasonDisplayDates(matches, comp.startDate, comp.endDate, hasIncompleteScheduleCoverage),
  );
  let reasons: Record<string, string> = {};
  if (family === "six-nations" && matches.some((match) => match.status === "scheduled")) {
    const seasonIndex = seasons.findIndex((entry) => entry.slug === comp.slug);
    const previousSeason = seasonIndex >= 0 ? seasons[seasonIndex + 1] : undefined;
    const [previous, rwc] = await Promise.allSettled([
      previousSeason ? listMatchesForCompetition(previousSeason.slug) : Promise.resolve([]),
      listMatchesForCompetition("rwc-2027"),
    ]);
    if (previous.status === "rejected" || rwc.status === "rejected") {
      console.error("[season-watch-guide] Failed to load watch reasons", {
        previous: previous.status === "rejected" ? previous.reason : undefined,
        rwc: rwc.status === "rejected" ? rwc.reason : undefined,
      });
    }
    reasons = getWatchReasons({
      matches,
      previousSeasonMatches: previous.status === "fulfilled" ? previous.value : [],
      rwcMatches: rwc.status === "fulfilled" ? rwc.value : [],
    });
  }
  const matchNotes = getSeasonMatchNotes(matches, broadcastsByMatch, reasons);
  const nextMatchJst = nextMatch
    ? formatMatchKickoffJst(nextMatch.kickoffAt, nextMatch.kickoffTimeTbd)
    : null;
  const breadcrumbJsonLd = {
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
        item: `${SITE_URL}/c/${competition}`,
        name: familyTitle,
        position: 2,
      },
      {
        "@type": "ListItem",
        item: pageUrl,
        name: competitionTitle,
        position: 3,
      },
    ],
  };
  const seasonFaqs = [
    {
      answer: `${competitionTitle}は${dateRange ?? "開催期間未定"}に開催されます。`,
      question: `${competitionTitle}はいつ開催されますか？`,
    },
    {
      answer: seasonBroadcastGuide.answer,
      question: `${familyTitle}はどこで見られますか？`,
    },
    {
      answer: nextMatchJst
        ? `次の試合は${nextMatchJst}（日本時間）です。`
        : "現在予定されている試合はありません。",
      question: `${familyTitle}の次の試合はいつですか（日本時間）？`,
    },
    {
      answer:
        !seasonNotStarted && hasStandings
          ? "このページ上部の順位表で最新順位を確認できます。"
          : "このシーズンの順位表はまだ確定していません。",
      question: `${familyTitle}の順位表はどこで見られますか？`,
    },
  ];
  const seasonFaqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: seasonFaqs.map((faq) => ({
      "@type": "Question",
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
      name: faq.question,
    })),
  };
  const teamPools =
    poolStandings.length > 0
      ? poolStandings
      : standings.length > 0
        ? [{ poolName: "", standings }]
        : [];
  function renderStandingsBlock(rows: StandingRow[], title?: string) {
    if (rows.length === 0) {
      return null;
    }

    const excerpt = selectStandingsExcerpt(rows, hasJapanInSeason);
    const shouldCollapse = excerpt.length > 0 && excerpt.length < rows.length;

    if (!shouldCollapse) {
      return (
        <StandingsTable
          accentColor={accentColor}
          compact
          standings={rows}
          title={title}
        />
      );
    }

    return (
      <div className="space-y-3">
        <StandingsTable
          accentColor={accentColor}
          compact
          standings={excerpt}
          title={title ?? "順位表"}
        />
        <details className="rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-soft)]">
          <summary className="cursor-pointer rounded-full border border-slate-200 px-4 py-2 text-center text-xs font-bold text-[var(--color-accent)] transition-colors hover:border-slate-300 hover:bg-slate-50">
            全順位表を見る
          </summary>
          <div className="mt-4 border-t border-slate-100 pt-4">
            <StandingsTable
              accentColor={accentColor}
              compact
              standings={rows}
              title={title}
            />
          </div>
        </details>
      </div>
    );
  }

  return (
    <TouchlineMotion page="season" className="bg-paper min-h-screen">
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd),
        }}
        type="application/ld+json"
      />
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(seasonFaqJsonLd),
        }}
        type="application/ld+json"
      />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 sm:gap-5 sm:px-6 sm:py-6 md:px-8">
        <header className="tl-season-band relative overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-ink-strong)]">
          <div className="relative min-h-40 overflow-hidden sm:min-h-44">
            <Image
              alt={formatFamilyName(family)}
              className="object-cover object-center"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1152px"
              src={getCompetitionHeroImage(family)}
            />
            <div
              aria-hidden
              className="tl-band-art absolute inset-0"
              style={{
                background:
                  "linear-gradient(100deg, rgb(23 25 31 / 0.92) 0%, rgb(23 25 31 / 0.78) 45%, rgb(23 25 31 / 0.45) 100%)",
              }}
            />
            <div className="relative z-10 flex min-h-40 flex-col justify-center px-5 py-5 sm:min-h-44 sm:px-6 sm:pr-72">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/75">
                {formatFamilyName(family)}
              </p>
              <h1 className="mt-2 max-w-3xl font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {formatCompetitionTitle(comp, comp.season)}
              </h1>
              {getCompetitionRetirementNotice(competition) && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80">{getCompetitionRetirementNotice(competition)}</p>
              )}
              {dateRange && (
                <p className="mt-3 text-sm font-medium text-white/80">
                  {dateRange}
                </p>
              )}
            </div>
          </div>
          {(leaderLabel || seasonProgress) && (
            <div className="relative z-10 grid divide-y divide-white/15 bg-[var(--color-ink-strong)] text-white sm:absolute sm:right-6 sm:top-4 sm:w-56 sm:bg-transparent">
              {leaderLabel && (
                <div className="px-5 py-2 sm:px-0 sm:py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
                    首位
                  </p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {leaderLabel}
                  </p>
                </div>
              )}
              {seasonProgress && (hubState === "pre" && nextMatch ? (
                <div className="px-5 py-2 sm:px-0 sm:py-3">
                  <p className="text-[10px] font-bold tracking-[0.18em] text-white/60">開幕戦</p>
                  <TrackedLink
                    analytics={{
                      cta_id: "hub_hero_opening_match",
                      cta_location: "hub_hero",
                      destination: "match",
                      match_id: nextMatch.id,
                    }}
                    className="inline-flex min-h-11 flex-col justify-center text-sm font-bold text-white underline underline-offset-4"
                    href={`/matches/${nextMatch.id}`}
                  >
                    <span>{getMatchLabel(nextMatch)}</span>
                    <span className="text-xs font-medium text-white/80">{nextMatchJst}</span>
                  </TrackedLink>
                </div>
              ) : (
                <div className="px-5 py-2 sm:px-0 sm:py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
                    進行
                  </p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {seasonProgress.completedRounds}節 / 全
                    {seasonProgress.totalRounds}節
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-white"
                      style={{
                        width: `${(seasonProgress.completedRounds / seasonProgress.totalRounds) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </header>

        {showWatchGuide && (
          <SeasonWatchGuide competitionSlug={competition} guide={seasonBroadcastGuide} season={season} />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <CompetitionCalendarLinks
            competitionSlug={competition}
            icalHref={competitionCalendarFeedUrl}
            season={season}
            webcalHref={getWebcalUrl(competitionCalendarFeedUrl)}
          />
          <TrackedLink
            analytics={{
              cta_id: "hub_hero_calendar",
              cta_location: "hub_hero",
              destination: "calendar",
              label: "今週の全試合を見る",
            }}
            className="inline-flex items-center px-1 text-sm font-semibold text-[var(--color-accent)] transition-colors hover:text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            href="/calendar"
          >
            今週の全試合を見る →
          </TrackedLink>
        </div>

        <SeasonSwitcher
          competition={competition}
          currentSeason={comp.season}
          seasons={seasons}
        />

        <nav
          aria-label="シーズンページ内ナビ"
          className="flex gap-5 overflow-x-auto border-b border-[var(--color-rule)] text-sm font-bold [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <a
            className="inline-flex min-h-11 shrink-0 items-center border-b-2 border-[var(--color-accent)] px-1 text-[var(--color-ink)]"
            href="#schedule"
          >
            日程・結果
          </a>
          {hasStandings && (
            <a
              className="inline-flex min-h-11 shrink-0 items-center px-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] lg:hidden"
              href="#standings"
            >
              {seasonNotStarted ? "参加チーム" : "順位"}
            </a>
          )}
          {showGuideSection && (
            <a
              className="inline-flex min-h-11 shrink-0 items-center px-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              href="#guide"
            >
              大会ガイド
            </a>
          )}
        </nav>

        <JapanMatchesBlock
          headToHeadHrefByMatchId={headToHeadHrefByMatchId}
          matches={matches}
          note={getJapanMatchesNote({
            competitionSlug: comp.slug,
            matches,
          })}
          seasonHref={`/c/${competition}/${season}`}
        />

        {family === "league-one" && (
          <p className="text-xs text-[var(--color-ink-muted)]">
            🌐 English match reviews available — select a match to read in
            English
          </p>
        )}

        <div
          className={
            hasStandings
              ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]"
              : undefined
          }
        >
          <section className="scroll-mt-4 space-y-4" id="schedule">
            {hasIncompleteScheduleCoverage && (
              <ScheduleCoverageNotice
                competitions={[
                  {
                    ...comp,
                    ...incompleteScheduleCoverage,
                    ingestedRoundCount,
                  },
                ]}
              />
            )}
            {matches.length === 0 ? (
              <div className="rounded-lg border border-[var(--color-rule)] bg-[#f8fafc] px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  {comp.seasonStatus === "not_held"
                    ? "この年度の大会は開催されません"
                    : "試合データを確認中です"}
                </p>
                <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                  {comp.seasonStatus === "not_held"
                    ? "この年度は開催されないため、試合情報はありません。"
                    : comp.seasonStatus === "held"
                      ? "試合情報を確認しています。公式日程をご確認ください。"
                      : "このシーズンの試合情報は確認できていません。"}
                </p>
                <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                  {comp.seasonStatus === "not_held" &&
                    comp.replacementCompetition && (
                      <Link
                        className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
                        href={`/c/${comp.replacementCompetition.family}/${comp.replacementCompetition.season}`}
                      >
                        {comp.replacementCompetition.nameJa ??
                          comp.replacementCompetition.name}{" "}
                        を見る
                      </Link>
                    )}
                  {comp.seasonStatus === "held" && (
                    <a
                      className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
                      href="https://www.world.rugby/competitions"
                      rel="noreferrer"
                      target="_blank"
                    >
                      公式日程を確認する
                    </a>
                  )}
                  <Link
                    className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
                    href={`/c/${competition}`}
                  >
                    他のシーズンを見る
                  </Link>
                  <span className="hidden text-[var(--color-ink-muted)] sm:inline">
                    ·
                  </span>
                  <Link
                    className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
                    href="/"
                  >
                    トップへ戻る
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <SeasonMatchGroups
                  contentStatusMap={contentStatusMap}
                  family={family}
                  groupedMatches={groupedMatches}
                  initialNow={new Date().toISOString()}
                  matchNotes={matchNotes}
                  roundHubBasePath={`/c/${competition}/${season}`}
                />
                <TrackedLink
                  analytics={{
                    cta_id: "hub_schedule_calendar",
                    cta_location: "hub_schedule",
                    destination: "calendar",
                    label: "他の大会も含めた今週の試合",
                  }}
                  className="inline-flex rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[var(--color-accent)] transition-colors hover:border-[var(--color-accent)] hover:bg-slate-50"
                  href="/calendar"
                >
                  他の大会も含めた今週の試合 →
                </TrackedLink>
                {hasAnyContent && PREMIUM_SALES_ENABLED && <PremiumUpsellBanner />}
              </>
            )}
          </section>

          {hasStandings && (
            <section
              className="scroll-mt-4 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto"
              id="standings"
            >
              {seasonNotStarted ? (
                <>
                  <h2 className="font-heading text-2xl font-extrabold text-[var(--color-ink)]">
                    参加チーム
                  </h2>
                  <PoolTeamGrid
                    ariaLabel="参加チーム"
                    poolStandings={teamPools}
                  />
                </>
              ) : poolStandings.length > 0 ? (
                poolStandings.map((pool) => (
                  <div key={pool.poolName}>
                    {renderStandingsBlock(
                      pool.standings,
                      formatPoolName(pool.poolName),
                    )}
                  </div>
                ))
              ) : (
                renderStandingsBlock(standings)
              )}
              {!seasonNotStarted && (
                <Link
                  className="inline-flex rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[var(--color-accent)] transition-colors hover:border-[var(--color-accent)] hover:bg-slate-50"
                  href={`/c/${competition}/${season}/standings`}
                >
                  順位表をすべて見る →
                </Link>
              )}
            </section>
          )}
        </div>

        <SeasonSummaryBand
          competition={competition}
          latestReviewMatch={latestReviewMatch}
          nextJapanCompetitionLabel={nextJapanCompetitionLabel}
          nextJapanMatch={hasJapanInSeason ? nextJapanMatch : null}
          nextMatch={nextMatch}
          season={season}
        />

        <IosAppCta surface="hub" />

        <NewsletterSignup source="competition" />

        {showGuideSection && (
          <div
            className="rounded-[var(--radius-md)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6"
            id="guide"
          >
            {!showWatchGuide && (
              <section aria-labelledby="season-broadcast-guide-heading">
                <h2
                  className="font-heading text-2xl font-extrabold text-[var(--color-ink)]"
                  id="season-broadcast-guide-heading"
                >
                  日本での視聴方法
                </h2>
                <p className="mt-2 text-sm leading-7 text-[var(--color-ink-muted)]">
                  {seasonBroadcastGuide.answer}
                  {seasonBroadcastGuide.services.length === 0 &&
                    guide?.sourceUrl && (
                      <>
                        {" "}
                        <a
                          className="text-[var(--color-accent)] underline underline-offset-4"
                          href={guide.sourceUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          大会公式サイト
                        </a>
                      </>
                    )}
                </p>
              </section>
            )}
            <CompetitionViewingGuide
              broadcastServices={seasonBroadcastGuide.services}
              hideBroadcastServices={showWatchGuide}
              markdown={guide?.guideJa ?? null}
              sourceUrl={guide?.sourceUrl ?? null}
              verifiedAt={guide?.verifiedAt ?? null}
            />
          </div>
        )}
      </div>
    </TouchlineMotion>
  );
}
