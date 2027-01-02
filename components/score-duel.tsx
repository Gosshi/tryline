import { SpoilerScore } from "@/components/spoiler-score";

import type { resolveMatchKits } from "@/lib/format/team-kit";
import type { CSSProperties } from "react";

/** 左右に点数を置き、帯を勝ったチームの側へ点差の分だけ伸ばす。 */
export function ScoreDuel({
  kits,
  largestMargin,
  location = "head_to_head",
  scoreA,
  scoreB,
  teamA,
  teamB,
}: {
  kits: ReturnType<typeof resolveMatchKits>;
  largestMargin: number;
  location?: string;
  scoreA: number;
  scoreB: number;
  teamA: string;
  teamB: string;
}) {
  const margin = Math.abs(scoreA - scoreB);
  const winner = scoreA > scoreB ? "A" : scoreB > scoreA ? "B" : null;
  const bar = (
    <>
      <span
        className={`tl-h2h-bar ${winner === "B" && kits.dashAwayLine ? "tl-h2h-bar-striped" : ""}`}
      />
      <span className="whitespace-nowrap text-[13px] font-bold">
        {margin}点差
      </span>
    </>
  );
  const scoreClass = (lost: boolean) =>
    `font-number text-[26px] font-bold leading-none tabular-nums sm:text-[32px] ${lost ? "text-[#73767d]" : ""}`;
  return (
    <span className="tl-h2h-guarded mt-0.5 block">
      <SpoilerScore className="min-h-11" location={location}>
        <span className="sr-only">
          {`${teamA} ${scoreA} - ${scoreB} ${teamB}`}
        </span>
        <span
          aria-hidden
          className="tl-h2h-duel"
          style={
            {
              "--bar-color":
                winner === "B" ? kits.away.lineColor : kits.home.lineColor,
              "--margin-share": margin / largestMargin,
            } as CSSProperties
          }
        >
          <span className={`text-right ${scoreClass(winner === "B")}`}>
            {scoreA}
          </span>
          {winner ? (
            <span className="tl-h2h-axis">
              <span className="tl-h2h-side">{winner === "A" && bar}</span>
              <span className="tl-h2h-side">{winner === "B" && bar}</span>
            </span>
          ) : (
            <span className="text-center text-[13px] font-bold">引き分け</span>
          )}
          <span className={scoreClass(winner === "A")}>{scoreB}</span>
        </span>
      </SpoilerScore>
    </span>
  );
}
