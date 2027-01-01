import { ALL_MATCHES_FEED } from "@/lib/calendar/subscribe";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { getTeamDisplayName } from "@/lib/format/team";
import { SITE_URL } from "@/lib/site";

import type { CalendarMatch } from "@/lib/db/queries/matches";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DEFAULT_EVENT_DURATION_MS = 2 * 60 * 60 * 1000;

type CalendarFeedOptions = {
  broadcastServicesByMatchId?: Map<string, string[]>;
  campaign?: string;
  generatedAt?: Date;
  siteUrl?: string;
  title?: string;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatUtcDateTime(date: Date): string {
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    "T",
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    "Z",
  ].join("");
}

function formatJstDateTime(date: Date): string {
  const jstDate = new Date(date.getTime() + JST_OFFSET_MS);

  return [
    jstDate.getUTCFullYear(),
    pad(jstDate.getUTCMonth() + 1),
    pad(jstDate.getUTCDate()),
    "T",
    pad(jstDate.getUTCHours()),
    pad(jstDate.getUTCMinutes()),
    pad(jstDate.getUTCSeconds()),
  ].join("");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function cleanUrlBase(siteUrl: string): string {
  return siteUrl.replace(/\/+$/, "");
}

function buildMatchTitle(match: CalendarMatch): string {
  const prefix =
    match.status === "cancelled"
      ? "【中止】"
      : match.status === "postponed"
        ? "【延期】"
        : "";

  return `${prefix}${getTeamDisplayName(match.homeTeam)} vs ${getTeamDisplayName(
    match.awayTeam,
  )}`;
}

function getEventStatus(match: CalendarMatch): string {
  if (match.status === "cancelled") return "CANCELLED";
  if (match.status === "postponed") return "TENTATIVE";
  return "CONFIRMED";
}

function buildMatchUrl(
  siteUrl: string,
  matchId: string,
  campaign: string,
): string {
  const params = new URLSearchParams({
    utm_source: "calendar_feed",
    utm_medium: "ical",
    utm_campaign: campaign,
  });

  return `${siteUrl}/matches/${matchId}?${params.toString()}`;
}

// 録画で見る人に結果が伝わらないよう、点数・勝敗・記事の題名は入れない。
function buildMatchDescription(
  match: CalendarMatch,
  matchUrl: string,
  broadcastServices: string[],
): string {
  const competitionTitle = formatCompetitionTitle(
    match.competition,
    match.competition.season,
  );
  const parts = [
    competitionTitle,
    match.venue ? `会場: ${match.venue}` : null,
    broadcastServices.length > 0
      ? `視聴: ${broadcastServices.join("、")}`
      : null,
    match.status === "finished"
      ? `結果と振り返り: ${matchUrl}`
      : `試合ページ: ${matchUrl}`,
  ].filter(Boolean);

  return parts.join("\n");
}

export function buildMatchCalendarIcs(
  matches: CalendarMatch[],
  options: CalendarFeedOptions = {},
): string {
  const generatedAt = options.generatedAt ?? new Date();
  const siteUrl = cleanUrlBase(options.siteUrl ?? SITE_URL);
  const title = options.title ?? "Tryline 海外ラグビー試合予定";
  const stamp = formatUtcDateTime(generatedAt);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tryline//Match Calendar//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    `X-WR-CALNAME:${escapeIcsText(title)}`,
    "X-WR-TIMEZONE:Asia/Tokyo",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Tokyo",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0900",
    "TZOFFSETTO:+0900",
    "TZNAME:JST",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const match of matches) {
    const kickoff = new Date(match.kickoffAt);
    const matchUrl = buildMatchUrl(
      siteUrl,
      match.id,
      options.campaign ?? ALL_MATCHES_FEED,
    );
    const summary = `${buildMatchTitle(match)}${match.kickoffTimeTbd ? "（時刻未定）" : ""}`;
    const description = buildMatchDescription(
      match,
      matchUrl,
      options.broadcastServicesByMatchId?.get(match.id) ?? [],
    );

    lines.push(
      "BEGIN:VEVENT",
      `UID:${match.id}@trylinerugby.com`,
      `DTSTAMP:${stamp}`,
      ...(match.kickoffTimeTbd
        ? [
            `DTSTART;VALUE=DATE:${formatJstDateTime(kickoff).slice(0, 8)}`,
            `DTEND;VALUE=DATE:${formatJstDateTime(new Date(kickoff.getTime() + 24 * 60 * 60 * 1000)).slice(0, 8)}`,
          ]
        : [
            `DTSTART;TZID=Asia/Tokyo:${formatJstDateTime(kickoff)}`,
            `DTEND;TZID=Asia/Tokyo:${formatJstDateTime(new Date(kickoff.getTime() + DEFAULT_EVENT_DURATION_MS))}`,
          ]),
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `URL:${matchUrl}`,
      `STATUS:${getEventStatus(match)}`,
    );

    if (match.venue) {
      lines.push(`LOCATION:${escapeIcsText(match.venue)}`);
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return `${lines.join("\r\n")}\r\n`;
}
