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
  computeScoreTimeline: vi.fn().mockReturnValue(null),
}));

const extractFactsMock = vi.hoisted(() => ({
  extractTacticalPoints: vi.fn(),
}));

const generateNarrativeMock = vi.hoisted(() => ({
  generateNarrative: vi.fn(),
  NARRATIVE_GENERATION_ATTEMPTS: 3,
  reviseNarrativeLength: vi.fn(),
}));

const qaMock = vi.hoisted(() => ({
  applyEntityGroundingQaGuard: vi.fn(
    (
      result: {
        issues: string[];
        scores: {
          factual_grounding: number;
          information_density: number;
          japanese_quality: number;
          tactical_depth: number;
        };
        verdict: string;
      },
      options: {
        entityViolations: string[];
        retryCount: number;
        contentType: string;
      },
    ) =>
      options.entityViolations.length === 0
        ? result
        : {
            ...result,
            issues: [
              ...new Set([
                ...result.issues,
                "入力データに存在しない人名を含む",
              ]),
            ],
            scores: { ...result.scores, factual_grounding: 1 },
            verdict: options.retryCount >= 2 ? "reject" : "retry",
          },
  ),
  DENSITY_PUBLISH_MIN: 4,
  evaluateNarrativeQuality: vi.fn(),
  getDeterministicQaGuardIssues: vi.fn(() => []),
  isContentLengthIssue: vi.fn((result: { issues: string[] }) =>
    result.issues.includes("本文が目標字数の下限未満です"),
  ),
  isFactualGroundingHardBlock: vi.fn(
    (result: { issues: string[]; scores: { factual_grounding: number } }) =>
      result.scores.factual_grounding <= 2 ||
      result.issues.includes("データに存在しない統計値を含む") ||
      result.issues.includes("入力データに存在しない人名を含む"),
  ),
}));

const verifyEntitiesMock = vi.hoisted(() => ({
  verifyNarrativeEntities: vi.fn(),
}));

const notifyMock = vi.hoisted(() => ({
  notifyContentQualityRegression: vi.fn(),
  notifyContentRejected: vi.fn(),
  notifyCostAlert: vi.fn(),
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

vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: () => dbMock,
}));
vi.mock("@/lib/llm/stages/assemble", () => assembleMock);
vi.mock("@/lib/llm/stages/extract-facts", () => extractFactsMock);
vi.mock("@/lib/llm/stages/generate-narrative", () => generateNarrativeMock);
vi.mock("@/lib/llm/stages/qa", () => qaMock);
vi.mock("@/lib/llm/stages/verify-entities", () => verifyEntitiesMock);
vi.mock("@/lib/llm/notify", () => notifyMock);
vi.mock("@/lib/seo/indexnow", () => ({
  submitUrlsToIndexNow: vi.fn(),
}));

import { generateMatchContent } from "@/lib/llm/pipeline";

import type { AssembledContentInput } from "@/lib/llm/types";

const assembled: AssembledContentInput = {
  competition_standings: [],
  h2h_last_5: [],
  injuries: { away: [], home: [] },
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
    away_score: null,
    away_team: null,
    competition: null,
    home_score: null,
    home_team: null,
    id: "match-1",
    kickoff_at: "2026-01-01T00:00:00.000Z",
    kickoff_at_jst: "2026-01-01 (木) 09:00 JST",
    status: "scheduled",
    venue: null,
  },
  match_events: [],
  match_phase: null,
  projected_lineups: { away: [], home: [] },
  recent_form: { away: [], home: [] },
  score_timeline: null,
  derived_stats: null,
  team_stats: null,
  sourced_facts: [],
};

const qaScores = {
  factual_grounding: 5,
  information_density: 5,
  japanese_quality: 5,
  tactical_depth: 5,
};
const assembledWithEvents: AssembledContentInput = {
  ...assembled,
  match: {
    ...assembled.match,
    away_score: 17,
    home_score: 24,
    status: "finished",
  },
  match_events: [
    {
      minute: 12,
      player_name: "Player One",
      team_name: "Home",
      type: "try",
    },
  ],
};

