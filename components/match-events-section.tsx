import Link from "next/link";

import { ScoreGraph } from "@/components/score-graph";
import { deriveMatchEventHighlights } from "@/lib/format/match-key-moment";
import { buildScoreTimeline } from "@/lib/format/match-timeline";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";
import { buildScoreFacts, EVENT_TYPE_LABEL } from "@/lib/format/score-facts";
import { resolveMatchKits } from "@/lib/format/team-kit";
import {
  computeEventPointTotals,
  eventTotalsMatchFinalScore,
} from "@/lib/ingestion/event-integrity";

import type { MatchEventRow } from "@/lib/db/queries/match-events";
import type { MatchStatus } from "@/lib/format/status";

const LABELS = {
  en: {
    allEvents: "All scores and cards",
    mismatch: "Only the final score is available. Scoring details are being checked.",
    title: "Score flow",
  },
  ja: {
    allEvents: "すべての得点・カード",
    mismatch: "試合結果のみ掲載。得点経過は確認中です",
    title: "得点の流れ",
  },
} as const;

type MatchEventsSectionProps = {
  awayTeamId?: string;
  awayTeamName: string;
  awayTeamShortCode?: string;
  awayTeamSlug: string;
  events: MatchEventRow[];
  finalAwayScore: number | null;
  finalHomeScore: number | null;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamShortCode?: string;
  homeTeamSlug: string;
  language?: "en" | "ja";
  playerLinks?: Record<string, string>;
  status?: MatchStatus;
};

function sortEvents(events: MatchEventRow[]): MatchEventRow[] {
  return [...events].sort((a, b) => {
    if (a.minute === null && b.minute === null) {
      return 0;
    }

    if (a.minute === null) {
      return 1;
    }

    if (b.minute === null) {
      return -1;
    }

    return a.minute - b.minute;
  });
}

function hasOnlyMatchTeams(
  events: MatchEventRow[],
  homeTeamId: string,
  awayTeamId: string,
) {
  return events.every(
    (event) => event.teamId === homeTeamId || event.teamId === awayTeamId,
  );
}

