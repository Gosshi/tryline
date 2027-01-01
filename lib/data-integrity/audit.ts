import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";
import {
  findContaminatedEventGroups,
  findStructuralContamination,
  type CleanupMatchRow,
  type ContaminatedEventGroup,
  type StructuralEventMatchRow,
} from "@/lib/data-integrity/contaminated-events";
import { loadAllPages } from "@/lib/db/pagination";
import { getSupabaseServerClient } from "@/lib/db/server";
import {
  eventTotalsMatchFinalScore,
  toScoreTimelineEvent,
} from "@/lib/ingestion/event-integrity";
import { computeScoreTimeline } from "@/lib/llm/stages/assemble";

import type { Json } from "@/lib/db/types";

const STALE_STANDINGS_THRESHOLD_DAYS = 7;
const STALE_SCHEDULED_MATCH_THRESHOLD_HOURS = 24;
const RECENT_DRAFT_WINDOW_DAYS = 7;

type AuditClient = ReturnType<typeof getSupabaseServerClient>;

export type AuditMatchEventRow = {
  id: string;
  metadata: Json;
  minute: number | null;
  player_id: string | null;
  team_id: string;
  type: string;
};

export type AuditFinishedMatchRow = CleanupMatchRow & {
  away_score: number | null;
  away_team_id: string;
  competition: { name: string; season: string } | null;
  home_score: number | null;
  home_team_id: string;
  match_events: AuditMatchEventRow[];
};

export type DraftContentRow = {
  generated_at: string;
  id: string;
};

export type StandingFreshnessRow = {
  competition_id: string;
  competition: {
    end_date: string | null;
    family: string;
    name: string;
    season: string;
    slug: string;
    start_date: string | null;
  } | null;
  updated_at: string;
};

export type DuplicateEventsSummary = {
  groupCount: number;
  groups: Array<{
    eventCount: number;
    matchCount: number;
    matchIds: string[];
    publishedRecapCount: number;
    signature: string;
  }>;
  matchCount: number;
};

export type StructuralContaminationSummary = {
  groupCount: number;
  groups: Array<{
    contaminated: Array<{ hasPublishedRecap: boolean; matchId: string }>;
    eventCount: number;
    owners: string[];
    signature: string;
  }>;
  matchCount: number;
};

export type ScoreMismatchSummary = {
  count: number;
  matches: Array<{
    actualAway: number;
    actualHome: number;
    expectedAway: number | null;
    expectedHome: number | null;
    matchId: string;
  }>;
};

export type EmptyFinishedEventsSummary = {
  count: number;
  matchIds: string[];
};

export type DraftBacklogSummary = {
  recent7Days: number;
  total: number;
};

export type StaleStandingsSummary = {
  competitions: Array<{
    competitionId: string;
    daysStale: number;
    latestUpdatedAt: string;
    name: string;
    season: string;
    slug: string;
  }>;
  count: number;
};

export type StaleScheduledMatchRow = {
  away_team: { name: string } | null;
  competition: {
    family: string;
    name: string;
    season: string;
    slug: string;
  } | null;
  home_team: { name: string } | null;
  id: string;
  kickoff_at: string;
};

export type StaleScheduledMatchesSummary = {
  count: number;
  matches: Array<{
    competitionLabel: string;
    hoursOverdue: number;
    matchId: string;
    matchLabel: string;
  }>;
};

export type ActionableDataIntegrityMatch = {
  competitionLabel: string;
  duplicateEvents: Array<{
    eventCount: number;
    matchingMatchCount: number;
  }>;
  matchId: string;
  matchLabel: string;
  scoreMismatch: {
    actualAway: number;
    actualHome: number;
    expectedAway: number | null;
    expectedHome: number | null;
  } | null;
};

export type DataIntegrityAuditReport = {
  /** Published recaps affected by a score mismatch or duplicate event group. */
  actionableMatches?: ActionableDataIntegrityMatch[];
  draftBacklog: DraftBacklogSummary;
  duplicateEvents: DuplicateEventsSummary;
  emptyFinishedEvents: EmptyFinishedEventsSummary;
  generatedAt: string;
  scoreMismatches: ScoreMismatchSummary;
  structuralContamination: StructuralContaminationSummary;
  staleScheduledMatches: StaleScheduledMatchesSummary;
  staleStandings: StaleStandingsSummary;
};

