import Link from "next/link";
import { notFound } from "next/navigation";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { DayHeading } from "@/components/day-heading";
import { FixtureDays } from "@/components/fixture-days";
import { MatchBand } from "@/components/match-band";
import { RoundStrip } from "@/components/round-strip";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { TouchlineMotion } from "@/components/touchline-motion";
import { UserStateProvider } from "@/components/user-state-provider";
import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";
import { getCompetitionBySlug } from "@/lib/db/queries/competitions";
import { getContentStatusForMatches } from "@/lib/db/queries/match-content";
import { getScoringEventsForMatches } from "@/lib/db/queries/match-events";
import {
  getRoundMatches,
  listMatchesForCompetition,
  listPrerenderRoundHubParams,
} from "@/lib/db/queries/matches";
import {
  formatCompetitionTitle,
  formatFamilyName,
} from "@/lib/format/competition";
import { formatShortJstDate } from "@/lib/format/kickoff";
import { groupMatchesByDay } from "@/lib/format/match-groups";
import { getResultHeadline } from "@/lib/format/result-headline";
import { formatRoundLabel } from "@/lib/format/round-label";
import { getCompetitionHubState } from "@/lib/format/season-summary";
import { SITE_URL } from "@/lib/site";

import type { MatchListItem } from "@/lib/db/queries/matches";
import type { Metadata } from "next";

const PILL_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

type Props = {
  params: Promise<{ competition: string; round: string; season: string }>;
};

export const revalidate = 3600;

export async function generateStaticParams() {
  const roundHubs = await listPrerenderRoundHubParams();

  return roundHubs.map((hub) => ({
    competition: hub.competition,
    round: String(hub.round),
    season: hub.season,
  }));
}

/** 例: 12月26日〜27日、2月28日〜3月1日 */
function formatDayRange(firstKickoffAt: string, lastKickoffAt: string): string {
  const [firstMonth, firstDay] = formatShortJstDate(firstKickoffAt).split("/");
  const [lastMonth, lastDay] = formatShortJstDate(lastKickoffAt).split("/");
  const first = `${firstMonth}月${firstDay}日`;

  if (firstMonth !== lastMonth) return `${first}〜${lastMonth}月${lastDay}日`;

  return firstDay === lastDay ? first : `${first}〜${lastDay}日`;
}

function parseRoundParam(value: string): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }

  const round = Number(value);

  return Number.isSafeInteger(round) ? round : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competition, round, season } = await params;
  const roundNumber = parseRoundParam(round);
  const comp = await getCompetitionBySlug(`${competition}-${season}`);

  if (!comp || roundNumber === null) {
    return { title: "Tryline" };
  }

  const competitionTitle = formatCompetitionTitle(comp, comp.season);
  const roundLabel = formatRoundLabel(roundNumber, comp.family);
  const matches = await getRoundMatches(competition, season, roundNumber);
  const matchSummary = matches
    .slice(0, 3)
    .map((match) => `${match.homeTeam.name} 対 ${match.awayTeam.name}`)
    .join("、");
  const description = `${competitionTitle} ${roundLabel}の全試合の結果・スコア・日本語レビュー。${matchSummary}。`;
  const url = `${SITE_URL}/c/${competition}/${season}/round/${roundNumber}`;

  return {
    alternates: { canonical: url },
    description,
    openGraph: {
      description,
      images: [{ height: 630, url: `${SITE_URL}/og-image.png`, width: 1200 }],
      locale: "ja_JP",
      title: `${competitionTitle} ${roundLabel} | Tryline`,
      type: "website",
      url,
    },
    title: {
      absolute: `${competitionTitle} ${roundLabel} 結果・日程 | Tryline`,
    },
  };
}

