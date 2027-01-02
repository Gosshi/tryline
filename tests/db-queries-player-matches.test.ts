import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  results: {} as Record<string, unknown[]>,
}));

vi.mock("@/lib/db/public-server", () => ({
  getSupabasePublicServerClient: () => ({
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq", "in", "or", "order", "limit"]) {
        query[method] = () => query;
      }
      query.then = (resolve: (value: unknown) => unknown) =>
        resolve({ data: state.results[table] ?? [], error: null });
      return query;
    },
  }),
}));

import { getMatchesForPlayer } from "@/lib/db/queries/players";

const team = (slug: string) => ({
  id: `team-${slug}`,
  name: slug,
  name_ja: null,
  short_code: slug.slice(0, 3),
  slug,
});

function lineup(day: number, teamSlug = "home") {
  return {
    is_starter: true,
    jersey_number: 10,
    match: {
      away_score: 7,
      away_team: team("away"),
      competition: { family: "urc", name: "URC", season: "2026-27" },
      home_score: 12,
      home_team: team("home"),
      id: `match-${day}`,
      kickoff_at: new Date(Date.UTC(2026, 0, day)).toISOString(),
      kickoff_time_tbd: false,
      status: "finished",
    },
    team_id: `team-${teamSlug}`,
  };
}

describe("getMatchesForPlayer", () => {
  beforeEach(() => {
    state.results = { players: [{ id: "player-1" }] };
  });

  it("returns the latest 30 matches, newest first, whatever the row order", async () => {
    state.results.match_lineups = Array.from({ length: 40 }, (_, index) =>
      lineup(index + 1),
    );

    const matches = await getMatchesForPlayer("player-1");

    expect(matches).toHaveLength(30);
    expect(matches[0]?.matchId).toBe("match-40");
    expect(matches.at(-1)?.matchId).toBe("match-11");
  });

  it("keeps one row per match and the side the player was on", async () => {
    state.results.match_lineups = [lineup(1, "away"), lineup(1, "away")];

    const matches = await getMatchesForPlayer("player-1");

    expect(matches).toHaveLength(1);
    expect(matches[0]?.playerSide).toBe("away");
  });
});
