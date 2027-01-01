import Link from "next/link";

import { ScoreGraph } from "@/components/score-graph";
import { deriveMatchEventHighlights } from "@/lib/format/match-key-moment";
import { buildScoreTimeline } from "@/lib/format/match-timeline";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";
import { resolveMatchKits } from "@/lib/format/team-kit";
import {
  computeEventPointTotals,
  eventTotalsMatchFinalScore,
} from "@/lib/ingestion/event-integrity";
import { cn } from "@/lib/utils";

import type { MatchEventRow } from "@/lib/db/queries/match-events";
import type { MatchStatus } from "@/lib/format/status";

const EVENT_TYPE_LABEL: Record<string, string> = {
  conversion: "コンバージョン",
  drop_goal: "ドロップゴール",
  penalty_goal: "ペナルティゴール",
  red_card: "レッドカード",
  try: "トライ",
  yellow_card: "イエローカード",
};

type MatchEventsSectionProps = {
  awayTeamId?: string;
  awayTeamName: string;
  awayTeamSlug: string;
  events: MatchEventRow[];
  finalAwayScore: number | null;
  finalHomeScore: number | null;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamSlug: string;
  playerLinks?: Record<string, string>;
  status?: MatchStatus;
  variant?: "highlights" | "timeline";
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
  awayTeamSlug,
  events,
  finalAwayScore,
  finalHomeScore,
  homeTeamId,
  homeTeamName,
  homeTeamSlug,
  playerLinks = {},
  status,
  variant = "highlights",
}: MatchEventsSectionProps) {
  if (events.length === 0) {
    return null;
  }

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
    if (variant === "timeline") {
      return null;
    }

    return (
      <section
        data-spoiler-content="events"
        aria-label="得点記録"
        className="rounded-[var(--radius-md)] bg-[var(--color-panel)] p-5 sm:p-6"
      >
        <p className="text-sm font-medium leading-6 text-[var(--color-ink)]">
          試合結果のみ掲載。得点経過は確認中です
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
  const teamName = (team: "home" | "away") =>
    team === "home" ? homeTeamName : awayTeamName;

  if (variant === "highlights") {
    const chips = [
      highlights.firstHalfMaxLead
        ? {
            key: "first-half",
            label: "前半の最大リード",
            value: `${teamName(highlights.firstHalfMaxLead.team)} ${highlights.firstHalfMaxLead.margin}点差`,
          }
        : null,
      highlights.firstYellowCard
        ? {
            key: "yellow-card",
            label: `${teamName(highlights.firstYellowCard.team)}${
              highlights.firstYellowCard.event.minute === null
                ? ""
                : `・${highlights.firstYellowCard.event.minute}分`
            }`,
            value: "イエローカード",
          }
        : null,
    ].filter((chip): chip is NonNullable<typeof chip> => chip !== null);
    const primary = highlights.primary;
    const primaryLabel = primary
      ? primary.event.isPenaltyTry
        ? "ペナルティトライ"
        : (EVENT_TYPE_LABEL[primary.event.type] ?? primary.event.type)
      : null;

    if (!primary && chips.length === 0) {
      return null;
    }

    return (
      <section
        data-spoiler-content="events"
        className="tl-note-panel"
        aria-labelledby="match-highlights-heading"
      >
        <h2
          className="mb-5 text-xs font-semibold tracking-[0.12em] text-[var(--color-brass)]"
          id="match-highlights-heading"
        >
          この試合の要点
        </h2>
        {primary && primaryLabel && (
          <div className="flex items-center gap-5">
            <div className="tl-turning-point shrink-0 text-center font-number leading-none text-[var(--color-brass)]">
              {primary.event.minute === null ? (
                <span className="text-sm">得点</span>
              ) : (
                <span className="text-[70px] italic">
                  {primary.event.minute}
                  <small className="mt-1 block font-body text-[10px]">分</small>
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--color-ink-muted)]">
                {primary.label}
              </p>
              <p className="mt-1 text-base font-black leading-6 text-[var(--color-ink)]">
                {primary.event.playerName !== "—"
                  ? `${primary.event.playerName}の`
                  : ""}
                {primaryLabel}で {primary.score.home}–{primary.score.away} に
              </p>
            </div>
          </div>
        )}
        {chips.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-1">
            {chips.map((chip, index) => (
              <div
                className={cn(
                  "border-t border-[var(--color-rule)] pt-3",
                  index === 1 && "text-[var(--color-ink)]",
                )}
                key={chip.key}
              >
                <p className="text-xs font-bold text-[var(--color-ink-muted)]">
                  {chip.label}
                </p>
                <p
                  className={cn(
                    "mt-1.5 text-sm font-bold text-[var(--color-ink)]",
                    index === 1 && "text-[var(--color-ink)]",
                  )}
                >
                  {chip.value}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section data-spoiler-content="timeline" className="tl-graph-panel mt-8 border-t border-[var(--color-rule)] pt-6">
      <div className="mb-4">
        <h2 className="text-base font-extrabold text-[var(--color-ink)]">
          得点推移
        </h2>
      </div>

      {timeline.length > 1 && (
        <div className="mb-4">
          <ScoreGraph
            awayTeamName={awayTeamName}
            homeTeamName={homeTeamName}
            awayTeamSlug={awayTeamSlug}
            finalAwayScore={finalAwayScore ?? 0}
            finalHomeScore={finalHomeScore ?? 0}
            homeTeamSlug={homeTeamSlug}
            timeline={timeline}
          />
        </div>
      )}

      <details className="mt-4 rounded-[var(--radius-sm)] bg-[var(--color-panel)] px-4 py-3">
        <summary className="cursor-pointer text-sm font-bold text-[var(--color-ink)]">
          すべての得点・カード
        </summary>
        <div className="mt-4">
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
                  className="grid grid-cols-[1fr_2.5rem_1fr] items-center gap-2 rounded py-1.5 hover:bg-slate-50/80"
                  key={event.id}
                >
                  <span
                    className="min-w-0 truncate text-xs text-[var(--color-ink)] sm:text-sm"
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
                    className="min-w-0 truncate text-right text-xs text-[var(--color-ink)] sm:text-sm"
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
            <p className="mt-3 text-center text-xs text-slate-400">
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
