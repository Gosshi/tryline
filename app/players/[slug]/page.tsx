import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PlayerJersey } from "@/components/player-jersey";
import { PlayerMatches } from "@/components/player-matches";
import { TeamIcon } from "@/components/team-icon";
import { TeamNameText } from "@/components/team-name-text";
import { getNextMatchesForTeams } from "@/lib/db/queries/matches";
import {
  getPlayerCareerStats,
  getMatchesForPlayer,
  getPlayerBySlug,
  getPlayersByTeamSlug,
  isIndexablePlayer,
} from "@/lib/db/queries/players";
import { formatKickoffJstDate, formatKickoffPoster } from "@/lib/format/kickoff";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import { resolveTeamKit } from "@/lib/format/team-kit";

import type { UpcomingMatch } from "@/lib/db/queries/matches";
import type { PlayerCareerStats } from "@/lib/db/queries/players";
import type { Metadata } from "next";

type Props = {
  params: Promise<{ slug: string }>;
};

export const revalidate = 3600;

function hasRecordedScoringStats(stats: PlayerCareerStats): boolean {
  return (
    stats.appearances > 0 ||
    stats.tries > 0 ||
    stats.conversions > 0 ||
    stats.penaltyGoals > 0 ||
    stats.points > 0
  );
}

const LINK_CLASS =
  "flex min-h-11 items-center gap-2 text-sm font-bold underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";
const SECTION_CLASS =
  "border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]";

function PlayerTeamLink({ name, slug }: { name: string; slug: string }) {
  const displayName = getTeamDisplayName({ name, slug });

  return (
    <Link className={LINK_CLASS} href={`/teams/${slug}`}>
      <TeamIcon
        kit={resolveTeamKit(slug)}
        team={{ shortCode: slug.slice(0, 2).toUpperCase(), slug }}
      />
      {getTeamFlagSvg(slug) ? `${displayName}代表` : displayName}
    </Link>
  );
}

