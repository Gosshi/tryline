import { SITE_URL } from "@/lib/site";

export const ALL_MATCHES_FEED = "all";
export const JAPAN_TEAM_SLUG = "japan";
export const TEAM_FEED_PREFIX = "team-";

export const LEAGUE_ONE_TEAM_SLUGS = [
  "saitama-wild-knights",
  "kubota-spears",
  "toyota-verblitz",
  "tokyo-suntory-sungoliath",
  "kobelco-kobe-steelers",
  "toshiba-brave-lupus",
  "urayasu-d-rocks",
  "canon-eagles",
  "mitsubishi-dynaboars",
  "ricoh-black-rams",
  "shizuoka-blue-revs",
  "honda-heat",
] as const;

export type CalendarSubscription = {
  feed: string;
  /** 見出しの主語。例: 「日本代表」 */
  subject: string;
};

export const JAPAN_SUBSCRIPTION: CalendarSubscription = {
  feed: getTeamCalendarFeed(JAPAN_TEAM_SLUG),
  subject: "日本代表",
};

export const ALL_MATCHES_SUBSCRIPTION: CalendarSubscription = {
  feed: ALL_MATCHES_FEED,
  subject: "全大会",
};

export function getTeamCalendarFeed(teamSlug: string): string {
  return `${TEAM_FEED_PREFIX}${teamSlug}`;
}

export function getTeamSubscription(team: {
  name: string;
  slug: string;
}): CalendarSubscription {
  return team.slug === JAPAN_TEAM_SLUG
    ? JAPAN_SUBSCRIPTION
    : { feed: getTeamCalendarFeed(team.slug), subject: team.name };
}

export function getCalendarSubscribeLinks(feed: string): {
  apple: string;
  google: string;
  url: string;
} {
  const url = `${SITE_URL}/api/calendar/${feed}.ics`;
  const apple = url.replace(/^https?:/, "webcal:");

  return {
    apple,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(apple)}`,
    url,
  };
}
