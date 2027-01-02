"use client";

import Link from "next/link";

import { FavoriteTeamFollowButton } from "@/components/favorite-team-follow-button";
import { MatchBand } from "@/components/match-band";
import { MatchHeader } from "@/components/match-header";
import { MotionCountGate } from "@/components/touchline-motion";
import { useUserState } from "@/components/user-state-provider";
import { formatFamilyShortName } from "@/lib/format/competition";

import type { CalendarSubscription } from "@/lib/calendar/subscribe";
import type {
  MatchDetail,
  RecentlyReviewedMatch,
  TeamNextMatch,
} from "@/lib/db/queries/matches";
import type { ScoringFigureData } from "@/lib/format/scoring-figure";

type MatchTeams = Array<{
  id: string;
  name: string;
  slug: string;
  source?: string;
}>;

export function MatchDetailHeader({
  calendarSubscription,
  countdownLabel,
  headToHeadHref,
  match,
  scoring,
  showTeamLinks,
}: {
  calendarSubscription: CalendarSubscription | null;
  countdownLabel: string | null;
  headToHeadHref: string | null;
  match: MatchDetail;
  scoring?: ScoringFigureData | null;
  showTeamLinks?: boolean;
}) {
  const userState = useUserState();

  return (
    <MotionCountGate disabled={!userState}>
      <MatchHeader
        calendarSubscription={calendarSubscription}
        countdownLabel={countdownLabel}
        headToHeadHref={headToHeadHref}
        match={match}
        scoring={scoring}
        showTeamLinks={showTeamLinks}
      />
    </MotionCountGate>
  );
}

export function MatchFavoriteTeamControls({ teams }: { teams: MatchTeams }) {
  const userState = useUserState();

  if (!userState?.user) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {teams.map((team) => (
        <FavoriteTeamFollowButton
          initialFavoriteTeamSlugs={userState.favoriteTeamSlugs}
          key={team.id}
          source={team.source ?? "match_detail_team"}
          teamName={team.name}
          teamSlug={team.slug}
        />
      ))}
    </div>
  );
}

export function NextWatchSection({
  nextMatches,
  relatedRecaps,
}: {
  nextMatches: TeamNextMatch[];
  relatedRecaps: RecentlyReviewedMatch[];
}) {
  const matches = [
    ...new Map(nextMatches.map(({ match }) => [match.id, match])).values(),
  ];

  return (
    <section className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]">
      <h2 className="font-heading text-2xl font-extrabold text-[var(--color-ink)]">
        両チームの次の試合
      </h2>
      {matches.length > 0 ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
          {matches.map((match) => (
            <MatchBand
              key={match.id}
              location="match_next"
              match={match}
              showDate
              tag={formatFamilyShortName(match.competition.family)}
              venueLabel={null}
            />
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[15px]">次戦は未定です</p>
      )}

      {relatedRecaps.length > 0 && (
        <div className="mt-6">
          <h3 className="border-b border-[var(--color-ink)] pb-1.5 font-heading text-[17px] font-extrabold text-[var(--color-ink)]">
            同じ大会のレビュー
          </h3>
          <ul>
            {relatedRecaps.map((recap) => (
              <li key={recap.id}>
                <Link
                  className="flex min-h-12 items-center border-b border-[var(--color-rule)] py-2 text-[15px] font-bold leading-snug underline-offset-4 hover:text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  href={`/matches/${recap.id}`}
                >
                  {recap.homeTeam.name} 対 {recap.awayTeam.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Link
        className="mt-4 inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        href="/calendar"
      >
        今週の全試合を見る
      </Link>
    </section>
  );
}
