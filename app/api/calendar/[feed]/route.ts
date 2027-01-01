import { NextResponse } from "next/server";

import { buildMatchCalendarIcs } from "@/lib/calendar/ical";
import { ALL_MATCHES_FEED, TEAM_FEED_PREFIX } from "@/lib/calendar/subscribe";
import { getCompetitionBySlug } from "@/lib/db/queries/competitions";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getMatchesInRange } from "@/lib/db/queries/matches";
import { getTeamBySlug } from "@/lib/db/queries/teams";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { getTeamDisplayName } from "@/lib/format/team";

import type { CalendarMatch } from "@/lib/db/queries/matches";

const FEED_PAST_DAYS = 14;
const FEED_WINDOW_DAYS = 370;
const DAY_MS = 24 * 60 * 60 * 1000;

type RouteContext = {
  params: Promise<{ feed: string }>;
};

type FeedDefinition = {
  includes: (match: CalendarMatch) => boolean;
  title: string;
};

function parseFeedParam(feed: string): string | null {
  if (!feed.endsWith(".ics")) {
    return null;
  }

  const slug = feed.slice(0, -".ics".length);

  return slug.length > 0 ? slug : null;
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}

async function resolveFeed(slug: string): Promise<FeedDefinition | string> {
  if (slug === ALL_MATCHES_FEED) {
    return { includes: () => true, title: "Tryline 全大会 試合予定" };
  }

  if (slug.startsWith(TEAM_FEED_PREFIX)) {
    const team = await getTeamBySlug(slug.slice(TEAM_FEED_PREFIX.length));

    return team
      ? {
          includes: (match: CalendarMatch) =>
            match.homeTeam.slug === team.slug ||
            match.awayTeam.slug === team.slug,
          title: `Tryline ${getTeamDisplayName(team)} 試合予定`,
        }
      : "team_not_found";
  }

  const competition = await getCompetitionBySlug(slug);

  return competition
    ? {
        includes: (match: CalendarMatch) => match.competition.slug === competition.slug,
        title: formatCompetitionTitle(competition, competition.season),
      }
    : "competition_not_found";
}

async function getBroadcastServiceNames(
  matchIds: string[],
): Promise<Map<string, string[]>> {
  try {
    const broadcasts = await getMatchBroadcastsForMatches(matchIds);

    return new Map(
      [...broadcasts].map(([matchId, services]) => [
        matchId,
        [
          ...new Set(
            [...services]
              .sort((left, right) => left.displayOrder - right.displayOrder)
              .map((service) => service.serviceName),
          ),
        ],
      ]),
    );
  } catch (error) {
    console.error("[calendar-feed] broadcasts lookup failed", error);
    return new Map();
  }
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { feed } = await params;
  const slug = parseFeedParam(feed);

  if (!slug) {
    return notFound("invalid_calendar_feed");
  }

  const definition = await resolveFeed(slug);

  if (typeof definition === "string") {
    return notFound(definition);
  }

  const now = Date.now();
  const matches = (
    await getMatchesInRange(
      new Date(now - FEED_PAST_DAYS * DAY_MS).toISOString(),
      new Date(now + FEED_WINDOW_DAYS * DAY_MS).toISOString(),
    )
  ).filter(definition.includes);
  const ics = buildMatchCalendarIcs(matches, {
    broadcastServicesByMatchId: await getBroadcastServiceNames(
      matches.map((match) => match.id),
    ),
    campaign: slug,
    title: definition.title,
  });

  return new Response(ics, {
    headers: {
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
      "Content-Disposition": `inline; filename="tryline-${slug}.ics"`,
      "Content-Type": "text/calendar; charset=utf-8",
    },
  });
}
