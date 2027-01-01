import { getSupabaseServerClient } from "@/lib/db/server";
import { getCompetitionDisplayName } from "@/lib/format/competition";
import { sendExpoPushNotifications } from "@/lib/push/expo";

import type { CalendarMatch, MatchListItem } from "@/lib/db/queries/matches";
import type { Database } from "@/lib/db/types";
import type { PushMessage } from "@/lib/push/expo";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PushNotificationKind = "prematch" | "preview" | "recap";

export const MAX_NOTIFICATIONS_PER_TOKEN_PER_RUN = 3;

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function previewNotificationSlot(kickoffAt: Date): Date {
  const jst = new Date(kickoffAt.getTime() + JST_OFFSET_MS);
  let slot = Date.UTC(
    jst.getUTCFullYear(),
    jst.getUTCMonth(),
    jst.getUTCDate(),
    13,
    30,
  );

  if (slot >= kickoffAt.getTime()) {
    slot -= DAY_MS;
  }

  return new Date(slot);
}

type PushTokenRow = {
  team_slugs: string[] | null;
  token: string;
};

type PushMatch = {
  awayTeam: MatchListItem["awayTeam"];
  competition: {
    family?: string | null;
    name: string;
    nameJa?: string | null;
    slug?: string | null;
  };
  homeTeam: MatchListItem["homeTeam"];
  id: string;
  kickoffAt: string;
};

type ContentNotificationRow = {
  content_type: PushNotificationKind;
  generated_at: string;
  match: {
    away_team: {
      name: string;
      name_ja?: string | null;
      short_code: string;
      slug: string;
    } | null;
    competition: {
      family?: string | null;
      name: string;
      name_ja?: string | null;
      slug?: string | null;
    } | null;
    home_team: {
      name: string;
      name_ja?: string | null;
      short_code: string;
      slug: string;
    } | null;
    id: string;
    kickoff_at: string;
  } | null;
  match_id: string;
};

export type PushCronSummary = {
  deletedInvalidTokens: number;
  deferredPreviews: number;
  failedMatches: number;
  sentMatches: number;
  sentNotifications: number;
  skippedAfterKickoff: number;
  skippedAlreadyLogged: number;
};

const EMPTY_SUMMARY: PushCronSummary = {
  deletedInvalidTokens: 0,
  deferredPreviews: 0,
  failedMatches: 0,
  sentMatches: 0,
  sentNotifications: 0,
  skippedAfterKickoff: 0,
  skippedAlreadyLogged: 0,
};

function displayTeamName(team: { name: string; nameJa?: string | null }) {
  return team.nameJa ?? team.name;
}

