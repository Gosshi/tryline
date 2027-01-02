import { getSupabasePublicServerClient } from "@/lib/db/public-server";

import type { ResultHeadlineEvent } from "@/lib/format/result-headline";

export type MatchEventRow = {
  id: string;
  minute: number | null;
  points: number | null;
  type: string;
  teamId: string;
  playerName: string;
  isPenaltyTry: boolean;
};

export async function getMatchEventsForMatch(
  matchId: string,
): Promise<MatchEventRow[]> {
  const client = getSupabasePublicServerClient();
  const { data, error } = await client
    .from("match_events")
    .select("id, minute, type, team_id, metadata")
    .eq("match_id", matchId)
    .order("minute", { ascending: true, nullsFirst: false });

  if (error) {
    throw error;
  }

  return data.map((row) => {
    const metadata = row.metadata as {
      player_name?: string;
      is_penalty_try?: boolean;
    } | null;

    return {
      id: row.id,
      isPenaltyTry: metadata?.is_penalty_try ?? false,
      minute: row.minute,
      playerName: metadata?.player_name ?? "—",
      points: null,
      teamId: row.team_id,
      type: row.type,
    };
  });
}

const HEADLINE_EVENT_TYPES = [
  "try",
  "conversion",
  "penalty",
  "penalty_goal",
  "drop_goal",
];

/**
 * 一覧の 1 行見出し用に、複数試合の得点をまとめて読む。
 * 見出しは点差に戻せるので、読めなくてもページは止めない。
 */
export async function getScoringEventsForMatches(
  matchIds: string[],
): Promise<Record<string, ResultHeadlineEvent[]>> {
  if (matchIds.length === 0) return {};

  const client = getSupabasePublicServerClient();
  const { data, error } = await client
    .from("match_events")
    .select("match_id, minute, type, team_id, metadata")
    .in("match_id", matchIds)
    .in("type", HEADLINE_EVENT_TYPES)
    .order("minute", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("[match-events] failed to load scoring events", error);
    return {};
  }

  const eventsByMatch: Record<string, ResultHeadlineEvent[]> = {};
  for (const row of data) {
    const metadata = row.metadata as {
      is_penalty_try?: boolean;
      player_name?: string;
    } | null;
    (eventsByMatch[row.match_id] ??= []).push({
      isPenaltyTry: metadata?.is_penalty_try ?? false,
      minute: row.minute,
      playerName: metadata?.player_name ?? "",
      teamId: row.team_id,
      type: row.type,
    });
  }

  return eventsByMatch;
}
