import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cache/public-data", () => ({
  PUBLIC_DATA_CACHE_TAGS: {
    content: "public-data:content",
    matches: "public-data:matches",
  },
  revalidatePublicData: vi.fn(),
}));

const assembleMock = vi.hoisted(() => ({
  assembleMatchContentInput: vi.fn(),
  computeScoreTimeline: vi.fn(),
}));

const extractFactsMock = vi.hoisted(() => ({
  extractTacticalPoints: vi.fn(),
}));

const generateNarrativeMock = vi.hoisted(() => ({
  generateNarrative: vi.fn(),
  NARRATIVE_GENERATION_ATTEMPTS: 1,
  reviseNarrativeLength: vi.fn(),
}));

const qaMock = vi.hoisted(() => ({
  applyEntityGroundingQaGuard: vi.fn(
    (result: { verdict: string }, options: { entityViolations: string[] }) =>
      options.entityViolations.length === 0
        ? result
        : { ...result, verdict: "retry" },
  ),
  DENSITY_PUBLISH_MIN: 4,
  evaluateNarrativeQuality: vi.fn(),
  getDeterministicQaGuardIssues: vi.fn(() => []),
  isContentLengthIssue: vi.fn(() => false),
  isFactualGroundingHardBlock: vi.fn(() => false),
}));

const verifyEntitiesMock = vi.hoisted(() => ({
  verifyNarrativeEntities: vi.fn(),
}));

const dbMock = vi.hoisted(() => ({
  eq: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  limit: vi.fn(),
  maybeSingle: vi.fn(),
  order: vi.fn(),
  select: vi.fn(),
  upsert: vi.fn(),
}));

const indexNowMock = vi.hoisted(() => ({
  submitUrlsToIndexNow: vi.fn(),
}));
const headToHeadQueriesMock = vi.hoisted(() => ({
  countHeadToHeadMatches: vi.fn(),
}));

vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: () => dbMock,
}));

vi.mock("@/lib/llm/stages/assemble", () => assembleMock);
vi.mock("@/lib/llm/stages/extract-facts", () => extractFactsMock);
vi.mock("@/lib/llm/stages/generate-narrative", () => generateNarrativeMock);
vi.mock("@/lib/llm/stages/qa", () => qaMock);
vi.mock("@/lib/llm/stages/verify-entities", () => verifyEntitiesMock);
vi.mock("@/lib/llm/notify", () => ({
  notifyContentRejected: vi.fn(),
  notifyCostAlert: vi.fn(),
  notifyEventIntegrityMismatch: vi.fn(),
}));
vi.mock("@/lib/seo/indexnow", () => indexNowMock);
vi.mock("@/lib/db/queries/matches", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/queries/matches")>();

  return { ...actual, ...headToHeadQueriesMock };
});

import { generateMatchContent } from "@/lib/llm/pipeline";

import type { AssembledContentInputWithEventIntegrity } from "@/lib/llm/stages/assemble";

const assembledWithoutEvents: AssembledContentInputWithEventIntegrity = {
  competition_standings: [],
  h2h_last_5: [],
  injuries: {
    away: [],
    home: [],
  },
  key_stats: {
    away: {
      avg_points_against_last_5: null,
      avg_points_for_last_5: null,
      avg_score_diff_last_5: null,
      result_streak: null, games_counted: 0, wins: 0, losses: 0, draws: 0, current_streak: null,
      win_rate_last_5: null,
    },
    home: {
      avg_points_against_last_5: null,
      avg_points_for_last_5: null,
      avg_score_diff_last_5: null,
      result_streak: null, games_counted: 0, wins: 0, losses: 0, draws: 0, current_streak: null,
      win_rate_last_5: null,
    },
    match: {
      late_scoring: false,
      penalty_goal_count: { away: 0, home: 0 },
      try_count: { away: 0, home: 0 },
    },
  },
  match: {
    away_score: 17,
    away_team: null,
    competition: null,
    home_score: 24,
    home_team: null,
    id: "match-1",
    kickoff_at: "2026-01-01T00:00:00.000Z",
    kickoff_at_jst: "2026-01-01 (木) 09:00 JST",
    status: "finished",
    venue: null,
  },
  eventIntegrity: {
    actual: null,
    delta: null,
    eventCount: 0,
    expected: { away: 17, home: 24 },
    reason: "events_unavailable",
    status: "unavailable",
  },
  match_events: [],
  match_phase: null,
  projected_lineups: {
    away: [],
    home: [],
  },
  recent_form: {
    away: [],
    home: [],
  },
  score_timeline: null,
  derived_stats: null,
  team_stats: null,
  sourced_facts: [],
};

