import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FRANCE_KIT, JAPAN_KIT } from "./mobile-api-v1-kits";

const matchesMock = vi.hoisted(() => ({
  getMatchesInRange: vi.fn(),
  getSingleNationCompetitionIds: vi.fn(),
}));

const contentMock = vi.hoisted(() => ({
  getContentStatusForMatches: vi.fn(),
}));

const serverMock = vi.hoisted(() => ({
  getBroadcastUrlsForMatches: vi.fn(),
  getV1BroadcastsForMatches: vi.fn(),
}));

const eventsMock = vi.hoisted(() => ({
  getScoringEventsForMatches: vi.fn(),
}));

vi.mock("@/lib/db/queries/match-events", () => eventsMock);
vi.mock("@/lib/db/queries/matches", () => matchesMock);
vi.mock("@/lib/db/queries/match-content", () => contentMock);
vi.mock("@/lib/api/v1/server", () => serverMock);

const match = {
  awayScore: 17,
  awayTeam: {
    flagCode: "🇫🇷",
    id: "away-id",
    name: "フランス",
    shortCode: "FRA",
    slug: "france",
  },
  competition: {
    family: "six-nations",
    id: "six-nations-2027",
    name: "Six Nations",
    nameJa: "シックスネーションズ",
    season: "2027",
    slug: "six-nations-2027",
  },
  hasPreview: false,
  hasRecap: false,
  homeScore: 24,
  homeTeam: {
    flagCode: "🇯🇵",
    id: "home-id",
    name: "日本",
    shortCode: "JPN",
    slug: "japan",
  },
  id: "match-1",
  kickoffAt: "2026-07-18T10:00:00.000Z",
  poolName: null,
  round: 1,
  roundName: "Round 1",
  status: "finished",
  venue: "国立競技場",
};

