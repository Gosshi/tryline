import Link from "next/link";

import { EmptyWeekMessage } from "@/components/calendar/empty-week-message";
import { WeekSchedule } from "@/components/calendar/week-schedule";
import { CalendarSubscribePicker } from "@/components/calendar-subscribe";
import { IosAppCta } from "@/components/ios-app-cta";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { ScheduleCoverageNotice } from "@/components/schedule-coverage-notice";
import { TouchlineMotion } from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
import {
  getTeamSubscription,
  LEAGUE_ONE_TEAM_SLUGS,
} from "@/lib/calendar/subscribe";
import { listCompetitionScheduleCoverage } from "@/lib/db/queries/competitions";
import {
  getMatchesInRange,
  getNextUpcomingMatch,
} from "@/lib/db/queries/matches";
import { getStandingPositionLookupForCompetitions } from "@/lib/db/queries/standings";
import { selectCalendarFocusMatchId } from "@/lib/format/calendar-focus";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { getTeamKitOrNull } from "@/lib/format/team-kit";
import {
  addJstDays,
  formatJstWeekRangeLabel,
  getCurrentJstWeekRangeUtc,
  getJstWeekRangeUtc,
} from "@/lib/format/week";
import { createCalendarOgImage } from "@/lib/seo/og-image";
import { SITE_URL } from "@/lib/site";

import type { CalendarMatch } from "@/lib/db/queries/matches";
import type { Metadata } from "next";

export const revalidate = 1800;

const CALENDAR_TITLE =
  "今週のラグビー日程・放送予定｜日本代表・リーグワン・海外（日本時間）";
const CALENDAR_DESCRIPTION =
  "今週のラグビーの試合を、日本時間のキックオフ時刻と視聴方法つきで一覧にしています。日本代表・リーグワン・シックス・ネーションズなど。自分のカレンダーへの自動登録もできます。";

const LEAGUE_ONE_SUBSCRIPTIONS = LEAGUE_ONE_TEAM_SLUGS.map((slug) =>
  getTeamSubscription({ name: getTeamKitOrNull(slug)?.label ?? slug, slug }),
);

type CalendarSearchParams = {
  week?: string | string[];
};

type CalendarPageProps = {
  searchParams?: Promise<CalendarSearchParams>;
};

async function resolveSearchParams(
  searchParams?: CalendarPageProps["searchParams"],
): Promise<CalendarSearchParams> {
  return searchParams ? await searchParams : {};
}

function getWeekParam(searchParams: CalendarSearchParams): string | null {
  const week = searchParams.week;

  if (Array.isArray(week)) {
    return week[0] ?? null;
  }

  return week ?? null;
}

function getCalendarHref(weekStartJst: string): string {
  const currentWeek = getCurrentJstWeekRangeUtc().weekStartJst;

  return weekStartJst === currentWeek
    ? "/calendar"
    : "/calendar?week=" + weekStartJst;
}

export async function generateMetadata({
  searchParams,
}: CalendarPageProps): Promise<Metadata> {
  const params = await resolveSearchParams(searchParams);
  const weekParam = getWeekParam(params);
  const hasWeekParam = Boolean(weekParam);
  const range = weekParam
    ? getJstWeekRangeUtc(weekParam)
    : getCurrentJstWeekRangeUtc();
  const matches = await getMatchesInRange(range.startUtcIso, range.endUtcIso);
  const competitionIds = matches
    .map((match) => match.competition.id ?? match.competition.slug)
    .filter(Boolean);
  const standingPositions =
    await getStandingPositionLookupForCompetitions(competitionIds);
  const focusMatchId = selectCalendarFocusMatchId(matches, standingPositions);
  const focusMatch =
    focusMatchId !== null
      ? matches.find((match) => match.id === focusMatchId)
      : undefined;
  const competitionCount = new Set(competitionIds).size;

  return {
    alternates: { canonical: SITE_URL + "/calendar" },
    description: CALENDAR_DESCRIPTION,
    openGraph: {
      description: CALENDAR_DESCRIPTION,
      images: [
        createCalendarOgImage({
          competitionCount,
          focusAway: focusMatch?.awayTeam.name,
          focusCompetition: focusMatch
            ? formatCompetitionTitle(
                focusMatch.competition,
                focusMatch.competition.season,
              )
            : undefined,
          focusHome: focusMatch?.homeTeam.name,
          focusKickoffAt: focusMatch?.kickoffAt,
          focusKickoffTimeTbd: focusMatch?.kickoffTimeTbd,
          matchCount: matches.length,
          weekLabel: formatJstWeekRangeLabel(range.weekStartJst),
        }),
      ],
      title: `${CALENDAR_TITLE} | Tryline`,
      type: "website",
      url: `${SITE_URL}/calendar`,
    },
    robots: hasWeekParam ? { follow: true, index: false } : undefined,
    title: CALENDAR_TITLE,
  };
}

