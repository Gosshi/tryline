import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  competition: null as null | { id: string; season: string; slug: string },
  getSupabaseServerClient: vi.fn(),
  matches: [] as Array<Record<string, unknown>>,
}));

const scraperMocks = vi.hoisted(() => ({
  fetchLeagueOneMatchDetail: vi.fn(),
  fetchLeagueOnePlayoffMatchRefs: vi.fn(),
}));
const eventMocks = vi.hoisted(() => ({ upsertMatchEvents: vi.fn() }));

vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: dbMock.getSupabaseServerClient,
}));
vi.mock("@/lib/scrapers/league-one-match", () => ({
  fetchLeagueOneMatchDetail: scraperMocks.fetchLeagueOneMatchDetail,
}));
vi.mock("@/lib/scrapers/wikipedia-league-one-playoffs", () => ({
  fetchLeagueOnePlayoffMatchRefs: scraperMocks.fetchLeagueOnePlayoffMatchRefs,
}));
vi.mock("@/lib/ingestion/events", () => eventMocks);

function createCompetitionQuery() {
  const query = {
    eq: vi.fn(() => query),
    gte: vi.fn(() => query),
    limit: vi.fn(() => query),
    maybeSingle: vi.fn(() =>
      Promise.resolve({ data: dbMock.competition, error: null }),
    ),
    order: vi.fn(() => query),
    select: vi.fn(() => query),
  };

  return query;
}

function makeMatch(overrides: Record<string, unknown> = {}) {
  return {
    away_score: 0,
    away_team_id: "away",
    competition_id: "competition-1",
    external_ids: { wikipedia_event_id: "match_31135" },
    home_score: 5,
    home_team_id: "home",
    id: "regular-season-match",
    kickoff_at: "2026-12-12T05:00:00Z",
    match_events: [],
    status: "finished",
    ...overrides,
  };
}

async function runRoute() {
  const { POST } =
    await import("@/app/api/cron/fill-league-one-playoff-events/route");
  const pending = POST(
    new Request("http://localhost/api/cron/fill-league-one-playoff-events", {
      headers: { Authorization: "Bearer test-cron-secret" },
      method: "POST",
    }),
  );
  await vi.runAllTimersAsync();
  return pending;
}