function daysBetween(later: Date, earlier: Date): number {
  return Math.floor((later.getTime() - earlier.getTime()) / 86_400_000);
}

function getBooleanMetadataFlag(metadata: Json, key: string): boolean {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return false;
  }

  return (metadata as Record<string, Json>)[key] === true;
}

function getStringMetadataValue(metadata: Json, key: string): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return "";
  }

  const value = (metadata as Record<string, Json>)[key];

  return typeof value === "string" ? value : "";
}

function summarizeContaminatedGroups(
  groups: ContaminatedEventGroup[],
): DuplicateEventsSummary {
  const matchIds = new Set(
    groups.flatMap((group) => group.matches.map((match) => match.id)),
  );

  return {
    groupCount: groups.length,
    groups: groups.map((group) => ({
      eventCount: group.eventCount,
      matchCount: group.matches.length,
      matchIds: group.matches.map((match) => match.id),
      publishedRecapCount: group.publishedRecapCount,
      signature: group.signature,
    })),
    matchCount: matchIds.size,
  };
}

export function summarizeDuplicateEvents(
  matches: CleanupMatchRow[],
): DuplicateEventsSummary {
  return summarizeContaminatedGroups(findContaminatedEventGroups(matches));
}

export function summarizeStructuralContamination(
  matches: AuditFinishedMatchRow[],
): StructuralContaminationSummary {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const structuralMatches = matches.map((match) => ({
    ...match,
    match_events: match.match_events.map((event) => ({
      ...event,
      is_penalty_try: getBooleanMetadataFlag(event.metadata ?? null, "is_penalty_try"),
    })),
  })) as StructuralEventMatchRow[];
  const groups = findStructuralContamination(structuralMatches).map((group) => ({
    contaminated: group.contaminated.map((matchId) => ({
      hasPublishedRecap: byId.get(matchId)?.match_content.some(
        (content) =>
          content.content_type === "recap" && content.status === "published",
      ) ?? false,
      matchId,
    })),
    eventCount: group.eventCount,
    owners: group.owners,
    signature: group.signature,
  }));

  return {
    groupCount: groups.length,
    groups,
    matchCount: new Set(groups.flatMap((group) => group.contaminated.map((match) => match.matchId))).size,
  };
}

export function summarizeScoreMismatches(
  matches: AuditFinishedMatchRow[],
): ScoreMismatchSummary {
  const mismatches: ScoreMismatchSummary["matches"] = [];

  for (const match of matches) {
    if (match.match_events.length === 0) {
      continue;
    }

    const homeName = match.home_team?.name ?? "";
    const awayName = match.away_team?.name ?? "";
    const events = [...match.match_events]
      .sort((left, right) => (left.minute ?? 0) - (right.minute ?? 0))
      .map((event) =>
        toScoreTimelineEvent(
          {
            isPenaltyTry: getBooleanMetadataFlag(
              event.metadata,
              "is_penalty_try",
            ),
            minute: event.minute,
            playerName: getStringMetadataValue(event.metadata, "player_name"),
            teamId: event.team_id,
            type: event.type,
          },
          {
            away: {
              id: match.away_team_id,
              name: match.away_team?.name ?? "",
            },
            home: {
              id: match.home_team_id,
              name: match.home_team?.name ?? "",
            },
          },
        ),
      );
    const timeline = computeScoreTimeline(events, homeName, awayName);

    if (
      !eventTotalsMatchFinalScore(
        timeline,
        match.home_score,
        match.away_score,
      )
    ) {
      mismatches.push({
        actualAway: timeline?.final_away ?? 0,
        actualHome: timeline?.final_home ?? 0,
        expectedAway: match.away_score,
        expectedHome: match.home_score,
        matchId: match.id,
      });
    }
  }

  return {
    count: mismatches.length,
    matches: mismatches,
  };
}

/**
 * Produces notification metadata from the existing audit results. This does not
 * add a new integrity check: only published recaps already identified by the
 * duplicate-event and score-mismatch checks are included.
 */
