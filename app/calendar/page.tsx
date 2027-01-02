import Link from "next/link";

import {
  CalendarMatchMarks,
  CalendarMatchRow,
  CalendarPoster,
} from "@/components/calendar/calendar-match";
import { EmptyWeekMessage } from "@/components/calendar/empty-week-message";
import { WeekSchedule } from "@/components/calendar/week-schedule";
import { CalendarSubscribePicker } from "@/components/calendar-subscribe";
import { IosAppCta } from "@/components/ios-app-cta";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { ScheduleCoverageNotice } from "@/components/schedule-coverage-notice";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { TouchlineMotion } from "@/components/touchline-motion";
import { TrackedLink } from "@/components/tracked-link";
import {
  getTeamSubscription,
  LEAGUE_ONE_TEAM_SLUGS,
} from "@/lib/calendar/subscribe";
import { listCompetitionScheduleCoverage } from "@/lib/db/queries/competitions";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import {
  getMatchesInRange,
  getNextUpcomingMatch,
} from "@/lib/db/queries/matches";
import { getStandingPositionLookupForCompetitions } from "@/lib/db/queries/standings";
import { selectCalendarFocusMatchId } from "@/lib/format/calendar-focus";
import {
  formatCompetitionTitle,
  formatFamilyShortName,
} from "@/lib/format/competition";
import { formatKickoffJstDate } from "@/lib/format/kickoff";
import { getTeamKitOrNull } from "@/lib/format/team-kit";
import {
  addJstDays,
  formatJstWeekRangeLabel,
  formatJstWeekTitle,
  getCurrentJstWeekRangeUtc,
  getCurrentJstWeekStartDate,
  getJstWeekRangeUtc,
  resolveJstWeekStartDate,
} from "@/lib/format/week";
import { createCalendarOgImage } from "@/lib/seo/og-image";
import { SITE_URL } from "@/lib/site";

import type { Metadata } from "next";

export const revalidate = 1800;

const CALENDAR_TITLE =
  "今週のラグビー日程・放送予定｜日本代表・リーグワン・海外（日本時間）";
const CALENDAR_DESCRIPTION =
  "今週のラグビーの試合を、日本時間のキックオフ時刻と視聴方法つきで一覧にしています。日本代表・リーグワン・シックス・ネーションズなど。自分のカレンダーへの自動登録もできます。";

const LEAGUE_ONE_SUBSCRIPTIONS = LEAGUE_ONE_TEAM_SLUGS.map((slug) =>
  getTeamSubscription({ name: getTeamKitOrNull(slug)?.label ?? slug, slug }),
);

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";
const ACTION_CLASS = `inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-[var(--color-ink)] px-3.5 py-2 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] ${FOCUS_CLASS}`;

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

function toJstDate(iso: string): string {
  return formatKickoffJstDate(iso).slice(0, 10);
}