describe("GET /api/v1/calendar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-14T03:00:00.000Z"));
    eventsMock.getScoringEventsForMatches.mockResolvedValue({});
    matchesMock.getMatchesInRange.mockResolvedValue([match]);
    matchesMock.getSingleNationCompetitionIds.mockResolvedValue(new Set());
    contentMock.getContentStatusForMatches.mockResolvedValue({
      "match-1": { hasPreview: true, hasRecap: true },
    });
    serverMock.getBroadcastUrlsForMatches.mockResolvedValue(
      new Map([["match-1", "https://example.com/watch"]]),
    );
    serverMock.getV1BroadcastsForMatches.mockResolvedValue(
      new Map([
        [
          "match-1",
          [
            {
              kind: "tv",
              service_name: "WOWOW プライム",
              url: "https://example.com/wowow",
            },
          ],
        ],
      ]),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([false, true])(
    "returns kickoff_time_tbd=%s without changing kickoff_utc",
    async (kickoffTimeTbd) => {
      matchesMock.getMatchesInRange.mockResolvedValue([
        { ...match, kickoffTimeTbd },
      ]);
      const { GET } = await import("@/app/api/v1/calendar/route");
      const response = await GET(
        new Request("http://localhost/api/v1/calendar"),
      );
      const returned = (await response.json()).data.matches[0];
      expect(returned).toMatchObject({
        kickoff_time_tbd: kickoffTimeTbd,
        kickoff_utc: match.kickoffAt,
      });
    },
  );

  it("returns the current JST Monday-to-Sunday week with Japanese names", async () => {
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));

    expect(matchesMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-07-12T15:00:00.000Z",
      "2026-07-19T15:00:00.000Z",
    );
    expect(contentMock.getContentStatusForMatches).toHaveBeenCalledWith([
      "match-1",
    ]);
    expect(response.headers.get("cache-control")).toBe(
      "public, s-maxage=300, stale-while-revalidate=600",
    );
    expect(await response.json()).toEqual({
      data: {
        matches: [
          {
            away_team: {
              badge_text: "FRA",
              color: "#002395",
              flag_code: "🇫🇷",
              id: "away-id",
              kit: FRANCE_KIT,
              name: "フランス",
              poster_name: "フランス",
              score: 17,
              short_code: "FRA",
              slug: "france",
            },
            broadcast_jp_url: "https://example.com/watch",
            competition: {
              name: "シックスネーションズ",
              season: "2027",
              slug: "six-nations-2027",
            },
            has_broadcasts: true,
            has_preview: true,
            has_recap: true,
            home_team: {
              badge_text: "JPN",
              color: "#BC002D",
              flag_code: "🇯🇵",
              id: "home-id",
              kit: JAPAN_KIT,
              name: "日本",
              poster_name: "日本",
              score: 24,
              short_code: "JPN",
              slug: "japan",
            },
            id: "match-1",
            kickoff_utc: "2026-07-18T10:00:00.000Z",
            kickoff_time_tbd: false,
            result_headline: "日本 7点差で勝利",
            round: 1,
            round_name: "Round 1",
            status: "finished",
            venue_ja: "国立競技場",
          },
        ],
      },
      error: null,
      success: true,
    });
  });

  it("writes the headline from the scoring events", async () => {
    const event = (type: string, teamId: string, minute: number) => ({
      minute,
      playerName: "",
      teamId,
      type,
    });
    eventsMock.getScoringEventsForMatches.mockResolvedValue({
      "match-1": [
        event("try", "away-id", 5),
        event("conversion", "away-id", 6),
        event("try", "away-id", 20),
        event("conversion", "away-id", 21),
        event("penalty_goal", "away-id", 30),
        event("try", "home-id", 50),
        event("conversion", "home-id", 51),
        event("try", "home-id", 60),
        event("conversion", "home-id", 61),
        event("try", "home-id", 75),
        event("conversion", "home-id", 76),
        event("penalty_goal", "home-id", 79),
      ],
    });
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));

    expect((await response.json()).data.matches[0].result_headline).toBe(
      "日本 75分に逆転",
    );
    expect(eventsMock.getScoringEventsForMatches).toHaveBeenCalledWith([
      "match-1",
    ]);
  });

  it("has no headline before the match is finished", async () => {
    matchesMock.getMatchesInRange.mockResolvedValue([
      { ...match, awayScore: 3, homeScore: 7, status: "in_progress" },
    ]);
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));

    expect((await response.json()).data.matches[0].result_headline).toBeNull();
    expect(eventsMock.getScoringEventsForMatches).toHaveBeenCalledWith([]);
  });

  it("returns null instead of the Web gray fallback for a colorless team", async () => {
    matchesMock.getMatchesInRange.mockResolvedValue([
      { ...match, homeTeam: { ...match.homeTeam, slug: "us-montauban" } },
    ]);
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));
    const body = await response.json();

    expect(body.data.matches[0].home_team.color).toBeNull();
    expect(body.data.matches[0].away_team.color).toBe("#002395");
  });

  it("returns has_broadcasts false when only the legacy broadcast URL exists", async () => {
    serverMock.getV1BroadcastsForMatches.mockResolvedValue(new Map());

    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));
    const body = await response.json();

    expect(body.data.matches[0]).toMatchObject({
      broadcast_jp_url: "https://example.com/watch",
      has_broadcasts: false,
    });
  });

  it("suppresses flags only for single-nation competitions in a mixed calendar", async () => {
    const leagueOneMatch = {
      ...match,
      competition: {
        ...match.competition,
        id: "league-one-2026",
        name: "Japan Rugby League One",
        nameJa: "リーグワン",
        slug: "league-one-2026",
      },
      id: "league-one-match",
    };
    const superRugbyMatch = {
      ...match,
      awayTeam: { ...match.awayTeam, flagCode: "🇳🇿" },
      competition: {
        ...match.competition,
        id: "super-rugby-pacific-2026",
        name: "Super Rugby Pacific",
        nameJa: "スーパーラグビー・パシフィック",
        slug: "super-rugby-pacific-2026",
      },
      homeTeam: { ...match.homeTeam, flagCode: "🇳🇿" },
      id: "super-rugby-match",
    };
    matchesMock.getMatchesInRange.mockResolvedValue([
      leagueOneMatch,
      superRugbyMatch,
    ]);
    matchesMock.getSingleNationCompetitionIds.mockResolvedValue(
      new Set(["league-one-2026"]),
    );
    contentMock.getContentStatusForMatches.mockResolvedValue({});
    serverMock.getBroadcastUrlsForMatches.mockResolvedValue(new Map());
    serverMock.getV1BroadcastsForMatches.mockResolvedValue(new Map());

    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(new Request("http://localhost/api/v1/calendar"));
    const body = await response.json();

    expect(matchesMock.getSingleNationCompetitionIds).toHaveBeenCalledWith([
      "league-one-2026",
      "super-rugby-pacific-2026",
    ]);
    expect(body.data.matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "league-one-match",
          away_team: expect.objectContaining({
            color: "#002395",
            flag_code: null,
          }),
          home_team: expect.objectContaining({
            color: "#BC002D",
            flag_code: null,
          }),
        }),
        expect.objectContaining({
          id: "super-rugby-match",
          away_team: expect.objectContaining({ flag_code: "🇳🇿" }),
          home_team: expect.objectContaining({ flag_code: "🇳🇿" }),
        }),
      ]),
    );
  });

  it("converts an explicit inclusive JST date range to UTC", async () => {
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/calendar?from=2026-07-13&to=2026-07-19",
      ),
    );

    expect(response.status).toBe(200);
    expect(matchesMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-07-12T15:00:00.000Z",
      "2026-07-19T15:00:00.000Z",
    );
  });

  it.each([
    ["from=2026-07-19&to=2026-07-13", "from must be on or before to"],
    ["from=2026-02-30&to=2026-03-01", "valid ISO 8601 dates"],
    ["from=&to=", "valid ISO 8601 dates"],
    ["from=2026-07-13", "must be provided together"],
    ["from=2026-01-01&to=2026-12-31", "must not exceed 31 days"],
  ])("returns an enveloped 400 for %s", async (query, errorFragment) => {
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(
      new Request(`http://localhost/api/v1/calendar?${query}`),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      data: null,
      error: expect.stringContaining(errorFragment),
      success: false,
    });
    expect(matchesMock.getMatchesInRange).not.toHaveBeenCalled();
  });

  it("uses the short club name when the full name does not fit the app poster", async () => {
    matchesMock.getMatchesInRange.mockResolvedValue([
      {
        ...match,
        awayTeam: {
          ...match.awayTeam,
          name: "ニュージーランド",
          slug: "new-zealand",
        },
        homeTeam: {
          ...match.homeTeam,
          flagCode: null,
          name: "栃木ホンダヒート",
          slug: "honda-heat",
        },
      },
    ]);
    const { GET } = await import("@/app/api/v1/calendar/route");
    const response = await GET(
      new Request(
        "https://x.test/api/v1/calendar?from=2026-07-13&to=2026-07-19",
      ),
    );
    const { matches } = (await response.json()).data;

    expect(matches[0].home_team.poster_name).toBe("栃木H");
    expect(matches[0].away_team.poster_name).toBe("ニュージーランド");
  });
});
