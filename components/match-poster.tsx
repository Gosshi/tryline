import Link from "next/link";

import { KickoffCountdown } from "@/components/kickoff-countdown";
import { PitchFigure } from "@/components/pitch-figure";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { formatKickoffPoster } from "@/lib/format/kickoff";

import type { HomeBoardMatch } from "@/lib/home-selection";

export function MatchPoster({
  countdownLabel,
  match,
}: {
  countdownLabel: string;
  match: HomeBoardMatch;
}) {
  const kickoff = formatKickoffPoster(match.kickoffAt);

  return (
    <Link
      aria-label={`${match.homeTeam.name} 対 ${match.awayTeam.name} の試合ページ`}
      className="block border-y border-[var(--color-ink-strong)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--color-accent)] lg:border-l"
      href={`/matches/${match.id}`}
    >
      <PitchFigure
        away={match.awayTeam}
        desktop="wide"
        home={match.homeTeam}
        showBall
      />
      <div className="bg-[var(--color-ink-strong)] px-4 py-3 text-white sm:px-6">
        <p className="flex flex-wrap justify-between gap-x-4 text-[13px] font-bold text-[#d5b88b]">
          <span>
            {formatCompetitionTitle(
              match.competition,
              match.competition.season,
            )}
          </span>
          <KickoffCountdown
            initialLabel={countdownLabel}
            kickoffAt={match.kickoffAt}
            kickoffTimeTbd={match.kickoffTimeTbd}
            prefix="次の試合まで"
          />
        </p>
        <p className="flex items-baseline justify-between gap-3 font-bold">
          <span className="tl-pitch-when flex flex-wrap items-baseline gap-x-2 sm:gap-x-3">
            <span className="text-lg">{kickoff.date}</span>
            {match.kickoffTimeTbd ? (
              <span className="text-lg">時刻未定</span>
            ) : (
              <span className="whitespace-nowrap">
                <span className="font-number text-3xl sm:text-4xl">
                  {kickoff.time}
                </span>
                <span className="ml-2 text-[13px] text-[#d5b88b]">
                  日本時間
                </span>
              </span>
            )}
          </span>
          <span className="shrink-0 text-sm">試合ページへ →</span>
        </p>
      </div>
    </Link>
  );
}