function formatKickoffJst(iso: string) {
  const parts = new Intl.DateTimeFormat("ja-JP", {
    day: "numeric",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "numeric",
    timeZone: "Asia/Tokyo",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}

function teamsForMatch(match: PushMatch) {
  return [
    match.homeTeam.slug,
    match.awayTeam.slug,
    match.homeTeam.shortCode.toLowerCase(),
    match.awayTeam.shortCode.toLowerCase(),
  ].filter(Boolean);
}

function buildTitle(kind: PushNotificationKind) {
  if (kind === "prematch") return "まもなくキックオフ";
  if (kind === "preview") return "プレビュー公開";

  return "試合レビュー公開";
}

function buildBody(match: PushMatch, kind: PushNotificationKind) {
  const home = displayTeamName(match.homeTeam);
  const away = displayTeamName(match.awayTeam);

  if (kind === "prematch") {
    return `${home} v ${away}（${getCompetitionDisplayName(match.competition, "ja")}）${formatKickoffJst(match.kickoffAt)}`;
  }

  if (kind === "preview" || kind === "recap") {
    return `${home} v ${away}（${getCompetitionDisplayName(match.competition, "ja")}）`;
  }

  return `${home} v ${away}（${getCompetitionDisplayName(match.competition, "ja")}）`;
}

async function getLoggedKeys(
  client: SupabaseClient<Database>,
  matchIds: string[],
  kinds: PushNotificationKind[],
) {
  if (matchIds.length === 0) {
    return new Set<string>();
  }

  const { data, error } = await client
    .from("push_notification_log")
    .select("match_id, kind")
    .in("match_id", matchIds)
    .in("kind", kinds);

  if (error) {
    throw error;
  }

  return new Set((data ?? []).map((row) => `${row.match_id}:${row.kind}`));
}

async function getTokensForMatch(
  client: SupabaseClient<Database>,
  match: PushMatch,
  column: "notify_content" | "notify_prematch",
) {
  const { data, error } = await client
    .from("expo_push_tokens")
    .select("token, team_slugs")
    .eq(column, true);

  if (error) {
    throw error;
  }

  const matchTeams = teamsForMatch(match);

  return ((data ?? []) as PushTokenRow[]).filter((row) => {
    const teamSlugs = (row.team_slugs ?? []).map((slug) => slug.toLowerCase());

    if (teamSlugs.length === 0) {
      return column === "notify_content";
    }

    return matchTeams.some((slug) => teamSlugs.includes(slug));
  });
}

async function deleteInvalidTokens(
  client: SupabaseClient<Database>,
  tokens: string[],
) {
  if (tokens.length === 0) {
    return 0;
  }

  const { error } = await client
    .from("expo_push_tokens")
    .delete()
    .in("token", tokens);

  if (error) {
    throw error;
  }

  console.warn(
    `[push] Deleted ${tokens.length} Expo push token(s) after DeviceNotRegistered.`,
  );

  return tokens.length;
}

function reserveTokensWithinRunLimit(
  tokens: PushTokenRow[],
  countsByToken: Map<string, number>,
) {
  const seen = new Set<string>();
  const selected: PushTokenRow[] = [];

  for (const row of tokens) {
    if (
      seen.has(row.token) ||
      (countsByToken.get(row.token) ?? 0) >=
        MAX_NOTIFICATIONS_PER_TOKEN_PER_RUN
    ) {
      continue;
    }

    seen.add(row.token);
    selected.push(row);
    countsByToken.set(row.token, (countsByToken.get(row.token) ?? 0) + 1);
  }

  return selected;
}

async function sendForMatch(
  client: SupabaseClient<Database>,
  match: PushMatch,
  kind: PushNotificationKind,
  tokens: PushTokenRow[],
): Promise<{ deletedInvalidTokens: number; sentNotifications: number }> {
  const messages: PushMessage[] = tokens.map((row) => ({
    to: row.token,
    title: buildTitle(kind),
    body: buildBody(match, kind),
    data: {
      matchId: match.id,
      url: `/matches/${match.id}`,
    },
  }));
  const result = await sendExpoPushNotifications(messages);
  const deletedInvalidTokens = await deleteInvalidTokens(
    client,
    result.deviceNotRegisteredTokens,
  );

  const { error } = await client.from("push_notification_log").insert({
    kind,
    match_id: match.id,
    sent_count: result.sentCount,
  });

  if (error) {
    throw error;
  }

  return {
    deletedInvalidTokens,
    sentNotifications: result.sentCount,
  };
}

function addSummary(a: PushCronSummary, b: Partial<PushCronSummary>) {
  return {
    deletedInvalidTokens:
      a.deletedInvalidTokens + (b.deletedInvalidTokens ?? 0),
    deferredPreviews: a.deferredPreviews + (b.deferredPreviews ?? 0),
    failedMatches: a.failedMatches + (b.failedMatches ?? 0),
    sentMatches: a.sentMatches + (b.sentMatches ?? 0),
    sentNotifications: a.sentNotifications + (b.sentNotifications ?? 0),
    skippedAfterKickoff: a.skippedAfterKickoff + (b.skippedAfterKickoff ?? 0),
    skippedAlreadyLogged:
      a.skippedAlreadyLogged + (b.skippedAlreadyLogged ?? 0),
  };
}

export async function sendPrematchPushNotifications(
  matches: CalendarMatch[],
  client: SupabaseClient<Database> = getSupabaseServerClient(),
): Promise<PushCronSummary> {
  const loggedKeys = await getLoggedKeys(
    client,
    matches.map((match) => match.id),
    ["prematch"],
  );
  let summary = { ...EMPTY_SUMMARY };
  const notificationsByToken = new Map<string, number>();

  for (const match of matches) {
    if (loggedKeys.has(`${match.id}:prematch`)) {
      summary = addSummary(summary, { skippedAlreadyLogged: 1 });
      continue;
    }

    const tokens = reserveTokensWithinRunLimit(
      await getTokensForMatch(client, match, "notify_prematch"),
      notificationsByToken,
    );

    try {
      const result = await sendForMatch(client, match, "prematch", tokens);
      summary = addSummary(summary, {
        deletedInvalidTokens: result.deletedInvalidTokens,
        sentMatches: 1,
        sentNotifications: result.sentNotifications,
      });
    } catch {
      // Expo errors can include device tokens.
      console.error("[push] Failed to send prematch notification.");
      summary = addSummary(summary, { failedMatches: 1 });
    }
  }

  return summary;
}

function mapContentRow(row: ContentNotificationRow): PushMatch | null {
  if (
    !row.match ||
    !row.match.home_team ||
    !row.match.away_team ||
    !row.match.competition
  ) {
    return null;
  }

  return {
    id: row.match.id,
    kickoffAt: row.match.kickoff_at,
    homeTeam: {
      slug: row.match.home_team.slug,
      name: row.match.home_team.name,
      nameJa: row.match.home_team.name_ja,
      shortCode: row.match.home_team.short_code ?? "",
    },
    awayTeam: {
      slug: row.match.away_team.slug,
      name: row.match.away_team.name,
      nameJa: row.match.away_team.name_ja,
      shortCode: row.match.away_team.short_code ?? "",
    },
    competition: {
      family: row.match.competition.family,
      name: row.match.competition.name,
      nameJa: row.match.competition.name_ja,
      slug: row.match.competition.slug,
    },
  };
}

export async function getRecentPublishedContentRows(
  client: SupabaseClient<Database>,
  now: Date,
) {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await client
    .from("match_content")
    .select(
      `
        match_id,
        content_type,
        generated_at,
        match:matches!match_content_match_id_fkey (
          id,
          kickoff_at,
          home_team:teams!matches_home_team_id_fkey (
            slug,
            short_code,
            name,
            name_ja
          ),
          away_team:teams!matches_away_team_id_fkey (
            slug,
            short_code,
            name,
            name_ja
          ),
          competition:competitions!matches_competition_id_fkey (
            family,
            slug,
            name,
            name_ja
          )
        )
      `,
    )
    .eq("language", "ja")
    .eq("status", "published")
    .gte("generated_at", since)
    .in("content_type", ["preview", "recap"])
    .order("generated_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []) as unknown as ContentNotificationRow[];
}

export async function sendContentPushNotifications(
  now = new Date(),
  client: SupabaseClient<Database> = getSupabaseServerClient(),
): Promise<PushCronSummary> {
  const rows = await getRecentPublishedContentRows(client, now);
  const loggedKeys = await getLoggedKeys(
    client,
    rows.map((row) => row.match_id),
    ["preview", "recap"],
  );
  let summary = { ...EMPTY_SUMMARY };
  const notificationsByToken = new Map<string, number>();
  const orderedRows = [...rows].sort((a, b) => {
    if (a.content_type !== b.content_type) {
      return a.content_type === "recap" ? -1 : 1;
    }

    if (a.content_type === "preview" && b.content_type === "preview") {
      const aKickoff = Date.parse(a.match?.kickoff_at ?? "");
      const bKickoff = Date.parse(b.match?.kickoff_at ?? "");
      const aOrder = Number.isNaN(aKickoff)
        ? Number.POSITIVE_INFINITY
        : aKickoff;
      const bOrder = Number.isNaN(bKickoff)
        ? Number.POSITIVE_INFINITY
        : bKickoff;

      if (aOrder !== bOrder) {
        return aOrder - bOrder;
      }
    }

    return Date.parse(b.generated_at) - Date.parse(a.generated_at);
  });

  for (const row of orderedRows) {
    const kind = row.content_type;

    if (kind !== "preview" && kind !== "recap") {
      continue;
    }

    if (loggedKeys.has(`${row.match_id}:${kind}`)) {
      summary = addSummary(summary, { skippedAlreadyLogged: 1 });
      continue;
    }

    const match = mapContentRow(row);

    if (!match) {
      summary = addSummary(summary, { failedMatches: 1 });
      continue;
    }

    const kickoffTime = Date.parse(match.kickoffAt);

    if (Number.isNaN(kickoffTime)) {
      summary = addSummary(summary, { failedMatches: 1 });
      continue;
    }

    if (kind === "preview") {
      if (
        now.getTime() < previewNotificationSlot(new Date(kickoffTime)).getTime()
      ) {
        summary = addSummary(summary, { deferredPreviews: 1 });
        continue;
      }

      if (now.getTime() >= kickoffTime) {
        summary = addSummary(summary, { skippedAfterKickoff: 1 });
        continue;
      }
    }

    const tokens = reserveTokensWithinRunLimit(
      await getTokensForMatch(client, match, "notify_content"),
      notificationsByToken,
    );

    try {
      const result = await sendForMatch(client, match, kind, tokens);
      summary = addSummary(summary, {
        deletedInvalidTokens: result.deletedInvalidTokens,
        sentMatches: 1,
        sentNotifications: result.sentNotifications,
      });
    } catch {
      // Expo errors can include device tokens.
      console.error("[push] Failed to send content notification.");
      summary = addSummary(summary, { failedMatches: 1 });
    }
  }

  return summary;
}
