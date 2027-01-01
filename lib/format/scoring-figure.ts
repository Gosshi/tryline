import {
  computeEventPointTotals,
  eventTotalsMatchFinalScore,
} from "@/lib/ingestion/event-integrity";

import type { MatchEventRow } from "@/lib/db/queries/match-events";
import type { MatchStatus } from "@/lib/format/status";

export type ScoringFigureKick = {
  kind: "penalty_goal" | "drop_goal";
  minute: number | null;
};

export type ScoringFigureTry = {
  minute: number | null;
  converted: boolean;
  isPenaltyTry: boolean;
};

export type ScoringFigureSide = {
  kicks: ScoringFigureKick[];
  score: number;
  tries: ScoringFigureTry[];
};

export type ScoringFigureData = {
  home: ScoringFigureSide;
  away: ScoringFigureSide;
};

function buildSide(
  score: number,
  events: MatchEventRow[],
): ScoringFigureSide | null {
  const ordered = events.sort(
    (a, b) => (a.minute ?? Infinity) - (b.minute ?? Infinity),
  );
  const tries: ScoringFigureTry[] = [];
  const penalties: ScoringFigureKick[] = [];
  const dropGoals: ScoringFigureKick[] = [];
  const conversions: Array<number | null> = [];

  for (const { type, minute, isPenaltyTry } of ordered) {
    if (type === "try") tries.push({ minute, isPenaltyTry, converted: false });
    if (type === "penalty" || type === "penalty_goal") {
      penalties.push({ kind: "penalty_goal", minute });
    }
    if (type === "drop_goal") dropGoals.push({ kind: "drop_goal", minute });
    if (type === "conversion") conversions.push(minute);
  }

  for (const minute of conversions) {
    const available = tries.filter(
      (attempt) => !attempt.isPenaltyTry && !attempt.converted,
    );
    const latestPrior =
      minute === null
        ? undefined
        : available
            .filter(
              (attempt) => attempt.minute !== null && attempt.minute <= minute,
            )
            .at(-1);
    const attempt = latestPrior ?? available[0];
    if (!attempt) return null;
    attempt.converted = true;
  }

  return { kicks: [...penalties, ...dropGoals], score, tries };
}

export function buildScoringFigure({
  awayScore,
  awayTeamId,
  events,
  homeScore,
  homeTeamId,
  status,
}: {
  awayScore: number | null;
  awayTeamId: string;
  events: MatchEventRow[];
  homeScore: number | null;
  homeTeamId: string;
  status: MatchStatus;
}): ScoringFigureData | null {
  if (
    status !== "finished" ||
    homeScore === null ||
    awayScore === null ||
    events.length === 0 ||
    events.some(
      (event) => event.teamId !== homeTeamId && event.teamId !== awayTeamId,
    )
  )
    return null;

  const totals = computeEventPointTotals(events, {
    home: { id: homeTeamId, name: "" },
    away: { id: awayTeamId, name: "" },
  });
  if (
    !eventTotalsMatchFinalScore(totals, {
      home_score: homeScore,
      away_score: awayScore,
    })
  ) {
    return null;
  }

  const home = buildSide(
    homeScore,
    events.filter((event) => event.teamId === homeTeamId),
  );
  const away = buildSide(
    awayScore,
    events.filter((event) => event.teamId === awayTeamId),
  );
  return home && away ? { home, away } : null;
}