export function MatchEventsSection({
  awayTeamId,
  awayTeamName,
  awayTeamShortCode = "",
  awayTeamSlug,
  events,
  finalAwayScore,
  finalHomeScore,
  homeTeamId,
  homeTeamName,
  homeTeamShortCode = "",
  homeTeamSlug,
  language = "ja",
  playerLinks = {},
  status,
}: MatchEventsSectionProps) {
  if (events.length === 0) {
    return null;
  }

  const labels = LABELS[language];
  const eventIntegrity =
    status !== "finished" || finalHomeScore === null || finalAwayScore === null
      ? "unavailable"
      : !hasOnlyMatchTeams(events, homeTeamId, awayTeamId ?? "")
        ? "mismatch"
        : eventTotalsMatchFinalScore(
              computeEventPointTotals(events, {
                away: { id: awayTeamId ?? "", name: awayTeamName },
                home: { id: homeTeamId, name: homeTeamName },
              }),
              {
                away_score: finalAwayScore,
                home_score: finalHomeScore,
              },
            )
          ? "verified"
          : "mismatch";

  if (eventIntegrity === "mismatch") {
    return (
      <section
        data-spoiler-content="events"
        aria-label="得点記録"
        className="border-t border-[var(--color-ink)] pt-3"
      >
        <p className="text-sm font-medium leading-6 text-[var(--color-ink)]">
          {labels.mismatch}
        </p>
      </section>
    );
  }

  const { home, away } = resolveMatchKits(homeTeamSlug, awayTeamSlug);
  const homeColor = home.lineColor;
  const awayColor = away.lineColor;
  const sorted = sortEvents(
    events.map((event) => ({
      ...event,
      playerName: formatPlayerNameDisplay(event.playerName) ?? event.playerName,
    })),
  );
  const timeline = buildScoreTimeline(sorted, homeTeamId);
  const highlights = deriveMatchEventHighlights({
    events: sorted,
    finalAwayScore: finalAwayScore ?? 0,
    finalHomeScore: finalHomeScore ?? 0,
    homeTeamId,
  });
  const homeEvents = sorted.filter((event) => event.teamId === homeTeamId);
  const awayEvents = sorted.filter((event) => event.teamId !== homeTeamId);
  const facts = buildScoreFacts(highlights, language);

  return (
    <section
      aria-labelledby="score-flow-heading"
      className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]"
      data-spoiler-content="timeline"
    >
      <h2
        className="font-heading text-2xl font-extrabold text-[var(--color-ink)]"
        id="score-flow-heading"
      >
        {labels.title}
      </h2>

      {timeline.length > 1 && (
        <div className="mt-2">
          <ScoreGraph
            away={{
              name: awayTeamName,
              shortCode: awayTeamShortCode,
              slug: awayTeamSlug,
            }}
            finalAwayScore={finalAwayScore ?? 0}
            finalHomeScore={finalHomeScore ?? 0}
            home={{
              name: homeTeamName,
              shortCode: homeTeamShortCode,
              slug: homeTeamSlug,
            }}
            language={language}
            timeline={timeline}
          />
        </div>
      )}

      {facts.length > 0 && (
        <ul className="mt-2 sm:grid sm:grid-cols-3 sm:gap-6">
          {facts.map((fact) => (
            <li
              className="grid grid-cols-[92px_minmax(0,1fr)] items-baseline border-t border-[var(--color-rule)] py-2 text-[15px] font-bold leading-snug sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-3"
              key={fact.key}
            >
              <span className="whitespace-nowrap font-number text-2xl">
                {fact.value}
              </span>
              <span>{fact.text}</span>
            </li>
          ))}
        </ul>
      )}

      <details className="border-t border-[var(--color-rule)]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold underline underline-offset-4 hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
          {labels.allEvents}
        </summary>
        <div className="mt-2 max-w-3xl pb-2">
          <div className="mb-2 grid grid-cols-[1fr_2.5rem_1fr] gap-2 text-xs font-semibold text-[var(--color-ink-muted)]">
            <span className="min-w-0 truncate">{homeTeamName}</span>
            <span />
            <span className="min-w-0 truncate text-right">{awayTeamName}</span>
          </div>
          <div className="space-y-0.5">
            {sorted.map((event) => {
              const isHome = event.teamId === homeTeamId;
              const label = event.isPenaltyTry
                ? "ペナルティトライ"
                : `${event.playerName} ${EVENT_TYPE_LABEL[event.type] ?? event.type}`;
              const teamColor = isHome ? homeColor : awayColor;
              const playerSlug = playerLinks[event.id];
              const eventType = EVENT_TYPE_LABEL[event.type] ?? event.type;

              const eventLabel = event.isPenaltyTry ? (
                "ペナルティトライ"
              ) : (
                <>
                  {playerSlug ? (
                    <Link
                      className="font-medium underline-offset-4 transition-colors hover:text-[var(--color-accent)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                      href={`/players/${playerSlug}`}
                    >
                      {event.playerName}
                    </Link>
                  ) : (
                    event.playerName
                  )}{" "}
                  {eventType}
                </>
              );

              return (
                <div
                  className="grid grid-cols-[1fr_2.5rem_1fr] items-center gap-2 rounded py-1.5 hover:bg-card"
                  key={event.id}
                >
                  <span
                    className="min-w-0 text-[13px] leading-snug text-[var(--color-ink)] sm:text-sm"
                    style={
                      isHome
                        ? {
                            borderLeft: `3px solid ${teamColor}`,
                            paddingLeft: "8px",
                          }
                        : undefined
                    }
                    title={isHome ? label : ""}
                  >
                    {isHome ? eventLabel : ""}
                  </span>
                  <span className="text-center text-xs font-semibold tabular-nums text-[var(--color-ink-muted)]">
                    {event.minute !== null ? `${event.minute}'` : "—"}
                  </span>
                  <span
                    className="min-w-0 text-right text-[13px] leading-snug text-[var(--color-ink)] sm:text-sm"
                    style={
                      !isHome
                        ? {
                            borderRight: `3px solid ${teamColor}`,
                            paddingRight: "8px",
                          }
                        : undefined
                    }
                    title={!isHome ? label : ""}
                  >
                    {!isHome ? eventLabel : ""}
                  </span>
                </div>
              );
            })}
          </div>
          {(homeEvents.length === 0 || awayEvents.length === 0) && (
            <p className="mt-3 text-center text-xs text-[var(--color-ink-muted)]">
              {homeEvents.length === 0
                ? `${homeTeamName}: 得点なし`
                : `${awayTeamName}: 得点なし`}
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