describe("generateMatchContent length revision", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    assembleMock.assembleMatchContentInput.mockResolvedValue(assembled);
    extractFactsMock.extractTacticalPoints.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: { tactical_points: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    verifyEntitiesMock.verifyNarrativeEntities.mockResolvedValue({
      attempts: 1,
      modelVersion: "gpt-4o-mini",
      promptVersion: "entity-verification@1.0.0",
      result: { mentions: [], ungroundedSurfaces: [] },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "# short",
      modelVersion: "gpt-4o",
      promptVersion: "preview@3.6.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    generateNarrativeMock.reviseNarrativeLength.mockResolvedValue({
      content: `# revised\n${"あ".repeat(1500)}`,
      modelVersion: "gpt-4o",
      promptVersion: "preview@3.6.0+length-revision@1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
  });

  it("revises short Japanese content once before publishing", async () => {
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: { ...qaScores, information_density: 2 },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: [],
          scores: qaScores,
          verdict: "publish",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("published");
    expect(generateNarrativeMock.reviseNarrativeLength).toHaveBeenCalledTimes(
      1,
    );
    expect(qaMock.evaluateNarrativeQuality).toHaveBeenCalledTimes(2);
    expect(notifyMock.notifyContentQualityRegression).not.toHaveBeenCalled();
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        content_md: expect.stringContaining("# revised"),
        prompt_version: "preview@3.6.0+length-revision@1.0.0",
        status: "published",
      }),
      expect.any(Object),
    );
    expect(verifyEntitiesMock.verifyNarrativeEntities).toHaveBeenCalledTimes(2);
  });

  it("notifies when a published regeneration lowers any QA score", async () => {
    dbMock.maybeSingle.mockResolvedValue({
      data: {
        content_md: "あ".repeat(1944),
        qa_scores: {
          scores: {
            factual_grounding: 4,
            information_density: 5,
            japanese_quality: 4,
            tactical_depth: 3,
          },
        },
        status: "published",
      },
      error: null,
    });
    generateNarrativeMock.generateNarrative.mockResolvedValue({
      content: "あ".repeat(1844),
      modelVersion: "gpt-4o",
      promptVersion: "preview@3.6.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: {
          factual_grounding: 3,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await generateMatchContent("match-1", "preview", "ja");

    expect(notifyMock.notifyContentQualityRegression).toHaveBeenCalledWith(
      expect.objectContaining({
        currentContentLength: 1844,
        currentScores: expect.objectContaining({
          factual_grounding: 3,
          information_density: 4,
        }),
        previousContentLength: 1944,
        previousScores: expect.objectContaining({
          factual_grounding: 4,
          information_density: 5,
        }),
      }),
    );
  });

  it("passes the same assembled match metadata and form values to QA", async () => {
    const assembledWithForm: AssembledContentInput = {
      ...assembled,
      key_stats: {
        ...assembled.key_stats,
        away: {
          ...assembled.key_stats.away,
          avg_points_against_last_5: 24.6,
          avg_points_for_last_5: 38.4,
          win_rate_last_5: 0.8,
        },
        home: {
          ...assembled.key_stats.home,
          avg_points_against_last_5: 18.2,
          avg_points_for_last_5: 21.4,
          win_rate_last_5: 0.4,
        },
      },
      match: {
        ...assembled.match,
        away_team: {
          country: "New Zealand",
          english_name: "New Zealand",
          id: "away-team",
          name: "New Zealand",
          name_ja: null,
          short_code: "NZL",
        },
        competition: {
          family: null,
          id: "competition-1",
          name: "グレイテスト・ライバルリー2026",
          name_ja: null,
          season: "2026",
          slug: null,
        },
        home_team: {
          country: "South Africa",
          english_name: "Stormers",
          id: "home-team",
          name: "Stormers",
          name_ja: null,
          short_code: "STO",
        },
        venue: "ケープタウン・スタジアム",
      },
      japanese_name_glossary: [
        {
          japanese: "ファビアン・ホランド",
          kind: "player",
          source: "Fabian Holland",
        },
      ],
      match_events: [
        {
          minute: 47,
          player_name: "Fabian Holland",
          team_name: "New Zealand",
          type: "try",
        },
      ],
      projected_lineups: {
        away: [],
        confirmed: { away: true, home: true },
        home: [
          {
            is_starter: true,
            jersey_number: 5,
            name: "Fabian Holland",
            position: "RL",
          },
        ],
      },
      recent_form: {
        away: [
          {
            away_score: 17,
            away_team_name: "New Zealand",
            home_score: 47,
            home_team_name: "Italy",
            kickoff_at: "2026-07-01T00:00:00.000Z",
            match_id: "away-win",
            status: "finished",
          },
          {
            away_score: 33,
            away_team_name: "New Zealand",
            home_score: 19,
            home_team_name: "England",
            kickoff_at: "2026-06-01T00:00:00.000Z",
            match_id: "away-loss",
            status: "finished",
          },
        ],
        home: [
          {
            away_score: 20,
            away_team_name: "Bulls",
            home_score: 20,
            home_team_name: "Stormers",
            kickoff_at: "2026-07-01T00:00:00.000Z",
            match_id: "home-draw",
            status: "finished",
          },
          {
            away_score: 12,
            away_team_name: "Lions",
            home_score: 28,
            home_team_name: "Stormers",
            kickoff_at: "2026-06-01T00:00:00.000Z",
            match_id: "home-win",
            status: "finished",
          },
        ],
      },
      score_timeline: {
        final_away: 33,
        final_home: 16,
        ht_away: 12,
        ht_home: 10,
        lead_changes: [],
        score_progression: [
          {
            away: 15,
            home: 16,
            minute: 47,
            player: "Fabian Holland",
            team: "away",
            type: "try",
          },
        ],
        winning_score: null,
      },
    };
    assembleMock.assembleMatchContentInput.mockResolvedValue(assembledWithForm);
    qaMock.evaluateNarrativeQuality.mockResolvedValueOnce({
      modelVersion: "gpt-4o-mini",
      result: { issues: [], scores: qaScores, verdict: "publish" },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await generateMatchContent("match-1", "preview", "ja");

    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(
      expect.objectContaining({ assembled: assembledWithForm }),
    );
    expect(qaMock.evaluateNarrativeQuality).toHaveBeenCalledWith(
      expect.objectContaining({
        matchContext: expect.objectContaining({
          competitionName: assembledWithForm.match.competition?.name,
          formStats: {
            away: {
              avg_points_against_last_5: 24.6,
              avg_points_for_last_5: 38.4,
              record_last_5: "1勝1敗",
              win_rate_last_5: 0.8,
            },
            home: {
              avg_points_against_last_5: 18.2,
              avg_points_for_last_5: 21.4,
              record_last_5: "1勝1分",
              win_rate_last_5: 0.4,
            },
          },
          japanese_name_glossary: assembledWithForm.japanese_name_glossary,
          match_events: assembledWithForm.match_events,
          projected_lineups: assembledWithForm.projected_lineups,
          recent_form: assembledWithForm.recent_form,
          score_timeline: assembledWithForm.score_timeline,
          venue: assembledWithForm.match.venue,
        }),
      }),
    );
    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .recent_form,
    ).toBe(assembledWithForm.recent_form);
    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .projected_lineups?.home,
    ).toBe(assembledWithForm.projected_lineups.home);
    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .match_events,
    ).toBe(assembledWithForm.match_events);
    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .score_timeline,
    ).toBe(assembledWithForm.score_timeline);
  });

  it("passes current standings to QA and excludes stale standings", async () => {
    const currentStandings = [
      {
        bonus_points_losing: 0,
        bonus_points_try: 1,
        drawn: 0,
        lost: 0,
        played: 3,
        points_against: 30,
        points_for: 80,
        position: 1,
        team_name: "Montpellier",
        total_points: 13,
        tries_for: 14,
        won: 3,
      },
    ];
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembled,
      competition_standings: currentStandings,
      standings_freshness: {
        away: { expected_played: 3, played: 3 },
        home: { expected_played: 3, played: 3 },
      },
    });

    await generateMatchContent("match-1", "recap", "ja");

    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .competitionStandings,
    ).toEqual(currentStandings);
  });

  it.each([
    [
      "played is behind",
      {
        away: { expected_played: 3, played: 2 },
        home: { expected_played: 3, played: 3 },
      },
    ],
    [
      "a team played value is missing",
      {
        away: { expected_played: 3, played: null },
        home: { expected_played: 3, played: 3 },
      },
    ],
  ])("does not pass standings to QA when %s", async (_reason, freshness) => {
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembled,
      competition_standings: [
        {
          bonus_points_losing: 0,
          bonus_points_try: 1,
          drawn: 0,
          lost: 0,
          played: 3,
          points_against: 30,
          points_for: 80,
          position: 1,
          team_name: "Montpellier",
          total_points: 13,
          tries_for: 14,
          won: 3,
        },
      ],
      standings_freshness: freshness,
    });

    await generateMatchContent("match-1", "recap", "ja");

    expect(
      qaMock.evaluateNarrativeQuality.mock.calls[0]?.[0].matchContext
        .competitionStandings,
    ).toBeUndefined();
  });

  it("blocks publishing when entity verification finds ungrounded names", async () => {
    verifyEntitiesMock.verifyNarrativeEntities.mockResolvedValue({
      attempts: 1,
      modelVersion: "gpt-4o-mini",
      promptVersion: "entity-verification@1.0.0",
      result: {
        mentions: [
          { matched_entity: null, surface: "アレッサンドロ・ガルビジ" },
        ],
        ungroundedSurfaces: ["アレッサンドロ・ガルビジ"],
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: qaScores,
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("draft");
    expect(result.qa?.issues).toContain("入力データに存在しない人名を含む");
    expect(generateNarrativeMock.generateNarrative).toHaveBeenCalledWith(
      expect.objectContaining({
        entityViolationSurfaces: ["アレッサンドロ・ガルビジ"],
      }),
    );
  });

  it("fails closed when entity verification fails", async () => {
    verifyEntitiesMock.verifyNarrativeEntities.mockRejectedValue(
      new Error("entity verification failed: upstream unavailable"),
    );
    qaMock.evaluateNarrativeQuality.mockResolvedValue({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: qaScores,
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("draft");
    expect(result.qa?.issues).toContain("entity_verification_failed");
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "draft",
      }),
      expect.any(Object),
    );
  });

  it("passes roster fallback lineups to QA as unconfirmed", async () => {
    assembleMock.assembleMatchContentInput.mockResolvedValue({
      ...assembled,
      projected_lineups: {
        away: [
          {
            is_starter: null,
            jersey_number: null,
            name: "Ange Capuozzo",
            position: "Fullback",
          },
        ],
        confirmed: {
          away: false,
          home: false,
        },
        home: [
          {
            is_starter: null,
            jersey_number: null,
            name: "Harumichi Tatekawa",
            position: null,
          },
        ],
      },
    });
    qaMock.evaluateNarrativeQuality.mockResolvedValueOnce({
      modelVersion: "gpt-4o-mini",
      result: {
        issues: [],
        scores: qaScores,
        verdict: "publish",
      },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await generateMatchContent("match-1", "preview", "ja");

    expect(qaMock.evaluateNarrativeQuality).toHaveBeenCalledWith(
      expect.objectContaining({
        hasEvents: false,
        hasLineups: false,
      }),
    );
  });

  it("publishes with warning after the single length revision remains short", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    generateNarrativeMock.reviseNarrativeLength.mockResolvedValue({
      content: "# still short",
      modelVersion: "gpt-4o",
      promptVersion: "preview@3.6.0+length-revision@1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: { ...qaScores, information_density: 2 },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: { ...qaScores, information_density: 2 },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("published");
    expect(result.qa?.issues).toContain(
      "字数下限未達のまま加筆リトライ上限に到達しました",
    );
    expect(generateNarrativeMock.reviseNarrativeLength).toHaveBeenCalledTimes(
      1,
    );
    expect(warnSpy).toHaveBeenCalledWith(
      "[content-pipeline] publishing below length minimum",
      expect.objectContaining({ language: "ja", matchId: "match-1" }),
    );
    warnSpy.mockRestore();
  });

  it("keeps the short baseline when length revision lowers factual grounding", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: {
            ...qaScores,
            factual_grounding: 4,
            information_density: 2,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["データに存在しない統計値を含む"],
          scores: {
            ...qaScores,
            factual_grounding: 1,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("published");
    expect(result.qa?.scores.factual_grounding).toBe(4);
    expect(result.qa?.issues).toContain(
      "加筆リトライで事実根拠が低下したため短い正確な版を採用しました",
    );
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        content_md: "# short",
        prompt_version: "preview@3.6.0",
        status: "published",
      }),
      expect.any(Object),
    );
    expect(warnSpy).toHaveBeenCalledWith(
      "[content-pipeline] discarded length revision with weaker factual grounding",
      expect.objectContaining({
        baselineFactual: 4,
        language: "ja",
        matchId: "match-1",
        revisionFactual: 1,
      }),
    );
    warnSpy.mockRestore();
  });

  it("keeps low-density recap factual fallback as draft", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    assembleMock.assembleMatchContentInput.mockResolvedValue(
      assembledWithEvents,
    );
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: {
            ...qaScores,
            factual_grounding: 4,
            information_density: 3,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["データに存在しない統計値を含む"],
          scores: {
            ...qaScores,
            factual_grounding: 1,
            information_density: 5,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "recap", "ja");

    expect(result.status).toBe("draft");
    expect(result.qa?.scores.information_density).toBe(3);
    expect(result.qa?.issues).toContain(
      "加筆リトライで事実根拠が低下したため短い正確な版を採用しました",
    );
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        content_md: "# short",
        status: "draft",
      }),
      expect.any(Object),
    );
    warnSpy.mockRestore();
  });

  it("keeps low-density recap length fallback as draft", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    assembleMock.assembleMatchContentInput.mockResolvedValue(
      assembledWithEvents,
    );
    generateNarrativeMock.reviseNarrativeLength.mockResolvedValue({
      content: "# still short",
      modelVersion: "gpt-4o",
      promptVersion: "preview@3.6.0+length-revision@1.0.0",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: { ...qaScores, information_density: 3 },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["本文が目標字数の下限未満です"],
          scores: { ...qaScores, information_density: 3 },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "recap", "ja");

    expect(result.status).toBe("draft");
    expect(result.qa?.issues).toContain(
      "字数下限未達のまま加筆リトライ上限に到達しました",
    );
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ status: "draft" }),
      expect.any(Object),
    );
    warnSpy.mockRestore();
  });

  it("does not run length revision when the baseline has a factual hard block", async () => {
    qaMock.evaluateNarrativeQuality
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: [
            "本文が目標字数の下限未満です",
            "データに存在しない統計値を含む",
          ],
          scores: {
            ...qaScores,
            factual_grounding: 1,
            information_density: 2,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["データに存在しない統計値を含む"],
          scores: {
            ...qaScores,
            factual_grounding: 1,
          },
          verdict: "retry",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      })
      .mockResolvedValueOnce({
        modelVersion: "gpt-4o-mini",
        result: {
          issues: ["データに存在しない統計値を含む"],
          scores: {
            ...qaScores,
            factual_grounding: 1,
          },
          verdict: "reject",
        },
        usage: { inputTokens: 1, outputTokens: 1 },
      });

    const result = await generateMatchContent("match-1", "preview", "ja");

    expect(result.status).toBe("draft");
    expect(result.qa?.verdict).toBe("reject");
    expect(generateNarrativeMock.reviseNarrativeLength).not.toHaveBeenCalled();
    const calls = generateNarrativeMock.generateNarrative.mock.calls;
    expect(calls[0]?.[0]).toMatchObject({ qaFeedback: [] });
    expect(calls[1]?.[0]).toMatchObject({
      qaFeedback: ["データに存在しない統計値を含む"],
    });
  });
});
