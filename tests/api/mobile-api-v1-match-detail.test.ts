import { beforeEach, describe, expect, it, vi } from "vitest";

const matchesMock = vi.hoisted(() => ({
  getMatchById: vi.fn(),
  getNextMatchesForTeams: vi.fn(),
  getRelatedPublishedRecapsForMatch: vi.fn(),
  getSingleNationCompetitionIds: vi.fn(),
}));

const eventsMock = vi.hoisted(() => ({
  getMatchEventsForMatch: vi.fn(),
}));

const lineupsMock = vi.hoisted(() => ({
  getMatchLineupsForMatch: vi.fn(),
}));

const serverMock = vi.hoisted(() => ({
  getBroadcastUrlsForMatches: vi.fn(),
  getV1BroadcastsForMatches: vi.fn(),
}));

const sourcedFactsMock = vi.hoisted(() => ({
  getStorySourcedFactsForMatches: vi.fn(),
}));

const bearerMock = vi.hoisted(() => ({ getUserFromBearer: vi.fn() }));
vi.mock("@/lib/auth/bearer", () => bearerMock);
vi.mock("@/lib/db/queries/matches", () => matchesMock);
vi.mock("@/lib/db/queries/match-events", () => eventsMock);
vi.mock("@/lib/db/queries/match-lineups", () => lineupsMock);
vi.mock("@/lib/api/v1/server", () => serverMock);
vi.mock("@/lib/db/queries/sourced-facts", () => sourcedFactsMock);

const match = {
  awayScore: 0,
  awayTeam: {
    englishName: "France",
    flagCode: "🇫🇷",
    name: "フランス",
    shortCode: "FRA",
    slug: "france",
  },
  awayTeamId: "away-id",
  competition: {
    family: "six-nations",
    id: "competition-1",
    name: "Six Nations",
    nameJa: "シックスネーションズ",
    season: "2027",
    slug: "six-nations-2027",
  },
  homeScore: 5,
  homeTeam: {
    englishName: "Japan",
    flagCode: "🇯🇵",
    name: "日本",
    shortCode: "JPN",
    slug: "japan",
  },
  homeTeamId: "home-id",
  id: "1e74662b-af45-4ef1-b267-156eb87329d5",
  kickoffAt: "2026-07-18T10:00:00.000Z",
  poolName: "Pool A",
  round: 1,
  roundName: "Round 1",
  status: "finished",
  venue: "国立競技場",
};

function eventsWithTotals32To35() {
  const baseEvent = {
    isPenaltyTry: false,
    minute: 12,
    points: null,
  };

  return [
    ...Array.from({ length: 6 }, (_, index) => ({
      ...baseEvent,
      id: `home-try-${index}`,
      playerName: `Home Try ${index}`,
      teamId: "home-id",
      type: "try",
    })),
    {
      ...baseEvent,
      id: "home-conversion",
      playerName: "Home Kicker",
      teamId: "home-id",
      type: "conversion",
    },
    ...Array.from({ length: 7 }, (_, index) => ({
      ...baseEvent,
      id: `away-try-${index}`,
      playerName: `Away Try ${index}`,
      teamId: "away-id",
      type: "try",
    })),
    ...Array.from({ length: 5 }, (_, index) => ({
      ...baseEvent,
      id: `home-card-${index}`,
      playerName: `Home Card ${index}`,
      teamId: "home-id",
      type: "yellow_card",
    })),
  ];
}

