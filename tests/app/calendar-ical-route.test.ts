import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import type { CalendarMatch } from "@/lib/db/queries/matches";

const matchQueryMock = vi.hoisted(() => ({
  getMatchesInRange: vi.fn(),
}));
const competitionQueryMock = vi.hoisted(() => ({
  getCompetitionBySlug: vi.fn(),
}));
const teamQueryMock = vi.hoisted(() => ({ getTeamBySlug: vi.fn() }));
const broadcastQueryMock = vi.hoisted(() => ({
  getMatchBroadcastsForMatches: vi.fn(),
}));

vi.mock("@/lib/db/queries/matches", () => matchQueryMock);
vi.mock("@/lib/db/queries/competitions", () => competitionQueryMock);
vi.mock("@/lib/db/queries/teams", () => teamQueryMock);
vi.mock("@/lib/db/queries/match-broadcasts", () => broadcastQueryMock);
vi.mock("@/lib/site", () => ({
  SITE_URL: "https://www.trylinerugby.com",
}));

function createCalendarMatch(
  overrides: Partial<CalendarMatch> = {},
): CalendarMatch {
  return {
    awayScore: null,
    awayTeam: {
      id: "away-id",
      name: "England",
      nameJa: "イングランド",
      shortCode: "ENG",
      slug: "england",
      worldRanking: null,
    },
    competition: {
      family: "nations-championship",
      id: "competition-id",
      name: "Nations Championship",
      nameJa: null,
      season: "2026",
      slug: "nations-championship",
    },
    hasBroadcasts: false,
    hasPreview: false,
    hasRecap: false,
    homeScore: null,
    homeTeam: {
      id: "home-id",
      name: "Japan",
      nameJa: "日本",
      shortCode: "JPN",
      slug: "japan",
      worldRanking: null,
    },
    id: "match-1",
    kickoffAt: "2026-11-07T10:30:00.000Z",
    kickoffTimeTbd: false,
    poolName: null,
    round: 1,
    roundName: "Round 1",
    status: "scheduled",
    venue: "Tokyo Stadium",
    ...overrides,
  };
}

