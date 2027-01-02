import Link from "next/link";
import { notFound } from "next/navigation";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { FavoriteTeamFollowButton } from "@/components/favorite-team-follow-button";
import { KickoffCountdown } from "@/components/kickoff-countdown";
import { NextMatchBroadcasts } from "@/components/next-match-broadcasts";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { TeamIcon } from "@/components/team-icon";
import {
  TeamFixtures,
  TeamResults,
  type TeamPageOpponent,
  type TeamResult,
} from "@/components/team-matches";
import { TeamNumbers } from "@/components/team-numbers";
import { TeamPitch } from "@/components/team-pitch";
import { TeamPlayersSection } from "@/components/team-players-section";
import { TouchlineMotion } from "@/components/touchline-motion";
import { getUser, getUserProfile } from "@/lib/auth/server";
import { getTeamSubscription, JAPAN_TEAM_SLUG } from "@/lib/calendar/subscribe";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getContentStatusMap } from "@/lib/db/queries/match-content";
import { getPlayersByTeamSlug } from "@/lib/db/queries/players";
import { getTeamStatsDataBySlug } from "@/lib/db/queries/team-stats";
import { getTeamPageDataBySlug } from "@/lib/db/queries/teams";
import { formatCompetitionTitle } from "@/lib/format/competition";
import {
  formatKickoffJstDate,
  formatKickoffPoster,
  getCountdownLabel,
} from "@/lib/format/kickoff";
import { getTeamDisplayName } from "@/lib/format/team";
import { resolveTeamKit } from "@/lib/format/team-kit";
import { measureTitle } from "@/lib/format/title-units";
import { SITE_URL } from "@/lib/site";

import type { TeamMatchItem } from "@/lib/db/queries/teams";
import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  params: Promise<{ slug: string }>;
};

export const revalidate = 60;

function toPageTeam(team: {
  name: string;
  nameJa?: string | null;
  shortCode: string | null;
  slug: string;
}): TeamPageOpponent {
  return {
    name: getTeamDisplayName(team),
    shortCode: team.shortCode ?? team.name.slice(0, 3).toUpperCase(),
    slug: team.slug,
  };
}

function getOpponent(match: TeamMatchItem, teamSlug: string): TeamPageOpponent {
  return toPageTeam(
    match.homeTeam.slug === teamSlug ? match.awayTeam : match.homeTeam,
  );
}