export default async function CalendarPage({
  searchParams,
}: CalendarPageProps) {
  const params = await resolveSearchParams(searchParams);
  const weekParam = getWeekParam(params);
  const range = weekParam
    ? getJstWeekRangeUtc(weekParam)
    : getCurrentJstWeekRangeUtc();
  const [matches, incompleteCompetitions] =
    await Promise.all([
      getMatchesInRange(range.startUtcIso, range.endUtcIso),
      listCompetitionScheduleCoverage(),
    ]);
  const nextMatch = matches.length === 0 ? await getNextUpcomingMatch() : null;
  const competitionIds = matches
    .map((match) => match.competition.id)
    .filter((id): id is string => Boolean(id));
  const standingPositions =
    await getStandingPositionLookupForCompetitions(competitionIds);
  const focusMatchId = selectCalendarFocusMatchId(matches, standingPositions);
  const competitionsInWeek = Array.from(
    matches.reduce((competitions, match) => {
      const key = `${match.competition.family}:${match.competition.season}`;
      if (!competitions.has(key)) {
        competitions.set(key, match.competition);
      }

      return competitions;
    }, new Map<string, CalendarMatch["competition"]>()),
  ).map(([, competition]) => competition);
  const previousWeek = addJstDays(range.weekStartJst, -7);
  const nextWeek = addJstDays(range.weekStartJst, 7);
  const incompleteCompetitionsOutsideSelectedWeek =
    incompleteCompetitions.filter(
      (competition) =>
        !matches.some((match) => match.competition.slug === competition.slug),
    );

  return (
    <TouchlineMotion page="calendar" className="tl-calendar bg-paper min-h-screen">
      <section className="tl-calendar-header">
        <div className="tl-calendar-band tl-season-band relative overflow-hidden">
          <span
            className="tl-band-art pointer-events-none absolute inset-0"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8">
            <nav className="mb-4 text-xs text-[var(--color-ink-muted)]">
              <Link className="hover:text-[var(--color-ink)]" href="/">
                ホーム
              </Link>
              <span className="mx-2">/</span>
              <span>今週の試合</span>
            </nav>
            <div className="tl-calendar-heading">
              <div className="tl-calendar-title">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
                  Weekly Match Calendar
                </p>
                <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--color-ink)] sm:text-4xl">
                  今週の試合カレンダー
                </h1>
              </div>
              <div className="tl-calendar-week">
                <p className="mt-2 font-number text-lg font-semibold text-[var(--color-ink)]">
                  {formatJstWeekRangeLabel(range.weekStartJst)}
                </p>
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  aria-label="週の移動とカレンダー登録"
                >
                  <Link
                    className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                    href={getCalendarHref(previousWeek)}
                  >
                    前週
                  </Link>
                  <Link
                    className="tl-calendar-current inline-flex min-h-11 items-center rounded-full bg-[var(--color-ink)] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--color-accent)]"
                    href="/calendar"
                  >
                    今週
                  </Link>
                  <Link
                    className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                    href={getCalendarHref(nextWeek)}
                  >
                    翌週
                  </Link>
                  <a
                    className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                    href="#subscribe"
                  >
                    カレンダーに追加
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
        {competitionsInWeek.length > 0 && (
          <div className="tl-calendar-competitions mx-auto max-w-6xl px-4 py-3 sm:px-6 md:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-ink-muted)]">
              大会別に見る
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {competitionsInWeek.map((competition) => (
                <TrackedLink
                  analytics={{
                    cta_id: "calendar_competition_list",
                    cta_location: "calendar_header",
                    destination: "competition_hub",
                    label: formatCompetitionTitle(
                      competition,
                      competition.season,
                    ),
                  }}
                  className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 py-1.5 text-xs font-bold text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                  href={`/c/${competition.family}/${competition.season}`}
                  key={`${competition.family}:${competition.season}`}
                >
                  {formatCompetitionTitle(competition, competition.season)}
                </TrackedLink>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="tl-calendar-schedule mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8">
        <ScheduleCoverageNotice
          competitions={incompleteCompetitionsOutsideSelectedWeek}
        />
        <WeekSchedule
          emptyMessage={<EmptyWeekMessage nextMatch={nextMatch} />}
          highlightMatchId={focusMatchId}
          matches={matches}
        />
      </section>

      <section className="tl-calendar-follow mx-auto max-w-6xl px-4 pb-10 sm:px-6 md:px-8">
        <CalendarSubscribePicker teams={LEAGUE_ONE_SUBSCRIPTIONS} />
        <p className="mt-6 max-w-2xl text-sm leading-6 text-[var(--color-ink-muted)]">
          月曜 00:00 JST から翌月曜 00:00 JST
          までの試合を、全大会横断で曜日ごとにまとめています。レビュー・プレビューが公開済みの試合にはバッジが付きます。
        </p>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <NewsletterSignup source="calendar" />
          <IosAppCta surface="calendar" />
        </div>
      </section>
    </TouchlineMotion>
  );
}