describe("GET /api/v1/matches/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    matchesMock.getMatchById.mockResolvedValue(match);
    matchesMock.getNextMatchesForTeams.mockResolvedValue([]);
    matchesMock.getRelatedPublishedRecapsForMatch.mockResolvedValue([]);
    matchesMock.getSingleNationCompetitionIds.mockResolvedValue(new Set());
    eventsMock.getMatchEventsForMatch.mockResolvedValue([
      {
        id: "event-1",
        isPenaltyTry: false,
        minute: 12,
        playerName: "山田 太郎",
        points: 5,
        teamId: "home-id",
        type: "try",
      },
    ]);
    lineupsMock.getMatchLineupsForMatch.mockResolvedValue([
      {
        isStarter: true,
        jerseyNumber: 10,
        playerName: "山田 太郎",
        playerSlug: "taro-yamada",
        position: "Fly-half",
        teamId: "home-id",
      },
    ]);
    serverMock.getBroadcastUrlsForMatches.mockResolvedValue(
      new Map([
        ["1e74662b-af45-4ef1-b267-156eb87329d5", "https://example.com/watch"],
      ]),
    );
    serverMock.getV1BroadcastsForMatches.mockResolvedValue(
      new Map([
        [
          "1e74662b-af45-4ef1-b267-156eb87329d5",
          [
            {
              kind: "tv",
              service_name: "WOWOW プライム",
              url: "https://example.com/wowow",
            },
            {
              kind: "streaming",
              service_name: "J SPORTS オンデマンド",
              url: "https://example.com/jsports",
            },
          ],
        ],
      ]),
    );
    sourcedFactsMock.getStorySourcedFactsForMatches.mockResolvedValue([]);
  });

  it.each([false, true])(
    "returns kickoff_time_tbd=%s without changing kickoff_utc",
    async (kickoffTimeTbd) => {
      matchesMock.getMatchById.mockResolvedValue({ ...match, kickoffTimeTbd });
      const { GET } = await import("@/app/api/v1/matches/[id]/route");
      const response = await GET(
        new Request(
          "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
        ),
        {
          params: Promise.resolve({
            id: "1e74662b-af45-4ef1-b267-156eb87329d5",
          }),
        },
      );
      const returned = (await response.json()).data.match;
      expect(returned).toMatchObject({
        kickoff_time_tbd: kickoffTimeTbd,
        kickoff_utc: match.kickoffAt,
      });
    },
  );

  it("returns match details with events, lineups and broadcast information", async () => {
    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=300");
    expect(body).toMatchObject({
      data: {
        match: {
          away_team: {
            color: "#002395",
            english_name: "France",
            flag_code: "🇫🇷",
            id: "away-id",
            name: "フランス",
            short_code: "FRA",
          },
          broadcast_jp_url: "https://example.com/watch",
          broadcasts: [
            {
              kind: "tv",
              service_name: "WOWOW プライム",
              url: "https://example.com/wowow",
            },
            {
              kind: "streaming",
              service_name: "J SPORTS オンデマンド",
              url: "https://example.com/jsports",
            },
          ],
          competition: {
            name: "シックスネーションズ",
          },
          event_integrity: "verified",
          events: [
            {
              id: "event-1",
              player_name: "山田 太郎",
              team_id: "home-id",
              type: "try",
            },
          ],
          home_team: {
            color: "#BC002D",
            english_name: "Japan",
            flag_code: "🇯🇵",
            id: "home-id",
            name: "日本",
            short_code: "JPN",
          },
          id: "1e74662b-af45-4ef1-b267-156eb87329d5",
          lineups: [
            {
              is_starter: true,
              jersey_number: 10,
              player_name: "山田 太郎",
            },
          ],
          next_team_matches: [],
          related_recaps: [],
          scoring_figure: {
            away: { kicks: [], tries: [] },
            home: {
              kicks: [],
              tries: [
                { converted: false, is_penalty_try: false, minute: 12 },
              ],
            },
          },
        },
      },
      error: null,
      success: true,
    });
    expect(eventsMock.getMatchEventsForMatch).toHaveBeenCalledWith(
      "1e74662b-af45-4ef1-b267-156eb87329d5",
    );
    expect(lineupsMock.getMatchLineupsForMatch).toHaveBeenCalledWith(
      "1e74662b-af45-4ef1-b267-156eb87329d5",
    );
  });

  it("returns mismatch and no events for the contaminated 56–17 match", async () => {
    const matchId = "f01f68e2-bdd6-47c8-8910-0ea37a382b0a";
    matchesMock.getMatchById.mockResolvedValue({
      ...match,
      awayScore: 17,
      homeScore: 56,
      id: matchId,
    });
    eventsMock.getMatchEventsForMatch.mockResolvedValue(
      eventsWithTotals32To35(),
    );

    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(`http://localhost/api/v1/matches/${matchId}`),
      { params: Promise.resolve({ id: matchId }) },
    );
    const body = await response.json();

    expect(body.data.match.event_integrity).toBe("mismatch");
    expect(body.data.match.events).toEqual([]);
    expect(body.data.match.scoring_figure).toBeNull();
    expect(body.data.match.score_facts).toEqual([]);
    expect(body.data.match.publishes_articles).toBe(true);
  });

  it("returns the 19 events when their 32–35 total matches the first match", async () => {
    const matchId = "2c276057-bb3a-4617-a5b1-b7742e65f034";
    matchesMock.getMatchById.mockResolvedValue({
      ...match,
      awayScore: 35,
      homeScore: 32,
      id: matchId,
    });
    eventsMock.getMatchEventsForMatch.mockResolvedValue(
      eventsWithTotals32To35(),
    );

    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(`http://localhost/api/v1/matches/${matchId}`),
      { params: Promise.resolve({ id: matchId }) },
    );
    const body = await response.json();

    expect(body.data.match.event_integrity).toBe("verified");
    expect(body.data.match.events).toHaveLength(19);
  });

  it("returns unavailable without hiding events before the match is finished", async () => {
    matchesMock.getMatchById.mockResolvedValue({
      ...match,
      status: "scheduled",
    });

    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );
    const body = await response.json();

    expect(body.data.match.event_integrity).toBe("unavailable");
    expect(body.data.match.events).toHaveLength(1);
    expect(body.data.match.result_headline).toBeNull();
    expect(body.data.match.scoring_figure).toBeNull();
  });

  it("returns an enveloped 404 when the match does not exist", async () => {
    matchesMock.getMatchById.mockResolvedValue(null);
    const missingId = "00000000-0000-4000-8000-000000000000";

    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(`http://localhost/api/v1/matches/${missingId}`),
      { params: Promise.resolve({ id: missingId }) },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      data: null,
      error: "match not found",
      success: false,
    });
    expect(eventsMock.getMatchEventsForMatch).not.toHaveBeenCalled();
  });

  it("suppresses flags for a single-nation match competition", async () => {
    matchesMock.getSingleNationCompetitionIds.mockResolvedValue(
      new Set(["competition-1"]),
    );
    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );
    const body = await response.json();

    expect(matchesMock.getSingleNationCompetitionIds).toHaveBeenCalledWith([
      "competition-1",
    ]);
    expect(body.data.match).toMatchObject({
      away_team: { color: "#002395", flag_code: null },
      home_team: { color: "#BC002D", flag_code: null },
    });
  });

  it("returns related recaps before deduplicated next matches", async () => {
    const relatedRecap = {
      ...match,
      id: "related-recap",
      kickoffAt: "2026-07-17T10:00:00.000Z",
    };
    const nextMatch = {
      ...match,
      id: "next-match",
      kickoffAt: "2026-07-25T10:00:00.000Z",
    };
    matchesMock.getRelatedPublishedRecapsForMatch.mockResolvedValue([
      relatedRecap,
      match,
    ]);
    matchesMock.getNextMatchesForTeams.mockResolvedValue([
      { match: relatedRecap, teamId: "home-id" },
      { match: nextMatch, teamId: "home-id" },
      { match: nextMatch, teamId: "away-id" },
    ]);
    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );
    const body = await response.json();

    expect(matchesMock.getRelatedPublishedRecapsForMatch).toHaveBeenCalledWith({
      competitionSlug: "six-nations-2027",
      excludeMatchId: "1e74662b-af45-4ef1-b267-156eb87329d5",
      round: 1,
    });
    expect(matchesMock.getNextMatchesForTeams).toHaveBeenCalledWith({
      afterIso: "2026-07-18T10:00:00.000Z",
      excludeMatchId: "1e74662b-af45-4ef1-b267-156eb87329d5",
      teamIds: ["home-id", "away-id"],
    });
    expect(body.data.match.related_recaps).toEqual([
      expect.objectContaining({
        has_recap: true,
        id: "related-recap",
        home_team: expect.objectContaining({ color: "#BC002D" }),
        away_team: expect.objectContaining({ color: "#002395" }),
      }),
    ]);
    expect(body.data.match.next_team_matches).toEqual([
      expect.objectContaining({
        has_recap: false,
        id: "next-match",
        home_team: expect.objectContaining({ color: "#BC002D" }),
        away_team: expect.objectContaining({ color: "#002395" }),
      }),
    ]);
  });

  it("returns only the requested match's pre and post related news", async () => {
    sourcedFactsMock.getStorySourcedFactsForMatches.mockResolvedValue([
      {
        confidence: "high",
        contentType: "preview",
        fact: "試合前の日本語ニュースです。",
        factJa: null,
        fetchedAt: "2026-07-18T09:00:00.000Z",
        id: "pre-fact",
        matchId: "1e74662b-af45-4ef1-b267-156eb87329d5",
        sourceDomain: "preview.example.com",
        sourceUrl: "https://preview.example.com/news",
      },
      {
        confidence: "high",
        contentType: "recap",
        fact: "試合後の日本語ニュースです。",
        factJa: null,
        fetchedAt: "2026-07-18T12:00:00.000Z",
        id: "post-fact",
        matchId: "1e74662b-af45-4ef1-b267-156eb87329d5",
        sourceDomain: "recap.example.com",
        sourceUrl: "https://recap.example.com/news",
      },
      {
        confidence: "high",
        contentType: "preview",
        fact: "別試合のニュースです。",
        factJa: null,
        fetchedAt: "2026-07-18T09:00:00.000Z",
        id: "other-match-fact",
        matchId: "other-match",
        sourceDomain: "other.example.com",
        sourceUrl: "https://other.example.com/news",
      },
    ]);
    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );
    const body = await response.json();

    expect(
      sourcedFactsMock.getStorySourcedFactsForMatches,
    ).toHaveBeenCalledWith(["1e74662b-af45-4ef1-b267-156eb87329d5"]);
    expect(body.data.match.related_news).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          contains_result: false,
          id: "1e74662b-af45-4ef1-b267-156eb87329d5:news:pre-fact",
          source_url: "https://preview.example.com/news",
        }),
        expect.objectContaining({
          contains_result: true,
          id: "1e74662b-af45-4ef1-b267-156eb87329d5:news:post-fact",
          source_url: "https://recap.example.com/news",
        }),
      ]),
    );
    expect(body.data.match.related_news).toHaveLength(2);
  });

  it("returns an empty related_news array when the match has no news", async () => {
    const { GET } = await import("@/app/api/v1/matches/[id]/route");
    const response = await GET(
      new Request(
        "http://localhost/api/v1/matches/1e74662b-af45-4ef1-b267-156eb87329d5",
      ),
      {
        params: Promise.resolve({ id: "1e74662b-af45-4ef1-b267-156eb87329d5" }),
      },
    );

    expect((await response.json()).data.match.related_news).toEqual([]);
  });
});