function buildResults(
  matches: TeamMatchItem[],
  teamSlug: string,
  contentStatusMap: Map<string, { hasRecap: boolean }>,
): TeamResult[] {
  return matches.flatMap((match) => {
    if (match.homeScore === null || match.awayScore === null) return [];
    const isHome = match.homeTeam.slug === teamSlug;

    return {
      hasRecap: contentStatusMap.get(match.id)?.hasRecap ?? false,
      id: match.id,
      kickoffAt: match.kickoffAt,
      opponent: getOpponent(match, teamSlug),
      opponentScore: isHome ? match.awayScore : match.homeScore,
      teamScore: isHome ? match.homeScore : match.awayScore,
    };
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getTeamPageDataBySlug(slug);

  if (!data) {
    return { title: "Tryline" };
  }

  return {
    alternates: {
      canonical: `${SITE_URL}/teams/${data.team.slug}`,
    },
    description: `${data.team.nameJa ?? data.team.name}の次戦・直近の試合結果・日程を掲載。日本語レビューも。`,
    title: `${data.team.nameJa ?? data.team.name} 次戦・日程・結果`,
  };
}

export default async function TeamPage({ params }: Props) {
  const { slug } = await params;
  const user = await getUser();
  const [data, stats, players, profile] = await Promise.all([
    getTeamPageDataBySlug(slug),
    getTeamStatsDataBySlug(slug).catch(() => null),
    getPlayersByTeamSlug(slug),
    user ? getUserProfile(user.id) : null,
  ]);

  if (!data) {
    notFound();
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const upcomingMatches = data.upcomingMatches.filter(
    (match) => match.kickoffAt >= nowIso,
  );
  const [contentStatusMap, broadcastsByMatch] = await Promise.all([
    getContentStatusMap(
      [...data.recentMatches, ...upcomingMatches].map((match) => match.id),
    ),
    getMatchBroadcastsForMatches(upcomingMatches.map((match) => match.id)),
  ]);
  const team = toPageTeam(data.team);
  const getBroadcasts = (matchId: string) =>
    [...(broadcastsByMatch.get(matchId) ?? [])].sort(
      (left, right) => left.displayOrder - right.displayOrder,
    );
  const [nextMatch, ...laterMatches] = upcomingMatches;
  const fixtures = laterMatches.map((match) => ({
    broadcasts: [
      ...new Set(getBroadcasts(match.id).map(({ serviceName }) => serviceName)),
    ].join("・"),
    id: match.id,
    kickoffAt: match.kickoffAt,
    kickoffTimeTbd: match.kickoffTimeTbd,
    opponent: getOpponent(match, team.slug),
    venue: match.venue,
  }));
  const results = buildResults(data.recentMatches, team.slug, contentStatusMap);
  const currentCompetition = (nextMatch ?? data.recentMatches[0])?.competition;

  return (
    <TouchlineMotion className="bg-paper min-h-screen" page="team">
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
            <li>{team.name}</li>
          </ol>
        </nav>

        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-t-[3px] border-b-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-xs font-semibold [border-top-style:double]">
          <span>チーム</span>
          {currentCompetition && (
            <span>
              {formatCompetitionTitle(
                currentCompetition,
                currentCompetition.season,
              )}
            </span>
          )}
        </div>

        <h1
          className="tl-h2h-title mb-3.5 font-heading font-extrabold"
          style={{ "--title-units": measureTitle(team.name) } as CSSProperties}
        >
          {team.name}
        </h1>

        <div className="overflow-hidden bg-[var(--color-ink-strong)] text-white">
          <TeamPitch team={team} />
          {nextMatch ? (
            <NextMatchBand
              match={nextMatch}
              now={now}
              opponent={getOpponent(nextMatch, team.slug)}
            />
          ) : (
            <p className="px-4 py-4 text-sm font-bold sm:px-7">
              次の試合の日程は、まだ入っていません。
            </p>
          )}
        </div>

        {(nextMatch || user) && (
          <div className="mt-3 flex flex-wrap items-start gap-2">
            {nextMatch && (
              <>
                <CalendarSubscribe
                  button
                  buttonLabel={
                    team.slug === JAPAN_TEAM_SLUG
                      ? "日本代表の試合をカレンダーに追加"
                      : undefined
                  }
                  location="team_page"
                  subscription={getTeamSubscription(team)}
                />
                <Link
                  className={`inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-4 py-2 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] ${FOCUS_CLASS}`}
                  href={`/matches/${nextMatch.id}`}
                >
                  {contentStatusMap.get(nextMatch.id)?.hasPreview
                    ? "次の試合のプレビューを読む →"
                    : "次の試合のページへ →"}
                </Link>
              </>
            )}
            {user && (
              <FavoriteTeamFollowButton
                className="min-h-11"
                initialFavoriteTeamSlugs={profile?.favorite_team_slugs ?? []}
                source="team_page"
                teamName={team.name}
                teamSlug={team.slug}
              />
            )}
          </div>
        )}

        {nextMatch && (
          <NextMatchBroadcasts
            broadcasts={getBroadcasts(nextMatch.id)}
            title="次の試合の視聴方法"
          />
        )}

        {fixtures.length > 0 && (
          <Section title="このあとの日程">
            <TeamFixtures fixtures={fixtures} />
          </Section>
        )}

        <Section title="最近の結果">
          {results.length > 0 ? (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <SpoilerGuardToggle location="team_page" />
                <p className="text-xs leading-6 text-[var(--color-ink-muted)]">
                  左が{team.name}
                  の点数。帯は勝ったチームの側へ、点差の分だけ伸びます。
                </p>
              </div>
              <TeamResults now={now} results={results} team={team} />
            </>
          ) : (
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              試合データがありません
            </p>
          )}
        </Section>

        {stats &&
          (stats.record.matchCount > 0 || stats.topScorers.length > 0) && (
            <Section title="チームの数字">
              <div className="mt-3">
                <TeamNumbers
                  color={resolveTeamKit(team.slug).lineColor}
                  stats={stats}
                />
              </div>
            </Section>
          )}

        <Section title="選手">
          <div className="mt-2">
            <TeamPlayersSection players={players} />
          </div>
        </Section>
      </div>
    </TouchlineMotion>
  );
}

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function Section({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="mt-9 border-t-[3px] border-[var(--color-ink)] pt-3.5 [border-top-style:double]">
      <h2 className="font-heading text-2xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function NextMatchBand({
  match,
  now,
  opponent,
}: {
  match: TeamMatchItem;
  now: number;
  opponent: TeamPageOpponent;
}) {
  const { date, time } = formatKickoffPoster(match.kickoffAt);

  return (
    <div className="px-4 py-3 font-bold sm:px-7 sm:py-4">
      <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-[#d5b88b]">
        <p>
          次の試合{" "}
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
      <p className="my-1 flex items-center gap-2.5 text-xl leading-snug sm:text-2xl">
        <TeamIcon kit={resolveTeamKit(opponent.slug)} team={opponent} />
        <span>対 {opponent.name}</span>
      </p>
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