describe("/api/calendar/[feed].ics", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-10T00:00:00.000Z"));
    broadcastQueryMock.getMatchBroadcastsForMatches.mockResolvedValue(
      new Map(),
    );
    teamQueryMock.getTeamBySlug.mockResolvedValue({
      country: "Japan",
      name: "Japan",
      nameJa: "日本",
      shortCode: "JPN",
      slug: "japan",
    });
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch(),
      createCalendarMatch({
        competition: {
          family: "six-nations",
          id: "six-nations-id",
          name: "Six Nations",
          nameJa: null,
          season: "2027",
          slug: "six-nations-2027",
        },
        id: "match-2",
      }),
    ]);
    competitionQueryMock.getCompetitionBySlug.mockResolvedValue({
      champion: null,
      endDate: "2026-11-28",
      family: "nations-championship",
      id: "competition-id",
      matchCount: 15,
      name: "Nations Championship",
      nameJa: null,
      publishedContentCount: 0,
      season: "2026",
      slug: "nations-championship",
      startDate: "2026-11-07",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("returns an all-match iCal feed with JST event times", async () => {
    const { GET } = await import("@/app/api/calendar/[feed]/route");
    const response = await GET(
      new Request("https://example.com/api/calendar/all.ics"),
      {
        params: Promise.resolve({ feed: "all.ics" }),
      },
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/calendar");
    expect(matchQueryMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-06-26T00:00:00.000Z",
      "2027-07-15T00:00:00.000Z",
    );
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("TZID:Asia/Tokyo");
    expect(body).toContain("DTSTART;TZID=Asia/Tokyo:20261107T193000");
    expect(body).toContain("SUMMARY:日本 vs イングランド");
    expect(body).toContain("URL:https://www.trylinerugby.com/matches/match-1?utm_source=calendar_feed&utm_medium=ical&utm_campaign=all");
  });

  it("uses an all-day event for TBD and preserves UID when the kickoff is announced", async () => {
    const { GET } = await import("@/app/api/calendar/[feed]/route");
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        kickoffAt: "2026-10-09T00:00:00.000Z",
        kickoffTimeTbd: true,
      }),
    ]);
    const request = () =>
      GET(new Request("https://example.com/api/calendar/all.ics"), {
        params: Promise.resolve({ feed: "all.ics" }),
      });
    const body = await (await request()).text();
    expect(body).toContain("DTSTART;VALUE=DATE:20261009");
    expect(body).toContain("DTEND;VALUE=DATE:20261010");
    expect(body).toContain("SUMMARY:日本 vs イングランド（時刻未定）");
    expect(body).toContain("UID:match-1@trylinerugby.com");
    expect(body).not.toContain("20261009T090000");
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        kickoffAt: "2026-10-09T18:00:00.000Z",
        kickoffTimeTbd: false,
      }),
    ]);
    const confirmed = await (await request()).text();
    expect(confirmed).toContain("UID:match-1@trylinerugby.com");
    expect(confirmed).toContain("DTSTART;TZID=Asia/Tokyo:20261010T030000");
    expect(confirmed).not.toContain("（時刻未定）");
  });

  it("filters competition feeds by slug", async () => {
    const { GET } = await import("@/app/api/calendar/[feed]/route");
    const response = await GET(
      new Request("https://example.com/api/calendar/nations-championship.ics"),
      {
        params: Promise.resolve({ feed: "nations-championship.ics" }),
      },
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(competitionQueryMock.getCompetitionBySlug).toHaveBeenCalledWith(
      "nations-championship",
    );
    expect(body).toContain("UID:match-1@trylinerugby.com");
    expect(body).not.toContain("UID:match-2@trylinerugby.com");
  });

  it("returns 404 for unknown competition slugs", async () => {
    competitionQueryMock.getCompetitionBySlug.mockResolvedValue(null);

    const { GET } = await import("@/app/api/calendar/[feed]/route");
    const response = await GET(
      new Request("https://example.com/api/calendar/unknown.ics"),
      {
        params: Promise.resolve({ feed: "unknown.ics" }),
      },
    );

    await expect(response.json()).resolves.toEqual({
      error: "competition_not_found",
    });
    expect(response.status).toBe(404);
  });

  async function getFeed(feed: string) {
    const { GET } = await import("@/app/api/calendar/[feed]/route");
    return GET(new Request(`https://example.com/api/calendar/${feed}`), {
      params: Promise.resolve({ feed }),
    });
  }

  function team(slug: string) {
    return { ...createCalendarMatch().homeTeam, name: slug, nameJa: slug, slug };
  }

  it("includes a team's home and away matches only", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ id: "home" }),
      createCalendarMatch({
        awayTeam: team("japan"),
        homeTeam: team("samoa"),
        id: "away",
      }),
      createCalendarMatch({
        awayTeam: team("france"),
        homeTeam: team("england"),
        id: "other",
      }),
    ]);

    const body = await (await getFeed("team-japan.ics")).text();

    expect(body).toContain("X-WR-CALNAME:Tryline 日本 試合予定");
    expect(body).toContain("UID:home@trylinerugby.com");
    expect(body).toContain("UID:away@trylinerugby.com");
    expect(body).not.toContain("UID:other@trylinerugby.com");
    expect(body).toContain("utm_campaign=team-japan");
  });

  it("returns 404 for an unknown team and an empty calendar without matches", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([]);
    const empty = await getFeed("team-japan.ics");
    expect(empty.status).toBe(200);
    expect(await empty.text()).not.toContain("BEGIN:VEVENT");

    teamQueryMock.getTeamBySlug.mockResolvedValue(null);
    const unknown = await getFeed("team-unknown.ics");
    expect(unknown.status).toBe(404);
    await expect(unknown.json()).resolves.toEqual({ error: "team_not_found" });
  });

  it.each(["all.ics", "nations-championship.ics", "team-japan.ics"])(
    "keeps finished matches without leaking the result (%s)",
    async (feed) => {
      const kickoffAt = "2026-06-27T10:30:00.000Z";
      const timing = (body: string) =>
        body.match(/^(UID|DTSTART|DTEND).*$/gm)?.slice(0, 4);
      matchQueryMock.getMatchesInRange.mockResolvedValue([
        createCalendarMatch({ kickoffAt }),
      ]);
      const before = await (await getFeed(feed)).text();
      matchQueryMock.getMatchesInRange.mockResolvedValue([
        createCalendarMatch({
          awayScore: 22,
          hasRecap: true,
          homeScore: 28,
          kickoffAt,
          status: "finished",
        }),
      ]);
      const after = await (await getFeed(feed)).text();

      expect(before).toContain("試合ページ: ");
      expect(after).toContain("結果と振り返り: ");
      expect(timing(after)).toEqual(timing(before));
      expect(timing(after)).toContain("UID:match-1@trylinerugby.com");
      expect(timing(after)).toContain(
        "DTSTART;TZID=Asia/Tokyo:20260627T193000",
      );
      const readable = after.match(/^(SUMMARY|DESCRIPTION|LOCATION).*$/gm);
      expect(readable?.join("\n")).not.toMatch(/28|22|勝|敗/);
    },
  );

  it("lists broadcasts in display order with a single lookup", async () => {
    const service = (serviceName: string, displayOrder: number) => ({
      displayOrder,
      serviceName,
    });
    broadcastQueryMock.getMatchBroadcastsForMatches.mockResolvedValue(
      new Map([
        [
          "match-1",
          [service("DAZN", 2), service("J SPORTS", 1), service("DAZN", 3)],
        ],
      ]),
    );

    const body = await (await getFeed("all.ics")).text();

    expect(body).toContain("\\n視聴: J SPORTS、DAZN\\n");
    expect(body.match(/視聴:/g)).toHaveLength(1);
    expect(
      broadcastQueryMock.getMatchBroadcastsForMatches,
    ).toHaveBeenCalledTimes(1);
  });

  it("still serves the feed when the broadcast lookup fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockReturnValue(undefined);
    broadcastQueryMock.getMatchBroadcastsForMatches.mockRejectedValue(
      new Error("down"),
    );

    const response = await getFeed("all.ics");
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain("会場: Tokyo Stadium");
    expect(body).not.toContain("視聴:");
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it.each([
    ["cancelled", "CANCELLED", "【中止】"],
    ["postponed", "TENTATIVE", "【延期】"],
  ] as const)("marks %s matches", async (status, icsStatus, prefix) => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ status }),
    ]);
    const body = await (await getFeed("all.ics")).text();
    expect(body).toContain(`STATUS:${icsStatus}`);
    expect(body).toContain(`SUMMARY:${prefix}日本 vs イングランド`);
  });

  it("does not return an empty calendar when the match lookup fails", async () => {
    matchQueryMock.getMatchesInRange.mockRejectedValue(new Error("down"));
    await expect(getFeed("all.ics")).rejects.toThrow("down");
  });
});
