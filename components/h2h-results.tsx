import Link from "next/link";

import { ScoreDuel } from "@/components/score-duel";
import { SpoilerScore } from "@/components/spoiler-score";
import { TeamIcon } from "@/components/team-icon";
import { resolveMatchKits } from "@/lib/format/team-kit";

import type { HeadToHeadTeam } from "@/lib/db/queries/matches";

export type HeadToHeadResult = {
  /** YYYY-MM-DD */
  date: string;
  hasRecap: boolean;
  label: string;
  /** 試合ページがない過去の試合は null */
  matchId: string | null;
  scoreA: number;
  scoreB: number;
};

type Teams = { teamA: HeadToHeadTeam; teamB: HeadToHeadTeam };

const VISIBLE_RESULTS = 10;

export function HeadToHeadTally({
  draws,
  losses,
  teamA,
  teamB,
  total,
  wins,
}: Teams & { draws: number; losses: number; total: number; wins: number }) {
  return (
    <div className="tl-h2h-guarded border-b border-[var(--color-rule)] py-3 text-center">
      <SpoilerScore className="min-h-11" location="head_to_head">
        <span className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 text-sm font-bold">
          {[
            { team: teamA, count: wins },
            { team: teamB, count: losses },
          ].map(({ count, team }, index) => (
            <span className={index ? "order-3" : "order-1"} key={team.slug}>
              <span className="block">{team.name}</span>{" "}
              <span>
                <span className="font-number text-[52px] leading-none">
                  {count}
                </span>
                <span className="ml-1 text-lg">勝</span>
              </span>
            </span>
          ))}
          <span className="order-2 pb-1">
            {total}試合
            {draws > 0 && <span className="block">引き分け {draws}</span>}
          </span>
        </span>
      </SpoilerScore>
    </div>
  );
}

function ResultRow({
  kits,
  largestMargin,
  result,
  teamA,
  teamB,
}: Teams & {
  kits: ReturnType<typeof resolveMatchKits>;
  largestMargin: number;
  result: HeadToHeadResult;
}) {
  const content = (
    <>
      <span className="flex justify-between gap-3 text-[13px] leading-6 text-[var(--color-ink-muted)]">
        <span className="truncate">
          <time dateTime={result.date}>
            {result.date.split("-").map(Number).join("/")}
          </time>
          {result.label && <span className="ml-3">{result.label}</span>}
        </span>
        {result.matchId && (
          <span className="shrink-0 font-bold text-[var(--color-accent)]">
            {result.hasRecap ? "レビュー" : "試合ページ"}{" "}
            <span aria-hidden>→</span>
          </span>
        )}
      </span>
      <ScoreDuel
        kits={kits}
        largestMargin={largestMargin}
        scoreA={result.scoreA}
        scoreB={result.scoreB}
        teamA={teamA.name}
        teamB={teamB.name}
      />
    </>
  );
  const rowClass = "block border-b border-[var(--color-rule)] pb-2.5 pt-2";

  return (
    <li data-tl-motion="bar">
      {result.matchId ? (
        <Link
          className={`${rowClass} transition-colors hover:bg-[var(--color-panel)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]`}
          href={`/matches/${result.matchId}`}
        >
          {content}
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
    </li>
  );
}

/** 1 試合を 1 行で並べる。帯は勝ったチームの側へ、点差の分だけ伸びる。 */
export function HeadToHeadResults({
  results,
  teamA,
  teamB,
}: Teams & { results: HeadToHeadResult[] }) {
  const kits = resolveMatchKits(teamA.slug, teamB.slug);
  const largestMargin = Math.max(
    1,
    ...results.map(({ scoreA, scoreB }) => Math.abs(scoreA - scoreB)),
  );
  const rows = results.map((result) => (
    <ResultRow
      key={result.matchId ?? result.date}
      kits={kits}
      largestMargin={largestMargin}
      result={result}
      teamA={teamA}
      teamB={teamB}
    />
  ));
  const hidden = rows.slice(VISIBLE_RESULTS);

  return (
    <div>
      <div className="mt-3 grid grid-cols-2 gap-5 border-b-2 border-[var(--color-ink)] pb-2 text-[15px] font-bold leading-tight">
        <div className="flex min-w-0 items-center justify-end gap-2 text-right">
          {teamA.name}
          <TeamIcon kit={kits.home} team={teamA} />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <TeamIcon kit={kits.away} team={teamB} />
          {teamB.name}
        </div>
      </div>
      <ol>{rows.slice(0, VISIBLE_RESULTS)}</ol>
      {hidden.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center py-3 text-sm font-bold text-[var(--color-accent)]">
            残り {hidden.length} 試合を表示
          </summary>
          <ol>{hidden}</ol>
        </details>
      )}
    </div>
  );
}