const verifiedEventIntegrity = {
  actual: { away: 17, home: 24 },
  delta: { away: 0, home: 0 },
  eventCount: 1,
  expected: { away: 17, home: 24 },
  reason: "verified" as const,
  status: "verified" as const,
};

describe("generateMatchContent recap event guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headToHeadQueriesMock.countHeadToHeadMatches.mockResolvedValue(0);
    dbMock.insert.mockResolvedValue({ error: null });
    dbMock.maybeSingle.mockResolvedValue({ data: null, error: null });
    const existingContentQuery = {
      eq: dbMock.eq,
      maybeSingle: dbMock.maybeSingle,
    };
    const recentContentQuery = {
      eq: vi.fn(),
      order: dbMock.order,
    };
    recentContentQuery.eq.mockReturnValue(recentContentQuery);
    dbMock.order.mockReturnValue({ limit: dbMock.limit });
    dbMock.limit.mockResolvedValue({ data: [], error: null });
    dbMock.eq.mockReturnValue(existingContentQuery);
    dbMock.select.mockImplementation((columns) =>
      columns === "id, content_md" ? recentContentQuery : existingContentQuery,
    );
    dbMock.upsert.mockResolvedValue({ error: null });
    dbMock.from.mockImplementation((table) => table === "matches"
      ? { select: () => ({ eq: () => ({ maybeSingle: dbMock.maybeSingle, single: async () => ({ data: { competition: { family: "six-nations" } }, error: null }) }) }) }
      : { insert: dbMock.insert, select: dbMock.select, upsert: dbMock.upsert });
    assembleMock.assembleMatchContentInput.mockResolvedValue(
      assembledWithoutEvents,
    );
    assembleMock.computeScoreTimeline.mockReturnValue(null);
    verifyEntitiesMock.verifyNarrativeEntities.mockResolvedValue({
      attempts: 1,
      modelVersion: "gpt-4o-mini",
      promptVersion: "entity-verification@1.0.0",
      result: { mentions: [], ungroundedSurfaces: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
  });

  it.each(["ja", "en"] as const)(
    "passes the same usable input to extraction, narrative, QA, and Japanese revision (%s)",
    async (language) => {
      const staleInput = {
        ...assembledWithoutEvents,
        competition_standings: [{ team_name: "古い順位表のチーム" }],
        projected_lineups: {
          away: [
            { is_starter: true, jersey_number: 10, name: "未確定選手", position: "Fly-half" },
          ],
          confirmed: { away: false, home: true },
          home: [
            { is_starter: true, jersey_number: 9, name: "確定選手", position: "Scrum-half" },
          ],
        },
        standings_freshness: {
          away: { expected_played: 2, played: 1 },
          home: { expected_played: 2, played: 1 },
        },
      } as typeof assembledWithoutEvents;
      assembleMock.assembleMatchContentInput.mockResolvedValue(staleInput);
      extractFactsMock.extractTacticalPoints.mockResolvedValue({
        modelVersion: "gpt-4o-mini",
        result: { tactical_points: [] },
        usage: { inputTokens: 1, outputTokens: 1 },
      });
      generateNarrativeMock.generateNarrative.mockResolvedValue({
        content: `# preview\n${"あ".repeat(1500)}`,
        modelVersion: "gpt-4o",
        promptVersion: "preview@3.15.1",
        prompt: "preview prompt",
        usage: { inputTokens: 1, outputTokens: 1 },
      });
      qaMock.evaluateNarrativeQuality
        .mockResolvedValueOnce({
          modelVersion: "gpt-4o-mini",
          result: {
            issues: ["content_length"],
            scores: { factual_grounding: 4, information_density: 2, japanese_quality: 4, tactical_depth: 4 },
            verdict: language === "ja" ? "retry" : "publish",
          },
          usage: { inputTokens: 1, outputTokens: 1 },
        })
        .mockResolvedValue({
          modelVersion: "gpt-4o-mini",
          result: {
            issues: [],
            scores: { factual_grounding: 4, information_density: 4, japanese_quality: 4, tactical_depth: 4 },
            verdict: "publish",
          },
          usage: { inputTokens: 1, outputTokens: 1 },
        });
      qaMock.isContentLengthIssue.mockReturnValue(language === "ja");
      generateNarrativeMock.reviseNarrativeLength.mockResolvedValue({
        content: `# revised\n${"い".repeat(1500)}`,
        modelVersion: "gpt-4o",
        promptVersion: "preview@3.15.1",
        prompt: "revision prompt",
        usage: { inputTokens: 1, outputTokens: 1 },
      });

      await generateMatchContent("match-1", "preview", language, { persist: false });

      const expectedInput = {
        ...staleInput,
        competition_standings: [],
        projected_lineups: {
          ...staleInput.projected_lineups,
          away: [],
        },
      };
      expect(extractFactsMock.extractTacticalPoints).toHaveBeenCalledWith(expectedInput, undefined);
      expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(
        expect.objectContaining({ assembled: expectedInput, language }),
      );
      expect(qaMock.evaluateNarrativeQuality).toHaveBeenCalledWith(
        expect.objectContaining({
          matchContext: expect.objectContaining({
            projected_lineups: expectedInput.projected_lineups,
          }),
        }),
      );
      expect(qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext).not.toHaveProperty(
        "competitionStandings",
      );
      if (language === "ja") {
        expect(generateNarrativeMock.reviseNarrativeLength).toHaveBeenCalledWith(
          expect.objectContaining({ assembled: expectedInput, language }),
        );
      } else {
        expect(generateNarrativeMock.reviseNarrativeLength).not.toHaveBeenCalled();
      }
    },
  );

  it("returns skipped before any LLM stages when recap events are missing", async () => {
    const result = await generateMatchContent("match-1", "recap");

    expect(result).toEqual({
      contentType: "recap",
      matchId: "match-1",
      qa: null,
      skipReason: "events_unavailable",
      status: "skipped",
    });
    expect(dbMock.from).toHaveBeenCalledWith("pipeline_runs");
    expect(dbMock.insert).toHaveBeenCalledTimes(1);
    expect(extractFactsMock.extractTacticalPoints).not.toHaveBeenCalled();
    expect(generateNarrativeMock.generateNarrative).not.toHaveBeenCalled();
    expect(qaMock.evaluateNarrativeQuality).not.toHaveBeenCalled();
  });

  it("stops before every LLM stage and notifies when event totals differ", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembledWithoutEvents,
      match: {
        ...assembledWithoutEvents.match,
        away_score: 0,
        home_score: 8,
        away_team: { name: "Away" },
        home_team: { name: "Home" },
      },
      eventIntegrity: {
        actual: { away: 0, home: 5 },
        delta: { away: 0, home: -3 },
        eventCount: 1,
        expected: { away: 0, home: 8 },
        reason: "score_mismatch",
        status: "mismatch",
      },
      match_events: [],
    });
    assembleMock.computeScoreTimeline.mockReturnValue({
      final_away: 0,
      final_home: 5,
      ht_away: 0,
      ht_home: 5,
      lead_changes: [],
      score_progression: [],
      winning_score: null,
    });
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# recap",
      modelVersion: "gpt-4o",
      promptVersion: "1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-3", "recap");

    expect(result).toEqual({
      contentType: "recap",
      matchId: "match-3",
      qa: null,
      skipReason: "score_mismatch",
      status: "skipped",
    });

    expect(warnSpy).toHaveBeenCalledWith(
      "[score-integrity] event total mismatch",
      {
        awayDelta: 0,
        homeDelta: -3,
        matchId: "match-3",
      },
    );
    expect(dbMock.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        content_type: "recap",
        match_id: "match-3",
        output: {
          awayDelta: 0,
          homeDelta: -3,
          type: "score_event_mismatch",
        },
        stage: 0,
        status: "failed",
      }),
    );
    const notifyModule = await import("@/lib/llm/notify");
    expect(notifyModule.notifyEventIntegrityMismatch).toHaveBeenCalledWith({
      actualAway: 0,
      actualHome: 5,
      competitionLabel: undefined,
      expectedAway: 0,
      expectedHome: 8,
      matchId: "match-3",
      matchLabel: "Home 対 Away",
    });
    expect(extractFactsMock.extractTacticalPoints).not.toHaveBeenCalled();
    expect(generateNarrativeMock.generateNarrative).not.toHaveBeenCalled();
    expect(qaMock.evaluateNarrativeQuality).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it("does not warn when event totals match the final score", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembledWithoutEvents,
      match: {
        ...assembledWithoutEvents.match,
        away_score: 0,
        home_score: 5,
        away_team: { name: "Away" },
        home_team: { name: "Home" },
      },
      eventIntegrity: {
        actual: { away: 0, home: 5 },
        delta: { away: 0, home: 0 },
        eventCount: 1,
        expected: { away: 0, home: 5 },
        reason: "verified",
        status: "verified",
      },
      match_events: [
        {
          minute: 12,
          player_name: "Player One",
          team_name: "Home",
          type: "try",
        },
      ],
      score_timeline: {
        final_away: 0,
        final_home: 5,
        ht_away: 0,
        ht_home: 5,
        lead_changes: [],
        score_progression: [],
        winning_score: null,
      },
    });
    assembleMock.computeScoreTimeline.mockReturnValue({
      final_away: 0,
      final_home: 5,
      ht_away: 0,
      ht_home: 5,
      lead_changes: [],
      score_progression: [],
      winning_score: null,
    });
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# recap",
      modelVersion: "gpt-4o",
      promptVersion: "1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await generateMatchContent("match-4", "recap");

    expect(warnSpy).not.toHaveBeenCalledWith(
      "[score-integrity] event total mismatch",
      expect.anything(),
    );
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(
      expect.objectContaining({
        assembled: expect.objectContaining({
          match_events: [
            expect.objectContaining({ player_name: "Player One", type: "try" }),
          ],
          score_timeline: expect.objectContaining({
            final_away: 0,
            final_home: 5,
          }),
        }),
      }),
    );

    warnSpy.mockRestore();
  });

  it.each([
    { contentType: "preview" as const, h2hCount: 2, includesH2h: true },
    { contentType: "preview" as const, h2hCount: 1, includesH2h: false },
    { contentType: "recap" as const, h2hCount: 2, includesH2h: false },
  ])(
    "includes an H2H IndexNow URL only for preview with at least two matches ($contentType, count=$h2hCount)",
    async ({ contentType, h2hCount, includesH2h }) => {
      headToHeadQueriesMock.countHeadToHeadMatches.mockResolvedValue(h2hCount);
      assembleMock.assembleMatchContentInput.mockResolvedValue({
        ...assembledWithoutEvents,
        eventIntegrity: verifiedEventIntegrity,
        match: {
          ...assembledWithoutEvents.match,
          home_team: {
            country: "Japan",
            english_name: "Japan",
            id: "team-japan",
            name: "日本",
            short_code: "JPN",
            slug: "japan",
          },
          away_team: {
            country: "Wales",
            english_name: "Wales",
            id: "team-wales",
            name: "ウェールズ",
            short_code: "WAL",
            slug: "wales",
          },
        },
      });
      extractFactsMock.extractTacticalPoints.mockResolvedValue({
        modelVersion: "gpt-4o-mini",
        result: { tactical_points: [] },
        usage: { inputTokens: 1, outputTokens: 1 },
      });
      generateNarrativeMock.generateNarrative.mockResolvedValue({
        content: "# test content",
        modelVersion: "gpt-4o",
        promptVersion: "1.0.0",
        usage: { inputTokens: 1, outputTokens: 1 },
      });
      qaMock.evaluateNarrativeQuality.mockResolvedValue({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: [],
          scores: {
            factual_grounding: 4,
            information_density: 4,
            japanese_quality: 4,
            tactical_depth: 4,
          },
          verdict: "publish",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

      await generateMatchContent("match-h2h", contentType);

      const submittedUrls = indexNowMock.submitUrlsToIndexNow.mock.calls[0]?.[0] as
        | string[]
        | undefined;
      expect(submittedUrls).toBeDefined();
      expect(submittedUrls?.includes("https://www.trylinerugby.com/h2h/japan-vs-wales")).toBe(
        includesH2h,
      );
      if (contentType === "preview") {
        expect(headToHeadQueriesMock.countHeadToHeadMatches).toHaveBeenCalledWith(
          "japan",
          "wales",
        );
      } else {
        expect(headToHeadQueriesMock.countHeadToHeadMatches).not.toHaveBeenCalled();
      }
    },
  );

  it("continues publishing and submits other IndexNow URLs when the H2H lookup fails", async () => {
    const lookupError = new Error("database unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    headToHeadQueriesMock.countHeadToHeadMatches.mockRejectedValue(lookupError);
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembledWithoutEvents,
      eventIntegrity: verifiedEventIntegrity,
      match: {
        ...assembledWithoutEvents.match,
        home_team: {
          country: "Japan",
          english_name: "Japan",
          id: "team-japan",
          name: "日本",
          short_code: "JPN",
          slug: "japan",
        },
        away_team: {
          country: "Wales",
          english_name: "Wales",
          id: "team-wales",
          name: "ウェールズ",
          short_code: "WAL",
          slug: "wales",
        },
      },
    });
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# test content",
      modelVersion: "gpt-4o",
      promptVersion: "1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-h2h", "preview");

    expect(result.status).toBe("published");
    expect(indexNowMock.submitUrlsToIndexNow).toHaveBeenCalledWith([
      "https://www.trylinerugby.com/matches/match-h2h",
      "https://www.trylinerugby.com/calendar",
    ]);
    expect(errorSpy).toHaveBeenCalledWith(
      "[content-pipeline] H2H IndexNow lookup failed",
      {
        awayTeamSlug: "wales",
        error: lookupError,
        homeTeamSlug: "japan",
        matchId: "match-h2h",
      },
    );
    errorSpy.mockRestore();
  });

  it("forwards trial model overrides and avoids all pipeline side effects", async () => {
    const trialAssembled = {
      ...assembledWithoutEvents,
      eventIntegrity: verifiedEventIntegrity,
      match_events: [],
    };
    assembleMock.assembleMatchContentInput.mockResolvedValue(trialAssembled);
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      attempts: 1,
      modelVersion: "gpt-6-luna-2026-09-22",
      promptVersion: "extract@1",
      result: { tactical_points: [] },
      usage: { inputTokens: 100, outputTokens: 20 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: `# preview\n${"あ".repeat(1600)}`,
      modelVersion: "gpt-6-sol-2026-09-22",
      promptVersion: "preview@1",
      prompt: "joined prompt",
      usage: { inputTokens: 200, outputTokens: 300 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-6-luna-2026-09-22",
      promptVersion: "qa@1",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 150, outputTokens: 30 },
    });

    const result = await generateMatchContent("trial-match", "preview", "ja", {
      models: { fast: "gpt-6-luna", narrative: "gpt-6-sol" },
      persist: false,
      comparisonQaModel: "gpt-5.6-luna",
    });

    expect(dbMock.insert).not.toHaveBeenCalled();
    expect(dbMock.upsert).not.toHaveBeenCalled();
    expect(indexNowMock.submitUrlsToIndexNow).not.toHaveBeenCalled();
    const notifyModule = await import("@/lib/llm/notify");
    expect(notifyModule.notifyContentRejected).not.toHaveBeenCalled();
    expect(notifyModule.notifyCostAlert).not.toHaveBeenCalled();

    expect(extractFactsMock.extractTacticalPoints).toHaveBeenCalledWith(
      trialAssembled,
      "gpt-6-luna",
    );
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(
      expect.objectContaining({ model: "gpt-6-sol" }),
    );
    expect(verifyEntitiesMock.verifyNarrativeEntities).toHaveBeenCalledWith(
      expect.objectContaining({ model: "gpt-6-luna" }),
    );
    expect(qaMock.evaluateNarrativeQuality).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ model: "gpt-6-luna" }),
    );
    expect(qaMock.evaluateNarrativeQuality).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ model: "gpt-5.6-luna" }),
    );
    expect(result.trial?.comparisonQa?.verdict).toBe("publish");
    expect(result.trial?.stageMetrics.map((stage) => stage.name)).toEqual([
      "extract-facts",
      "generate-narrative",
      "qa",
      "verify-entities",
      "comparison-qa",
    ]);
  });

  it("submits published league-one recap urls to IndexNow after persistence", async () => {
    dbMock.maybeSingle.mockResolvedValue({
      data: { external_ids: { wikipedia_round: "3" } },
      error: null,
    });
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembledWithoutEvents,
      eventIntegrity: verifiedEventIntegrity,
      match: {
        ...assembledWithoutEvents.match,
        competition: {
          family: "league-one",
          id: "competition-1",
          name: "Japan Rugby League One",
          season: "2025-26",
        },
      },
      match_events: [
        {
          minute: 12,
          player_name: "Player One",
          team_name: "Home",
          type: "try",
        },
      ],
    });
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# recap",
      modelVersion: "gpt-4o",
      promptVersion: "1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-2", "recap");

    expect(result.status).toBe("published");
    expect("skipReason" in result).toBe(false);
    expect(dbMock.upsert).toHaveBeenCalled();
    expect(indexNowMock.submitUrlsToIndexNow).toHaveBeenCalledWith([
      "https://www.trylinerugby.com/matches/match-2",
      "https://www.trylinerugby.com/c/league-one/2025-26",
      "https://www.trylinerugby.com/c/league-one/2025-26/round/3",
      "https://www.trylinerugby.com/calendar",
      "https://www.trylinerugby.com/matches/match-2/en",
    ]);
  });

  it("keeps low-density published recap QA as draft", async () => {
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembledWithoutEvents,
      eventIntegrity: verifiedEventIntegrity,
      match_events: [
        {
          minute: 12,
          player_name: "Player One",
          team_name: "Home",
          type: "try",
        },
      ],
    });
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# recap",
      modelVersion: "gpt-4o",
      promptVersion: "1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 4,
          information_density: 3,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-3", "recap", "ja");

    expect(result.status).toBe("draft");
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ status: "draft" }),
      expect.any(Object),
    );
    expect(indexNowMock.submitUrlsToIndexNow).not.toHaveBeenCalled();
  });

  it("requires persist false whenever an experiment option is specified", async () => {
    await expect(generateMatchContent("m", "preview", "ja", { promptVariant: "A" })).rejects.toThrow(/persist: false/);
    await expect(generateMatchContent("m", "preview", "ja", { frozenInput: { assembled: assembledWithoutEvents, tacticalPoints: [] } })).rejects.toThrow(/persist: false/);
    await expect(generateMatchContent("m", "preview", "ja", { trialFirstAttemptOnly: true })).rejects.toThrow(/persist: false/);
    expect(assembleMock.assembleMatchContentInput).not.toHaveBeenCalled();
  });

  it("uses frozen input without assembly or extraction and returns prompt hashes", async () => {
    const frozenAssembled = { ...assembledWithoutEvents, eventIntegrity: verifiedEventIntegrity };
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: `# preview\n${"あ".repeat(1600)}`,
      modelVersion: "gpt-5.6-terra-2026-09-22",
      promptVariant: "B",
      promptVersion: "preview-b@0.1.0",
      prompt: "frozen joined prompt",
      usage: { inputTokens: 200, outputTokens: 300 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-5.6-luna-2026-09-22",
      result: { issues: [], scores: { factual_grounding: 4, information_density: 4, japanese_quality: 4, tactical_depth: 4 }, verdict: "publish" },
      usage: { inputTokens: 10, outputTokens: 2 },
    });
    const result = await generateMatchContent("trial-match", "preview", "ja", {
      persist: false,
      promptVariant: "B",
      frozenInput: { assembled: frozenAssembled, tacticalPoints: [] },
      trialFirstAttemptOnly: true,
    });

    expect(assembleMock.assembleMatchContentInput).not.toHaveBeenCalled();
    expect(extractFactsMock.extractTacticalPoints).not.toHaveBeenCalled();
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledTimes(1);
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(expect.objectContaining({ promptVariant: "B" }));
    expect(result.trial).toMatchObject({
      promptVariant: "B",
      promptVersion: "preview-b@0.1.0",
      prompt: "frozen joined prompt",
      promptSha256: expect.any(String),
      inputSha256: expect.any(String),
    });
  });

  it("keeps only the first narrative when trialFirstAttemptOnly meets retry QA", async () => {
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# short",
      modelVersion: "gpt-5.6-terra-2026-09-22",
      promptVersion: "preview@3.15.0",
      prompt: "prompt",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-5.6-luna-2026-09-22",
      result: { issues: ["content_length"], scores: { factual_grounding: 4, information_density: 2, japanese_quality: 4, tactical_depth: 4 }, verdict: "retry" },
      usage: { inputTokens: 10, outputTokens: 2 },
    });
    qaMock.isContentLengthIssue.mockReturnValue(true);
    await generateMatchContent("trial-match", "preview", "ja", {
      persist: false,
      trialFirstAttemptOnly: true,
    });
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledTimes(1);
    expect(generateNarrativeMock.reviseNarrativeLength).not.toHaveBeenCalled();
  });
});