export function summarizeActionableDataIntegrityMatches(
  matches: AuditFinishedMatchRow[],
  duplicateEvents: DuplicateEventsSummary,
  scoreMismatches: ScoreMismatchSummary,
): ActionableDataIntegrityMatch[] {
  const mismatchByMatchId = new Map(
    scoreMismatches.matches.map((mismatch) => [mismatch.matchId, mismatch]),
  );
  const duplicateGroupsByMatchId = new Map<
    string,
    ActionableDataIntegrityMatch["duplicateEvents"]
  >();

  for (const group of duplicateEvents.groups) {
    for (const matchId of group.matchIds) {
      duplicateGroupsByMatchId.set(matchId, [
        ...(duplicateGroupsByMatchId.get(matchId) ?? []),
        {
          eventCount: group.eventCount,
          matchingMatchCount: group.matchCount,
        },
      ]);
    }
  }

  return matches
    .filter(
      (match) =>
        match.match_content.some(
          (content) =>
            content.content_type === "recap" && content.status === "published",
        ) &&
        (mismatchByMatchId.has(match.id) ||
          duplicateGroupsByMatchId.has(match.id)),
    )
    .map((match) => {
      const mismatch = mismatchByMatchId.get(match.id);

      return {
        competitionLabel: [match.competition?.name, match.competition?.season]
          .filter(Boolean)
          .join(" "),
        duplicateEvents: duplicateGroupsByMatchId.get(match.id) ?? [],
        matchId: match.id,
        matchLabel: `${match.home_team?.name ?? "不明"} 対 ${match.away_team?.name ?? "不明"}`,
        scoreMismatch: mismatch
          ? {
              actualAway: mismatch.actualAway,
              actualHome: mismatch.actualHome,
              expectedAway: mismatch.expectedAway,
              expectedHome: mismatch.expectedHome,
            }
          : null,
      };
    });
}

export function summarizeEmptyFinishedEvents(
  matches: AuditFinishedMatchRow[],
): EmptyFinishedEventsSummary {
  const matchIds = matches
    .filter((match) => match.match_events.length === 0)
    .map((match) => match.id);

  return {
    count: matchIds.length,
    matchIds,
  };
}

export function summarizeDraftBacklog(
  rows: DraftContentRow[],
  now: Date,
): DraftBacklogSummary {
  const cutoff = new Date(now.getTime() - RECENT_DRAFT_WINDOW_DAYS * 86_400_000);

  return {
    recent7Days: rows.filter((row) => new Date(row.generated_at) >= cutoff)
      .length,
    total: rows.length,
  };
}

function isCompetitionActive(
  competition: NonNullable<StandingFreshnessRow["competition"]>,
  now: Date,
): boolean {
  const today = now.toISOString().slice(0, 10);
  const startsBeforeOrToday =
    competition.start_date === null || competition.start_date <= today;
  const endsAfterOrToday =
    competition.end_date === null || competition.end_date >= today;

  return startsBeforeOrToday && endsAfterOrToday;
}

export function summarizeStaleStandings(
  rows: StandingFreshnessRow[],
  now: Date,
): StaleStandingsSummary {
  const latestByCompetition = new Map<
    string,
    {
      competition: NonNullable<StandingFreshnessRow["competition"]>;
      updatedAt: Date;
    }
  >();

  for (const row of rows) {
    if (
      !row.competition ||
      isRetiredCompetitionFamily(row.competition.family) ||
      !isCompetitionActive(row.competition, now)
    ) {
      continue;
    }

    const updatedAt = new Date(row.updated_at);
    const current = latestByCompetition.get(row.competition_id);

    if (!current || updatedAt > current.updatedAt) {
      latestByCompetition.set(row.competition_id, {
        competition: row.competition,
        updatedAt,
      });
    }
  }

  const competitions = [...latestByCompetition.entries()]
    .map(([competitionId, entry]) => ({
      competitionId,
      daysStale: daysBetween(now, entry.updatedAt),
      latestUpdatedAt: entry.updatedAt.toISOString(),
      name: entry.competition.name,
      season: entry.competition.season,
      slug: entry.competition.slug,
    }))
    .filter(
      (competition) =>
        competition.daysStale >= STALE_STANDINGS_THRESHOLD_DAYS,
    )
    .sort((left, right) => right.daysStale - left.daysStale);

  return {
    competitions,
    count: competitions.length,
  };
}

