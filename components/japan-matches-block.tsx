import Link from "next/link";

import { HomepageSpoilerScore } from "@/components/home-user-state";
import {
  formatMatchKickoffJst,
  getMatchLabel,
  isJapanMatch,
} from "@/lib/format/season-summary";

import type { MatchListItem } from "@/lib/db/queries/matches";

type JapanMatchesBlockProps = {
  headToHeadHrefByMatchId?: Record<string, string>;
  matches: MatchListItem[];
  maxItems?: number;
  note?: string | null;
  seasonHref: string;
};

export function JapanMatchesBlock({
  headToHeadHrefByMatchId,
  matches,
  seasonHref,
  maxItems = 6,
  note,
}: JapanMatchesBlockProps) {
  const japanMatches = matches
    .filter((match) => match.status !== "cancelled" && isJapanMatch(match))
    .sort((left, right) => left.kickoffAt.localeCompare(right.kickoffAt));

  if (japanMatches.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="japan-matches-heading" className="space-y-3">
      <h2
        className="font-heading text-xl font-extrabold text-[var(--color-ink)]"
        id="japan-matches-heading"
      >
        日本代表の試合
      </h2>
      <ul className="border-b border-[var(--color-rule)]">
        {japanMatches.slice(0, maxItems).map((match) => {
          const headToHeadHref = headToHeadHrefByMatchId?.[match.id];

          return (
            <li key={match.id}>
              <div className="border-t border-[var(--color-rule)] py-3 transition-colors hover:bg-card">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-x-3">
                  <Link
                    className={
                      headToHeadHref
                        ? "grid grid-cols-1 gap-1 sm:w-fit sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-center sm:gap-x-3"
                        : "grid grid-cols-1 gap-1 sm:w-full sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-center sm:gap-x-3"
                    }
                    href={`/matches/${match.id}`}
                  >
                    <span className="whitespace-nowrap text-sm tabular-nums text-[var(--color-ink-muted)]">
                      {formatMatchKickoffJst(
                        match.kickoffAt,
                        match.kickoffTimeTbd,
                      )}
                    </span>
                    <span className="font-semibold text-[var(--color-ink)]">
                      {getMatchLabel(match)}
                      {match.status === "finished" &&
                        match.homeScore !== null &&
                        match.awayScore !== null && (
                          <>
                            {" "}
                            <HomepageSpoilerScore location="japan_matches" className="inline-flex min-h-11 items-center text-xs">
                              <span className="tabular-nums">
                                {match.homeScore}–{match.awayScore}
                              </span>
                            </HomepageSpoilerScore>
                          </>
                        )}
                    </span>
                  </Link>
                  {headToHeadHref && (
                    <Link
                      className="w-fit text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)]"
                      href={headToHeadHref}
                    >
                      過去の対戦成績
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {note && (
        <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">
          {note}
        </p>
      )}
      {japanMatches.length > maxItems && (
        <Link
          className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)]"
          href={seasonHref}
        >
          日本代表の全日程を見る
        </Link>
      )}
    </section>
  );
}