/** 放送データが取れなくても、日程は必ず見せる。 */
async function getBroadcastNames(
  matchIds: string[],
): Promise<Map<string, string>> {
  try {
    const broadcasts = await getMatchBroadcastsForMatches(matchIds);

    return new Map(
      [...broadcasts].map(([matchId, services]) => [
        matchId,
        [
          ...new Set(
            [...services]
              .sort((left, right) => left.displayOrder - right.displayOrder)
              .map(({ serviceName }) => serviceName),
          ),
        ].join("・"),
      ]),
    );
  } catch (error) {
    console.error("[calendar] broadcasts failed", error);
    return new Map();
  }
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
  const now = Date.now();
  const [matches, incompleteCompetitions] = await Promise.all([
    getMatchesInRange(range.startUtcIso, range.endUtcIso),
    listCompetitionScheduleCoverage(),
  ]);
  const nextMatch = matches.length === 0 ? await getNextUpcomingMatch() : null;
  const competitionIds = matches
    .map((match) => match.competition.id)
    .filter((id): id is string => Boolean(id));
  const openMatchIds = (nextMatch ? [nextMatch] : matches)
    .filter(({ status }) => status === "scheduled" || status === "in_progress")
    .map(({ id }) => id);
  const [standingPositions, broadcastNames] = await Promise.all([
    getStandingPositionLookupForCompetitions(competitionIds),
    getBroadcastNames(openMatchIds),
  ]);
  const futureMatches = matches.filter(
    ({ kickoffAt, status }) =>
      status === "scheduled" && Date.parse(kickoffAt) > now,
  );
  const focusMatchId = selectCalendarFocusMatchId(matches, standingPositions);
  // 順位で選べない週や、選んだ試合が終わった後は、ホームと同じく次の試合を出す。
  const posterMatchId = (
    futureMatches.find(({ id }) => id === focusMatchId) ?? futureMatches[0]
  )?.id;
  const competitionsInWeek = [
    ...new Map(
      matches.map(({ competition }) => [
        `${competition.family}:${competition.season}`,
        competition,
      ]),
    ).values(),
  ];
  const hasSeveralCompetitions =
    new Set(competitionsInWeek.map(({ family }) => family)).size > 1;
  // 放送局が全試合で同じなら 1 行にまとめ、違えば試合ごとに出す。
  const openNames = openMatchIds.map((id) => broadcastNames.get(id) ?? null);
  const sharedBroadcasts = openNames.every((names) => names === openNames[0])
    ? (openNames[0] ?? null)
    : null;
  const currentWeek = getCurrentJstWeekStartDate(new Date(now));
  const isCurrentWeek = range.weekStartJst === currentWeek;
  const weekLinks = [
    { days: -7, label: "← 前の週" },
    { days: 7, label: "次の週 →" },
  ].map(({ days, label }) => {
    const week = addJstDays(range.weekStartJst, days);

    return {
      href:
        resolveJstWeekStartDate(week) === week ? getCalendarHref(week) : null,
      label,
    };
  });
  const today = toJstDate(new Date(now).toISOString());
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addJstDays(range.weekStartJst, index);

    return {
      date,
      isToday: date === today,
      matches: matches
        .filter((match) => toJstDate(match.kickoffAt) === date)
        .map((match) => {
          const names = broadcastNames.get(match.id) ?? null;

          return {
            competition: formatFamilyShortName(match.competition.family),
            id: match.id,
            marks: <CalendarMatchMarks match={match} />,
            row:
              match.id === posterMatchId ? (
                <CalendarPoster
                  broadcasts={names}
                  className="mb-1 md:col-start-1 md:row-span-4 md:mt-1.5"
                  label="注目の試合"
                  match={match}
                  now={now}
                />
              ) : (
                <CalendarMatchRow
                  broadcasts={sharedBroadcasts ? null : names}
                  label={
                    hasSeveralCompetitions
                      ? formatFamilyShortName(match.competition.family)
                      : null
                  }
                  match={match}
                />
              ),
          };
        }),
      weekday: "月火水木金土日"[index]!,
    };
  });
  const incompleteCompetitionsOutsideSelectedWeek =
    incompleteCompetitions.filter(
      (competition) =>
        !matches.some((match) => match.competition.slug === competition.slug),
    );

  return (
    <TouchlineMotion className="bg-paper min-h-screen" page="calendar">
      <div className="mx-auto w-full max-w-[1088px] px-3 pb-16 pt-5 text-[var(--color-ink)] sm:px-6 sm:pt-7">
        <nav aria-label="パンくずリスト" className="mb-3">
          <ol className="flex items-center gap-1 text-xs text-[var(--color-ink-muted)]">
            <li>
              <Link
                className={`transition-colors hover:text-[var(--color-ink)] ${FOCUS_CLASS}`}
                href="/"
              >
                Tryline
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>カレンダー</li>
          </ol>
        </nav>

        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-t-[3px] border-b-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-xs font-semibold [border-top-style:double]">
          <span>カレンダー</span>
          <span>時刻はすべて日本時間</span>
        </div>

        <h1 className="font-heading text-4xl font-extrabold leading-snug sm:text-[44px]">
          {formatJstWeekTitle(range.weekStartJst, new Date(now))}
        </h1>
        <p className="mb-3 flex flex-wrap items-baseline gap-x-2.5 text-[15px] font-bold text-[var(--color-brass)]">
          <span className="font-number text-2xl text-[var(--color-ink)]">
            {[range.weekStartJst, range.weekEndJst]
              .map((date) => date.slice(5).split("-").map(Number).join("/"))
              .join(" – ")}
          </span>
          {matches.length > 0 ? `${matches.length}試合` : "試合なし"}
        </p>

        <WeekSchedule days={days} key={range.weekStartJst}>
          <nav
            aria-label="週の移動"
            className="mt-2.5 grid grid-cols-3 items-center"
          >
            {weekLinks.map(({ href, label }, index) =>
              href ? (
                <Link
                  className={`${ACTION_CLASS} row-start-1 ${index === 0 ? "col-start-1 justify-self-start" : "col-start-3 justify-self-end"}`}
                  href={href}
                  key={label}
                >
                  {label}
                </Link>
              ) : null,
            )}
            {!isCurrentWeek && (
              <Link
                className={`${ACTION_CLASS} col-start-2 row-start-1 justify-self-center`}
                href="/calendar"
              >
                今週へ
              </Link>
            )}
          </nav>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              className={`inline-flex min-h-11 items-center rounded-full bg-[var(--color-accent)] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--color-ink)] ${FOCUS_CLASS}`}
              href="#subscribe"
            >
              カレンダーに追加
            </a>
            {matches.some(({ status }) => status === "finished") && (
              <SpoilerGuardToggle location="calendar" />
            )}
          </div>
          {matches.length === 0 && (
            <EmptyWeekMessage
              broadcasts={
                nextMatch ? (broadcastNames.get(nextMatch.id) ?? null) : null
              }
              isCurrentWeek={isCurrentWeek}
              nextMatch={nextMatch}
              now={now}
            />
          )}
          {matches.length > 0 && sharedBroadcasts && (
            <p className="mt-3 text-[13px] leading-6 text-[var(--color-ink-muted)]">
              放送・配信は{openMatchIds.length > 1 ? "どの試合も" : ""}{" "}
              {sharedBroadcasts} です。
            </p>
          )}
        </WeekSchedule>

        {competitionsInWeek.length > 0 && (
          <div className="mt-8 border-t border-[var(--color-ink)] pt-3">
            <p className="text-sm font-bold">大会別に見る</p>
            <div className="flex flex-wrap gap-x-5">
              {competitionsInWeek.map((competition) => (
                <TrackedLink
                  analytics={{
                    cta_id: "calendar_competition_list",
                    cta_location: "calendar_schedule_footer",
                    destination: "competition_hub",
                    label: formatCompetitionTitle(
                      competition,
                      competition.season,
                    ),
                  }}
                  className={`inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] hover:underline ${FOCUS_CLASS}`}
                  href={`/c/${competition.family}/${competition.season}`}
                  key={`${competition.family}:${competition.season}`}
                >
                  {formatCompetitionTitle(competition, competition.season)}
                  <span aria-hidden className="ml-1">
                    →
                  </span>
                </TrackedLink>
              ))}
            </div>
          </div>
        )}
        <div className="mt-6 empty:hidden">
          <ScheduleCoverageNotice
            competitions={incompleteCompetitionsOutsideSelectedWeek}
          />
        </div>

        <div className="mt-10">
          <CalendarSubscribePicker teams={LEAGUE_ONE_SUBSCRIPTIONS} />
        </div>
        <div className="tl-calendar-follow mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
          <NewsletterSignup source="calendar" />
          <IosAppCta surface="calendar" />
        </div>
      </div>
    </TouchlineMotion>
  );
}
