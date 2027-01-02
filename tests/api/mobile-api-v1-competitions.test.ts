import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const competitionsMock = vi.hoisted(() => ({
  getCompetitionBySlug: vi.fn(),
  listFamilies: vi.fn(),
  listSeasonsByFamily: vi.fn(),
}));

const standingsMock = vi.hoisted(() => ({
  getPoolStandingsForCompetition: vi.fn(),
  getStandingsForCompetition: vi.fn(),
}));

const matchesMock = vi.hoisted(() => ({
  getSingleNationCompetitionIds: vi.fn(),
  listMatchesForCompetition: vi.fn(),
}));

vi.mock("@/lib/db/queries/matches", () => matchesMock);
vi.mock("@/lib/db/queries/competitions", () => competitionsMock);
vi.mock("@/lib/db/queries/standings", () => standingsMock);

const competition = {
  champion: null,
  endDate: "2027-03-20",
  family: "six-nations",
  id: "competition-1",
  matchCount: 15,
  name: "Six Nations",
  nameJa: "シックスネーションズ",
  publishedContentCount: 4,
  season: "2027",
  slug: "six-nations-2027",
  startDate: "2027-02-05",
};

const standing = {
  bonusPointsLosing: 0,
  bonusPointsTry: 1,
  drawn: 0,
  lost: 0,
  played: 1,
  pointsAgainst: 10,
  pointsFor: 24,
  position: 1,
  teamName: "日本",
  teamShortCode: "JPN",
  teamSlug: "japan",
  totalPoints: 5,
  triesFor: 3,
  won: 1,
};

const team = (slug: string, name: string, shortCode: string) => ({
  flagCode: null,
  name,
  shortCode,
  slug,
});

const seasonMatch = {
  awayScore: null,
  awayTeam: team("france", "フランス", "FRA"),
  homeScore: null,
  homeTeam: team("ireland", "アイルランド", "IRE"),
  id: "match-2",
  kickoffAt: "2027-02-13T14:00:00.000Z",
  poolName: null,
  round: 2,
  roundName: null,
  status: "scheduled",
  venue: null,
};

const finishedMatch = {
  ...seasonMatch,
  awayScore: 10,
  homeScore: 20,
  id: "match-1",
  kickoffAt: "2027-02-06T14:00:00.000Z",
  round: 1,
  status: "finished",
};