function PlayerNextMatch({
  match,
  teamSlug,
}: {
  match: UpcomingMatch | null;
  teamSlug: string;
}) {
  const opponent = match
    ? match.homeTeam.slug === teamSlug
      ? match.awayTeam
      : match.homeTeam
    : null;

  return (
    <section className="bg-[var(--color-ink-strong)] px-3.5 py-3 text-white">
      <h2 className="text-[13px] font-bold text-[#d5b88b]">次の試合</h2>
      {match && opponent ? (
        <Link
          className="flex min-h-12 items-center gap-2.5 font-bold leading-snug underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          href={`/matches/${match.id}`}
        >
          <TeamIcon kit={resolveTeamKit(opponent.slug)} team={opponent} />
          <span>
            対 <TeamNameText name={getTeamDisplayName(opponent)} />
            <time
              className="block text-sm"
              dateTime={
                match.kickoffTimeTbd
                  ? formatKickoffJstDate(match.kickoffAt).slice(0, 10)
                  : match.kickoffAt
              }
            >
              {formatKickoffPoster(match.kickoffAt).date}{" "}
              {match.kickoffTimeTbd
                ? "時刻未定"
                : formatKickoffPoster(match.kickoffAt).time}
            </time>
          </span>
        </Link>
      ) : (
        <p className="mt-1 text-sm">次戦は未定です</p>
      )}
    </section>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const player = await getPlayerBySlug(slug);

  if (!player || player.canonicalSlug) {
    return { title: "Tryline" };
  }

  const robots = isIndexablePlayer(player)
    ? {}
    : {
        robots: {
          follow: true,
          index: false,
        },
      };

  return {
    description: `${player.name}（${player.teamName}）の出場試合・スタッツ一覧。`,
    ...robots,
    title: `${player.name} — ${player.teamName}`,
  };
}

export default async function PlayerPage({ params }: Props) {
  const { slug } = await params;
  const player = await getPlayerBySlug(slug);

  if (!player) {
    notFound();
  }

  if (player.canonicalSlug) {
    redirect(`/players/${player.canonicalSlug}`);
  }

  const [matches, careerStats, nextMatches, teamPlayers] = await Promise.all([
    getMatchesForPlayer(player.id),
    getPlayerCareerStats(player.id),
    player.teamId
      ? getNextMatchesForTeams({
          afterIso: new Date().toISOString(),
          teamIds: [player.teamId],
        })
      : Promise.resolve([]),
    player.teamSlug
      ? getPlayersByTeamSlug(player.teamSlug)
      : Promise.resolve([]),
  ]);
  const nextMatch = nextMatches[0]?.match ?? null;
  const teammates = teamPlayers
    .filter((teamPlayer) => teamPlayer.slug !== player.slug)
    .sort((left, right) => {
      const leftMatchesPosition = left.position === player.position ? 1 : 0;
      const rightMatchesPosition = right.position === player.position ? 1 : 0;

      return (
        rightMatchesPosition - leftMatchesPosition ||
        left.name.localeCompare(right.name, "ja")
      );
    })
    .slice(0, 4);

  const hasStats = hasRecordedScoringStats(careerStats);
  const kicks = [
    ["コンバージョン", careerStats.conversions] as const,
    ["PG", careerStats.penaltyGoals] as const,
  ].filter(([, value]) => value > 0);
  const latestJerseyNumber = matches[0]?.jerseyNumber ?? null;

  return (
    <main className="tl-scope tl-player-page bg-paper min-h-screen">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-4 sm:px-6 sm:py-6 md:px-8">
        <header>
          <nav
            aria-label="パンくずリスト"
            className="border-b border-t-[3px] border-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-[13px] font-bold [border-top-style:double]"
          >
            <ol className="flex flex-wrap items-center gap-x-4">
              <li>
                <Link
                  className="underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  href="/"
                >
                  Tryline
                </Link>
              </li>
              <li>選手{player.position && `（${player.position}）`}</li>
            </ol>
          </nav>
          <h1 className="pb-1.5 pt-3.5 font-heading text-[38px] font-extrabold leading-tight sm:text-[52px]">
            {player.name}
          </h1>
          <div className="grid grid-cols-[minmax(0,1fr)_104px] items-center gap-4 sm:grid-cols-[360px_minmax(0,1fr)] sm:gap-14">
            <PlayerJersey
              jerseyNumber={latestJerseyNumber}
              name={player.name}
              teamSlug={player.teamSlug}
            />
            <section>
              <h2 className="sr-only">通算成績</h2>
              {hasStats ? (
                <>
                  <dl>
                    {[
                      ["出場", careerStats.appearances],
                      ["トライ", careerStats.tries],
                      ["得点", careerStats.points],
                    ].map(([label, value]) => (
                      <div
                        className="border-t border-[var(--color-ink)] pb-2 pt-1.5"
                        key={label}
                      >
                        <dt className="text-[13px] font-bold text-[var(--color-ink-muted)]">
                          {label}
                        </dt>
                        <dd className="font-number text-[44px] font-bold tabular-nums leading-none sm:text-[64px]">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {kicks.length > 0 && (
                    <p className="flex flex-wrap gap-x-3 text-xs leading-5 text-[var(--color-ink-muted)]">
                      {kicks.map(([label, value]) => (
                        <span key={label}>
                          {label} {value}
                        </span>
                      ))}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-[var(--color-ink-muted)]">
                  記録なし
                </p>
              )}
            </section>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-5">
            {player.teamSlug ? (
              <PlayerTeamLink name={player.teamName} slug={player.teamSlug} />
            ) : (
              <span className="text-sm font-bold">{player.teamName}</span>
            )}
            {player.aliasTeams.map((team) => (
              <PlayerTeamLink
                key={team.slug}
                name={team.name}
                slug={team.slug}
              />
            ))}
          </div>
        </header>

        {player.teamSlug && (
          <PlayerNextMatch match={nextMatch} teamSlug={player.teamSlug} />
        )}

        <section className={SECTION_CLASS}>
          <h2 className="font-heading text-2xl font-extrabold">出場試合</h2>
          {matches.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              出場試合データがありません
            </p>
          ) : (
            <PlayerMatches matches={matches} teamSlug={player.teamSlug} />
          )}
        </section>

        {teammates.length > 0 && (
          <section className={SECTION_CLASS}>
            <h2 className="font-heading text-2xl font-extrabold">
              同じチームの選手
            </h2>
            <ul className="mt-2 grid gap-x-6 min-[420px]:grid-cols-2">
              {teammates.map((teammate) => (
                <li key={teammate.slug}>
                  <Link
                    className="flex min-h-12 items-center justify-between gap-3 border-b border-[var(--color-rule)] text-[15px] font-bold transition-colors hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                    href={`/players/${teammate.slug}`}
                  >
                    {teammate.name}
                    {teammate.position && (
                      <span className="shrink-0 text-xs text-[var(--color-ink-muted)]">
                        {teammate.position}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
