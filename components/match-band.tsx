import Link from "next/link";

import { SpoilerScore } from "@/components/spoiler-score";
import { TeamIcon } from "@/components/team-icon";
import { TeamNameText } from "@/components/team-name-text";
import {
  formatKickoffJstDate,
  formatKickoffPoster,
} from "@/lib/format/kickoff";
import { getStatusPresentation } from "@/lib/format/status";
import { getTeamDisplayName } from "@/lib/format/team";
import { resolveMatchKits } from "@/lib/format/team-kit";
import { formatVenueJa } from "@/lib/format/venue-ja";

import type { MatchContentStatus } from "@/lib/db/queries/match-content";
import type { MatchListItem } from "@/lib/db/queries/matches";
import type { SeasonMatchNote } from "@/lib/format/season-summary";
import type { CSSProperties } from "react";

type MatchBandProps = {
  contentStatus?: MatchContentStatus;
  /** 帯の下に置く 1 行。結果が分かる文なので、スコアを隠すときは出さない。 */
  headline?: string | null;
  large?: boolean;
  location?: string;
  match: MatchListItem;
  note?: SeasonMatchNote;
  /** スコアの間に置く語。省くと「終了」など試合の状態。 */
  scoreLabel?: string;
  showDate?: boolean;
  tag?: string | null;
  venueLabel?: string | null;
};

/** 両チームの色で塗り分けた帯。下の黒い段に時刻か結果を置く。 */
export function MatchBand({
  contentStatus,
  headline,
  large = false,
  location = "match_band",
  match,
  note,
  scoreLabel,
  showDate = false,
  tag,
  venueLabel = match.venue ? formatVenueJa(match.venue) : null,
}: MatchBandProps) {
  const kits = resolveMatchKits(match.homeTeam.slug, match.awayTeam.slug);
  const home = { ...match.homeTeam, name: getTeamDisplayName(match.homeTeam) };
  const away = { ...match.awayTeam, name: getTeamDisplayName(match.awayTeam) };
  const { awayScore, homeScore } = match;
  const isLive = match.status === "in_progress";
  const hasScore =
    (match.status === "finished" || isLive) &&
    homeScore !== null &&
    awayScore !== null;
  const scoreClass = (own: number, other: number) =>
    `text-[28px] leading-snug ${own < other && !isLive ? "text-[#a7a9ae]" : ""}`;
  const content = contentStatus?.hasRecap
    ? "レビュー"
    : contentStatus?.hasPreview && match.status === "scheduled"
      ? "プレビュー"
      : null;
  const details = [tag, content, note?.reason, venueLabel].filter(Boolean);
  const kickoff = formatKickoffPoster(match.kickoffAt);

  return (
    <Link
      className="group relative flex flex-col border border-[var(--color-ink-strong)] bg-[var(--color-ink-strong)] font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
      data-match-layout="band"
      href={`/matches/${match.id}`}
      style={
        {
          "--team-away": kits.away.ground,
          "--team-home": kits.home.ground,
        } as CSSProperties
      }
    >
      <span className="grid flex-1 grid-cols-2">
        {[
          { kit: kits.home, team: home },
          { kit: kits.away, team: away },
        ].map(({ kit, team }, index) => (
          <span
            className={`flex min-w-0 flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-center leading-snug ${
              large ? "min-h-[104px] sm:min-h-[140px]" : "min-h-[92px] text-sm"
            }`}
            key={index}
            style={{ backgroundColor: kit.ground, color: kit.nameColor }}
          >
            <TeamIcon kit={kit} team={team} />
            <TeamNameText name={team.name} />
          </span>
        ))}
      </span>
      <span className="block px-3.5 pb-2 pt-1 text-center">
        {hasScore ? (
          <span className="tl-band-score flex min-h-11 items-center justify-center">
            <SpoilerScore
              className="min-h-11 px-4"
              label="結果"
              location={location}
            >
              <span className="sr-only">
                {`${home.name} ${homeScore} - ${awayScore} ${away.name}`}
              </span>
              <span
                aria-hidden
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 font-number tabular-nums"
              >
                <span className={scoreClass(homeScore, awayScore)}>
                  {homeScore}
                </span>
                <span className="font-body text-xs text-[#d5b88b]">
                  {scoreLabel ?? getStatusPresentation(match.status).label}
                </span>
                <span className={scoreClass(awayScore, homeScore)}>
                  {awayScore}
                </span>
              </span>
            </SpoilerScore>
          </span>
        ) : (
          <span className="flex flex-wrap items-baseline justify-center gap-x-3">
            {showDate && <span className="text-sm">{kickoff.date}</span>}
            {match.status !== "scheduled" ? (
              <span className="py-1.5 text-base">
                {getStatusPresentation(match.status).label}
              </span>
            ) : match.kickoffTimeTbd ? (
              <time
                className="py-1.5 text-base"
                dateTime={formatKickoffJstDate(match.kickoffAt).slice(0, 10)}
              >
                時刻未定
              </time>
            ) : (
              <time
                className="font-number text-[28px] leading-snug"
                dateTime={match.kickoffAt}
              >
                {kickoff.time}
              </time>
            )}
          </span>
        )}
        {details.length > 0 && (
          <span className="flex flex-wrap justify-center gap-x-3 text-xs leading-5 text-[var(--color-rule)] group-hover:underline">
            {details.map((detail) => (
              <span key={detail}>{detail}</span>
            ))}
          </span>
        )}
        {note?.broadcast && (
          <span className="block text-xs leading-5 text-[var(--color-rule)]">
            {`視聴: ${note.broadcast}`}
          </span>
        )}
      </span>
      {headline && (
        <span
          className="block bg-card px-3 pb-2.5 pt-2 font-heading text-lg font-extrabold leading-snug text-[var(--color-ink)] group-hover:underline group-hover:underline-offset-4"
          data-spoiler-outcome
        >
          {headline}
        </span>
      )}
    </Link>
  );
}