describe("GET /api/v1/competitions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-02-08T03:00:00.000Z"));
    competitionsMock.listFamilies.mockResolvedValue(["six-nations"]);
    competitionsMock.listSeasonsByFamily.mockResolvedValue([competition]);
    matchesMock.getSingleNationCompetitionIds.mockResolvedValue(new Set());
    matchesMock.listMatchesForCompetition.mockResolvedValue([
      finishedMatch,
      seasonMatch,
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function requestCompetitions() {
    const { GET } = await import("@/app/api/v1/competitions/route");
    return GET();
  }

  it("returns an open season with its teams, progress and next match", async () => {
    const response = await requestCompetitions();

    expect(response.headers.get("cache-control")).toContain("s-maxage=300");
    expect(competitionsMock.listSeasonsByFamily).toHaveBeenCalledWith(
      "six-nations",
    );
    expect(await response.json()).toEqual({
      data: {
        competitions: [
          {
            end_date: "2027-03-20",
            family: "six-nations",
            match_count: 15,
            name: "シックスネーションズ",
            next_match: expect.objectContaining({
              competition_name: "シックスネーションズ",
              id: "match-2",
              round: 2,
            }),
            progress: { completed_rounds: 1, total_rounds: 2 },
            retired: false,
            season: "2027",
            slug: "six-nations-2027",
            start_date: "2027-02-05",
            teams: [
              { ground: expect.any(String), slug: "ireland" },
              { ground: expect.any(String), slug: "france" },
            ],
          },
        ],
      },
      error: null,
      success: true,
    });
  });

  it.each([
    ["finished", { endDate: "2027-02-07" }, false],
    ["retired", { family: "urc" }, true],
    ["not held", { seasonStatus: "not_held" }, false],
    ["empty", { matchCount: 0 }, false],
  ])("does not load matches for a %s season", async (_, change, retired) => {
    competitionsMock.listSeasonsByFamily.mockResolvedValue([
      { ...competition, ...change },
    ]);
    const response = await requestCompetitions();

    expect((await response.json()).data.competitions[0]).toMatchObject({
      next_match: null,
      progress: null,
      retired,
      teams: [],
    });
    expect(matchesMock.listMatchesForCompetition).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/competitions/[slug]/standings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    competitionsMock.getCompetitionBySlug.mockResolvedValue(competition);
    standingsMock.getStandingsForCompetition.mockResolvedValue([standing]);
    standingsMock.getPoolStandingsForCompetition.mockResolvedValue([]);
  });

  async function requestStandings(slug = "six-nations-2027") {
    const { GET } =
      await import("@/app/api/v1/competitions/[slug]/standings/route");

    return GET(
      new Request(`http://localhost/api/v1/competitions/${slug}/standings`),
      { params: Promise.resolve({ slug }) },
    );
  }

  it("returns regular standings with public cache headers", async () => {
    const response = await requestStandings();
    const body = await response.json();

    expect(response.headers.get("cache-control")).toContain("s-maxage=300");
    expect(body).toMatchObject({
      data: {
        competition: {
          name: "シックスネーションズ",
          slug: "six-nations-2027",
        },
        pools: [],
        standings: [
          {
            position: 1,
            team_color: "#BC002D",
            team_name: "日本",
            team_short_code: "JPN",
            team_slug: "japan",
            total_points: 5,
          },
        ],
      },
      error: null,
      success: true,
    });
  });

  it("returns pool standings instead of the flat table for pool competitions", async () => {
    standingsMock.getPoolStandingsForCompetition.mockResolvedValue([
      { poolName: "Pool A", standings: [standing] },
    ]);

    const response = await requestStandings("rwc-2027");
    const body = await response.json();

    expect(body.data.standings).toEqual([]);
    expect(body.data.pools).toEqual([
      {
        pool_name: "Pool A",
        standings: [
          expect.objectContaining({
            position: 1,
            team_name: "日本",
            team_slug: "japan",
            team_color: "#BC002D",
          }),
        ],
      },
    ]);
  });

  it.each([false, true])(
    "returns null identity fields for a missing slug (pools: %s)",
    async (hasPools) => {
      const withoutSlug = { ...standing, teamSlug: undefined };
      standingsMock.getStandingsForCompetition.mockResolvedValue([withoutSlug]);
      standingsMock.getPoolStandingsForCompetition.mockResolvedValue(
        hasPools ? [{ poolName: "Pool A", standings: [withoutSlug] }] : [],
      );
      const response = await requestStandings();
      const body = await response.json();
      const rows = hasPools ? body.data.pools[0].standings : body.data.standings;

      expect(rows[0]).toMatchObject({ team_slug: null, team_color: null });
    },
  );

  it("preserves an unknown team slug and returns a null color", async () => {
    standingsMock.getStandingsForCompetition.mockResolvedValue([
      { ...standing, teamSlug: "us-montauban" },
    ]);
    const response = await requestStandings();
    const body = await response.json();

    expect(body.data.standings[0]).toMatchObject({
      team_slug: "us-montauban",
      team_color: null,
    });
  });

  it("matches the Web behavior with 200 and empty arrays when no standings exist", async () => {
    standingsMock.getStandingsForCompetition.mockResolvedValue([]);

    const response = await requestStandings();

    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      pools: [],
      standings: [],
    });
  });

  it("returns an enveloped 404 for an unknown competition", async () => {
    competitionsMock.getCompetitionBySlug.mockResolvedValue(null);

    const response = await requestStandings("missing");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      data: null,
      error: "competition not found",
      success: false,
    });
    expect(standingsMock.getStandingsForCompetition).not.toHaveBeenCalled();
  });
});