export function summarizeStaleScheduledMatches(
  matches: StaleScheduledMatchRow[],
  now: Date,
): StaleScheduledMatchesSummary {
  const activeMatches = matches.filter(
    (match) => !isRetiredCompetitionFamily(match.competition?.family),
  );

  return {
    count: activeMatches.length,
    matches: activeMatches
      .map((match) => ({
        competitionLabel: [match.competition?.name, match.competition?.season]
          .filter(Boolean)
          .join(" "),
        hoursOverdue: Math.floor(
          (now.getTime() - new Date(match.kickoff_at).getTime()) / 3_600_000,
        ),
        matchId: match.id,
        matchLabel: `${match.home_team?.name ?? "不明"} 対 ${match.away_team?.name ?? "不明"}`,
      }))
      .sort((left, right) => right.hoursOverdue - left.hoursOverdue),
  };
}

export async function loadFinishedMatches(client: AuditClient) {
  const data = await loadAllPages({
    loadPage: (from, to) =>
      client
        .from("matches")
        .select(
          `
            id,
            kickoff_at,
            home_score,
            away_score,
            home_team_id,
            away_team_id,
            home_team:teams!matches_home_team_id_fkey(name),
            away_team:teams!matches_away_team_id_fkey(name),
            competition:competitions!matches_competition_id_fkey(name, season),
            match_events(id, type, minute, player_id, team_id, metadata),
            match_content(content_type, status)
          `,
        )
        .eq("status", "finished")
        .order("id", { ascending: true })
        .range(from, to),
  });

  return data as AuditFinishedMatchRow[];
}

async function loadDraftContent(client: AuditClient) {
  const { data, error } = await client
    .from("match_content")
    .select("id, generated_at")
    .eq("status", "draft");

  if (error) {
    throw error;
  }

  return (data ?? []) as DraftContentRow[];
}

async function loadStandingFreshnessRows(client: AuditClient) {
  const { data, error } = await client.from("competition_standings").select(
    `
      competition_id,
      updated_at,
      competition:competitions!competition_standings_competition_id_fkey(
        family,
        name,
        season,
        slug,
        start_date,
        end_date
      )
    `,
  );

  if (error) {
    throw error;
  }

  return (data ?? []) as StandingFreshnessRow[];
}

async function loadStaleScheduledMatches(client: AuditClient, now: Date) {
  const cutoff = new Date(
    now.getTime() - STALE_SCHEDULED_MATCH_THRESHOLD_HOURS * 3_600_000,
  ).toISOString();
  const { data, error } = await client
    .from("matches")
    .select(
      `
        id,
        kickoff_at,
        home_team:teams!matches_home_team_id_fkey(name),
        away_team:teams!matches_away_team_id_fkey(name),
        competition:competitions!matches_competition_id_fkey(family, name, season, slug)
      `,
    )
    .eq("status", "scheduled")
    .lt("kickoff_at", cutoff);

  if (error) {
    throw error;
  }

  return (data ?? []) as StaleScheduledMatchRow[];
}

export async function runDataIntegrityAudit(
  client: AuditClient = getSupabaseServerClient(),
  now = new Date(),
): Promise<DataIntegrityAuditReport> {
  const [finishedMatches, draftRows, standingsRows, staleScheduledMatches] = await Promise.all([
    loadFinishedMatches(client),
    loadDraftContent(client),
    loadStandingFreshnessRows(client),
    loadStaleScheduledMatches(client, now),
  ]);

  const duplicateEvents = summarizeDuplicateEvents(finishedMatches);
  const structuralContamination = summarizeStructuralContamination(finishedMatches);
  const scoreMismatches = summarizeScoreMismatches(finishedMatches);

  return {
    actionableMatches: summarizeActionableDataIntegrityMatches(
      finishedMatches,
      duplicateEvents,
      scoreMismatches,
    ),
    draftBacklog: summarizeDraftBacklog(draftRows, now),
    duplicateEvents,
    emptyFinishedEvents: summarizeEmptyFinishedEvents(finishedMatches),
    generatedAt: now.toISOString(),
    scoreMismatches,
    structuralContamination,
    staleScheduledMatches: summarizeStaleScheduledMatches(
      staleScheduledMatches,
      now,
    ),
    staleStandings: summarizeStaleStandings(standingsRows, now),
  };
}