export default async function RoundHubPage({ params }: Props) {
  const { competition, round, season } = await params;
  const roundNumber = parseRoundParam(round);

  if (roundNumber === null) {
    notFound();
  }

  const comp = await getCompetitionBySlug(`${competition}-${season}`);

  if (!comp) {
    notFound();
  }

  const seasonMatches = await listMatchesForCompetition(
    `${competition}-${season}`,
  );
  const matchesByRound = new Map<number, MatchListItem[]>();

  for (const match of seasonMatches) {
    if (match.round !== null) {
      matchesByRound.set(match.round, [
        ...(matchesByRound.get(match.round) ?? []),
        match,
      ]);
    }
  }

  const matches = matchesByRound.get(roundNumber) ?? [];

  if (matches.length === 0) {
    notFound();
  }

  const matchIds = matches.map((match) => match.id);
  const [contentStatusMap, scoringEvents] = await Promise.all([
    getContentStatusForMatches(matchIds),
    getScoringEventsForMatches(matchIds),
  ]);
  const competitionTitle = formatCompetitionTitle(comp, comp.season);
  const roundLabel = formatRoundLabel(roundNumber, comp.family);
  const seasonHref = `/c/${competition}/${season}`;
  const pageUrl = `${SITE_URL}${seasonHref}/round/${roundNumber}`;
  const rounds = [...matchesByRound.keys()].sort((left, right) => left - right);
  const nextRound = rounds[rounds.indexOf(roundNumber) + 1] ?? null;
  const nextRoundLabel =
    nextRound === null ? null : formatRoundLabel(nextRound, comp.family);
  const nextMatches =
    nextRound === null ? [] : (matchesByRound.get(nextRound) ?? []);
  const showNextMatches = nextMatches.some(
    ({ status }) => status === "scheduled",
  );
  const days = groupMatchesByDay(matches);
  const dateRange = formatDayRange(
    days[0]![0]!.kickoffAt,
    days.at(-1)![0]!.kickoffAt,
  );
  const canSubscribe =
    getCompetitionHubState(seasonMatches) !== "post" &&
    !isRetiredCompetitionFamily(comp.family);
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
        name: formatFamilyName(comp.family),
        position: 2,
      },
      {
        "@type": "ListItem",
        item: `${SITE_URL}/c/${competition}/${season}`,
        name: competitionTitle,
        position: 3,
      },
      {
        "@type": "ListItem",
        item: pageUrl,
        name: roundLabel,
        position: 4,
      },
    ],
  };

  return (
    <UserStateProvider>
      <TouchlineMotion page="round" className="bg-paper min-h-screen">
        <script
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbJsonLd),
          }}
          type="application/ld+json"
        />
        <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6 md:px-8">
          <header>
            <div className="flex flex-wrap gap-x-4 border-b border-t-[3px] border-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-[13px] font-bold [border-top-style:double]">
              <Link
                className="underline underline-offset-4 hover:text-[var(--color-accent)]"
                href={seasonHref}
              >
                {competitionTitle}
              </Link>
              <p>{dateRange}</p>
              <p>{matches.length}試合</p>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <h1 className="font-heading text-[38px] font-extrabold leading-tight sm:text-[58px]">
                {roundLabel}
              </h1>
              {matches.some(({ status }) => status === "finished") && (
                <SpoilerGuardToggle
                  className="shrink-0 border-[var(--color-ink)]"
                  location="competition_round"
                />
              )}
            </div>
          </header>

          {rounds.length > 1 && (
            <RoundStrip
              items={rounds.map((value) => {
                const roundMatches = matchesByRound.get(value)!;

                return {
                  date: formatShortJstDate(roundMatches[0]!.kickoffAt),
                  href: `${seasonHref}/round/${value}`,
                  isCurrent: value === roundNumber,
                  isDone: roundMatches.every(
                    ({ status }) => status === "finished",
                  ),
                  label: formatRoundLabel(value, comp.family),
                };
              })}
            />
          )}

          <section aria-label={`${roundLabel}の試合一覧`}>
            {days.map((dayMatches) => (
              <div className="mt-5" key={dayMatches[0]!.id}>
                <DayHeading
                  as="h2"
                  count={dayMatches.length}
                  kickoffAt={dayMatches[0]!.kickoffAt}
                />
                <div className="grid gap-3 pt-1 sm:grid-cols-2 sm:gap-4">
                  {dayMatches.map((match) => (
                    <MatchBand
                      contentStatus={contentStatusMap[match.id]}
                      headline={
                        match.status === "finished"
                          ? getResultHeadline(match, scoringEvents[match.id])
                          : null
                      }
                      key={match.id}
                      location="competition_round"
                      match={match}
                    />
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section
            aria-label="ほかの節とシーズン"
            className="mt-10 border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]"
          >
            {showNextMatches && (
              <>
                <h2 className="font-heading text-2xl font-extrabold">
                  次は{nextRoundLabel}
                </h2>
                <FixtureDays matches={nextMatches} />
              </>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {canSubscribe && (
                <CalendarSubscribe
                  button
                  location="round_hub"
                  subscription={{
                    feed: `${competition}-${season}`,
                    subject: competitionTitle,
                  }}
                />
              )}
              {nextRound !== null && (
                <Link
                  className={PILL_CLASS}
                  href={`${seasonHref}/round/${nextRound}`}
                >
                  {nextRoundLabel}のページ
                </Link>
              )}
              <Link className={PILL_CLASS} href={seasonHref}>
                シーズンの全日程
              </Link>
            </div>
          </section>
        </div>
      </TouchlineMotion>
    </UserStateProvider>
  );
}