describe("/api/cron/fill-league-one-playoff-events", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.resetModules();

    process.env.CRON_SECRET = "test-cron-secret";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    process.env.OPENAI_API_KEY = "";
    process.env.SCRAPER_USER_AGENT = "Tryline Test Bot/1.0 (+test@example.com)";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "";
    process.env.VAPID_PRIVATE_KEY = "";
    process.env.VAPID_PUBLIC_KEY = "";
    process.env.VAPID_SUBJECT = "";
    process.env.WIKIPEDIA_SQUAD_URL =
      "https://en.wikipedia.org/wiki/2025_Six_Nations_Championship_squads";
    dbMock.competition = null;
    dbMock.matches = [];
    scraperMocks.fetchLeagueOnePlayoffMatchRefs.mockResolvedValue([]);
    scraperMocks.fetchLeagueOneMatchDetail.mockResolvedValue({
      events: [
        {
          event_type: "try",
          minute: 1,
          player_name: "Synthetic",
          team_side: "home",
        },
      ],
    });
    eventMocks.upsertMatchEvents.mockResolvedValue({
      inserted: 1,
      rejected: [],
      warnings: [],
    });
    dbMock.getSupabaseServerClient.mockImplementation(() => ({
      from: vi.fn((table: string) => {
        if (table === "competitions") return createCompetitionQuery();
        // Deliberately do not apply DB filters/order: the route must enforce them too.
        const query = {
          eq: vi.fn(() => query),
          not: vi.fn(() => query),
          order: vi.fn(() => query),
          select: vi.fn(() => query),
          then: (resolve: (value: unknown) => unknown) =>
            Promise.resolve({ data: dbMock.matches, error: null }).then(
              resolve,
            ),
        };
        return query;
      }),
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 200 no-op when no active competition is found automatically", async () => {
    const { POST } =
      await import("@/app/api/cron/fill-league-one-playoff-events/route");
    const response = await POST(
      new Request("http://localhost/api/cron/fill-league-one-playoff-events", {
        headers: { Authorization: "Bearer test-cron-secret" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      skipped: "no_active_league_one_competition",
    });
    expect(scraperMocks.fetchLeagueOnePlayoffMatchRefs).not.toHaveBeenCalled();
  });

  it("returns 404 when an explicitly requested season is not found", async () => {
    const { POST } =
      await import("@/app/api/cron/fill-league-one-playoff-events/route");
    const response = await POST(
      new Request("http://localhost/api/cron/fill-league-one-playoff-events", {
        body: JSON.stringify({ season: "2025-26" }),
        headers: {
          Authorization: "Bearer test-cron-secret",
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "league_one_competition_not_found",
    });
    expect(scraperMocks.fetchLeagueOnePlayoffMatchRefs).not.toHaveBeenCalled();
  });

  it("reports rejected playoff events as a failed run", async () => {
    dbMock.competition = {
      id: "competition-1",
      season: "2025-26",
      slug: "league-one-2025-26",
    };
    dbMock.matches = [
      makeMatch({
        external_ids: { wikipedia_event_id: "match_123" },
        id: "match-rejected",
      }),
    ];
    scraperMocks.fetchLeagueOneMatchDetail.mockResolvedValue({
      events: [
        {
          event_type: "try",
          minute: 1,
          player_name: "Synthetic",
          team_side: "home",
        },
      ],
    });
    eventMocks.upsertMatchEvents.mockResolvedValue({
      inserted: 0,
      rejected: [{ detail: "synthetic", reason: "score_mismatch" }],
      warnings: [],
    });
    const response = await runRoute();

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      eventsInserted: 0,
      processed: 0,
      rejections: [
        {
          detail: "synthetic",
          matchId: "match-rejected",
          reason: "score_mismatch",
        },
      ],
    });
  });

  function setActiveCompetition() {
    dbMock.competition = {
      id: "competition-1",
      season: "2026-27",
      slug: "league-one-2026-27",
    };
  }

  it("processes a regular-season match without the playoff list", async () => {
    setActiveCompetition();
    dbMock.matches = [makeMatch()];
    const response = await runRoute();
    expect(response.status).toBe(200);
    expect(
      scraperMocks.fetchLeagueOneMatchDetail,
    ).toHaveBeenCalledExactlyOnceWith(31135);
    expect(eventMocks.upsertMatchEvents).toHaveBeenCalledTimes(1);
    expect(eventMocks.upsertMatchEvents).toHaveBeenCalledWith(
      expect.objectContaining({ matchId: "regular-season-match" }),
    );
    expect(scraperMocks.fetchLeagueOnePlayoffMatchRefs).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      candidates: 1,
      processed: 1,
      eventsInserted: 1,
    });
  });

  it("skips ineligible matches even when the query returns them", async () => {
    setActiveCompetition();
    dbMock.matches = [
      makeMatch({ id: "existing", match_events: [{ id: "e1" }] }),
      makeMatch({ id: "no-id", external_ids: {} }),
      makeMatch({ id: "no-home-score", home_score: null }),
      makeMatch({ id: "no-away-score", away_score: null }),
      makeMatch({ id: "scheduled", status: "scheduled" }),
      makeMatch({ id: "other-competition", competition_id: "other" }),
      makeMatch(),
    ];
    const response = await runRoute();
    expect(
      scraperMocks.fetchLeagueOneMatchDetail,
    ).toHaveBeenCalledExactlyOnceWith(31135);
    await expect(response.json()).resolves.toMatchObject({
      candidates: 1,
      processed: 1,
    });
  });

  it("processes only the six newest eligible matches and reports all ten candidates", async () => {
    setActiveCompetition();
    dbMock.matches = Array.from({ length: 10 }, (_, index) =>
      makeMatch({
        id: `match-${index}`,
        external_ids: { wikipedia_event_id: `match_${31135 + index}` },
        kickoff_at: new Date(Date.UTC(2026, 11, index + 1)).toISOString(),
      }),
    );
    // An ineligible, newer row must not consume any of the six slots.
    dbMock.matches.unshift(
      makeMatch({ kickoff_at: "2026-12-20T00:00:00Z", home_score: null }),
    );
    const response = await runRoute();
    expect(scraperMocks.fetchLeagueOneMatchDetail).toHaveBeenCalledTimes(6);
    expect(
      scraperMocks.fetchLeagueOneMatchDetail.mock.calls.map(([id]) => id),
    ).toEqual([31144, 31143, 31142, 31141, 31140, 31139]);
    await expect(response.json()).resolves.toMatchObject({
      candidates: 10,
      processed: 6,
    });
  });

  it("skips a match whose official page has no events yet", async () => {
    setActiveCompetition();
    dbMock.matches = [makeMatch()];
    scraperMocks.fetchLeagueOneMatchDetail.mockResolvedValue({ events: [] });
    const response = await runRoute();
    expect(response.status).toBe(200);
    expect(eventMocks.upsertMatchEvents).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      candidates: 1,
      skipped: 1,
      processed: 0,
    });
  });

  it("continues after one match fails and reports its official ID", async () => {
    setActiveCompetition();
    dbMock.matches = [
      makeMatch(),
      makeMatch({
        id: "second-match",
        external_ids: { wikipedia_event_id: "match_31136" },
        kickoff_at: "2026-12-11T05:00:00Z",
      }),
    ];
    scraperMocks.fetchLeagueOneMatchDetail.mockRejectedValueOnce(
      new Error("detail unavailable"),
    );
    const response = await runRoute();
    expect(response.status).toBe(200);
    expect(scraperMocks.fetchLeagueOneMatchDetail).toHaveBeenCalledTimes(2);
    expect(eventMocks.upsertMatchEvents).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ matchId: "second-match" }),
    );
    await expect(response.json()).resolves.toMatchObject({
      errors: ["31135: Error: detail unavailable"],
      processed: 1,
    });
  });
});