describe("invalid match ID", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(["abc", "1e74662b-af45-4ef1-b267-156eb87329d"])(
    "returns public 404 for %s before DB or authentication",
    async (id) => {
      const { GET } = await import("@/app/api/v1/matches/[id]/route");
      const response = await GET(
        new Request("http://localhost/api/v1/matches/" + id),
        { params: Promise.resolve({ id }) },
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        data: null,
        error: "match not found",
        success: false,
      });
      expect(response.headers.get("cache-control")).toBe(
        "public, s-maxage=300, stale-while-revalidate=600",
      );
      for (const mocks of [
        matchesMock,
        eventsMock,
        lineupsMock,
        serverMock,
        sourcedFactsMock,
        bearerMock,
      ]) {
        for (const mock of Object.values(mocks))
          expect(mock).not.toHaveBeenCalled();
      }
    },
  );
});

it("preserves the response for a valid missing UUID", async () => {
  vi.clearAllMocks();
  const id = "00000000-0000-4000-8000-000000000000";
  const { GET } = await import("@/app/api/v1/matches/[id]/route");
  matchesMock.getMatchById.mockResolvedValue(null);
  const response = await GET(
    new Request("http://localhost/api/v1/matches/" + id),
    { params: Promise.resolve({ id }) },
  );
  expect(response.status).toBe(404);
  expect(matchesMock.getMatchById).toHaveBeenCalledWith(id);
});
