import { describe, expect, it, vi } from "vitest";

import {
  CONTRADICTED_ZERO_STAT_CLAIM_ISSUE,
  INVALID_MATCH_DURATION_ISSUE,
  containsUnsupportedStatistic,
  PLAYER_STAT_MISMATCH_ISSUE,
  ROSTER_ENUMERATION_ISSUE,
  UNGROUNDED_ENTITY_ISSUE,
  WINNER_MISMATCH_ISSUE,
} from "@/lib/content/fabrication-guard";
import {
  buildFormStatsFactStrings,
  buildTeamStatsFactStrings,
  computeActualWinner,
  evaluateNarrativeQuality,
  getDeterministicQaGuardIssues,
  isFactualGroundingHardBlock,
  resolveVerdict,
} from "@/lib/llm/stages/qa";

const openAIMock = vi.hoisted(() => ({
  createTextResponse: vi.fn(),
}));

vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getServerEnv: () => ({}),
}));
vi.mock("@/lib/llm/openai", () => openAIMock);

const matchContext = {
  awayScore: 17,
  awayTeam: "France",
  homeScore: 24,
  homeTeam: "Ireland",
};
const longJaPreview = "あ".repeat(1500);
const longJaRecap = "あ".repeat(2000);
const passingScores = {
  factual_grounding: 4,
  information_density: 4,
  japanese_quality: 4,
  tactical_depth: 4,
};
const recapWithTurningPoint = `# ターニングポイント\n${longJaRecap}`;
const rosterEnumerationNarrative = [
  "南アフリカは1番オックス・ンチェ、2番マルコム・マークス、3番ウィルコ・ラウを先発させ、4番エベン・エツベト、5番ルアン・ノーチェが続く。",
  "後方には9番グラント・ウィリアムズ、10番サーシャ・ファインバーグ＝ムンゴメズル、12番ダミアン・デアレンデ、13番ジェシー・クリエル、14番チェスリン・コルビ、15番ダミアン・ヴィレムセが並ぶ。",
  "ニュージーランドは1番イーサン・デ・グルート、2番コーディー・テイラー、3番タイレル・ローマックス、4番ジョシュ・ロード、5番ファビアン・ホランドを前列に置き、9番コルテス・ラティマ、10番ボーデン・バレット、12番ジョーディー・バレット、13番リーコ・イオアネを起用する。",
].join("\n").padEnd(1_500, "分析");

const matsunagaMatchEvents = [
  {
    is_penalty_try: false,
    minute: 16,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "try",
  },
  {
    is_penalty_try: false,
    minute: 11,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 16,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 47,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 24,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "penalty_goal",
  },
  {
    is_penalty_try: false,
    minute: 66,
    player_name: "Matsunaga",
    team_name: "Japan",
    type: "penalty_goal",
  },
];

const scotlandKickerEvents = [
  {
    is_penalty_try: false,
    minute: 12,
    player_name: "Jordan",
    team_name: "Scotland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 29,
    player_name: "Jordan",
    team_name: "Scotland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 44,
    player_name: "Jordan",
    team_name: "Scotland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 61,
    player_name: "Burke",
    team_name: "Scotland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 74,
    player_name: "Burke",
    team_name: "Scotland",
    type: "conversion",
  },
];

const frawleyMatchEvents = [
  {
    is_penalty_try: false,
    minute: 9,
    player_name: "Frawley",
    team_name: "Ireland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 34,
    player_name: "Frawley",
    team_name: "Ireland",
    type: "conversion",
  },
  {
    is_penalty_try: false,
    minute: 50,
    player_name: "Frawley",
    team_name: "Ireland",
    type: "conversion",
  },
];

describe("computeActualWinner", () => {
  it("returns the winner side, draw, or null from final scores", () => {
    expect(computeActualWinner(24, 17)).toBe("home");
    expect(computeActualWinner(17, 24)).toBe("away");
    expect(computeActualWinner(20, 20)).toBe("draw");
    expect(computeActualWinner(null, 20)).toBeNull();
    expect(computeActualWinner(20, null)).toBeNull();
  });
});

describe("resolveVerdict", () => {
  it("retries low-density recaps even when other scores pass", () => {
    expect(
      resolveVerdict(
        { ...passingScores, information_density: 3 },
        0,
        false,
        false,
        "recap",
      ),
    ).toBe("retry");
  });

  it("publishes recaps when density is at least 4 and other scores pass", () => {
    expect(resolveVerdict(passingScores, 0, false, false, "recap")).toBe(
      "publish",
    );
  });

  it("keeps preview publish behavior at density 3", () => {
    expect(
      resolveVerdict(
        { ...passingScores, information_density: 3 },
        0,
        false,
        false,
        "preview",
      ),
    ).toBe("publish");
  });
});

describe("buildTeamStatsFactStrings", () => {
  it("allows official team stat percentages through the statistic guard", () => {
    const facts = buildTeamStatsFactStrings({
      away: { lineouts_total: 12, lineouts_won: 10, possession_pct: 42 },
      home: { lineouts_total: 11, lineouts_won: 11, possession_pct: 58 },
    });

    expect(facts).toContain("ホームチームのポゼッション率58%");
    expect(
      containsUnsupportedStatistic(
        "ホームはポゼッション58%で試合を支配した。",
        facts,
      ),
    ).toBe(false);
  });

  it("allows rounded official team stat percentages through the statistic guard", () => {
    const facts = buildTeamStatsFactStrings({
      away: { possession_pct: 43 },
      home: { possession_pct: 58 },
    });

    expect(facts).toContain("ホームチームのポゼッション率58%");
    expect(
      containsUnsupportedStatistic(
        "ホームはポゼッション58%で試合を支配した。",
        facts,
      ),
    ).toBe(false);
  });

  it("allows derived sourced-fact team stats through the statistic guard", () => {
    const facts = buildTeamStatsFactStrings({
      away: {
        lineout_success_pct: 90,
        metres_gained: 400,
        scrum_success_pct: 85,
        turnovers: 10,
      },
      home: {
        lineout_success_pct: 85,
        metres_gained: 350,
        possession_pct: 48,
        scrum_success_pct: 80,
        turnovers: 12,
      },
    });

    expect(facts).toContain("ホームチームのポゼッション率48%");
    expect(facts).toContain("ホームチームのラインアウト成功率85%");
    expect(facts).toContain("ホームチームのスクラム成功率80%");
    expect(facts).toContain("ホームチームのターンオーバー12回");
    expect(facts).toContain("ホームチームの獲得メートル350m");
    expect(facts).toContain("アウェイチームのラインアウト成功率90%");
    expect(facts).toContain("アウェイチームのスクラム成功率85%");
    expect(facts).toContain("アウェイチームのターンオーバー10回");
    expect(facts).toContain("アウェイチームの獲得メートル400m");
    expect(
      containsUnsupportedStatistic("ラインアウトの成功率が高かった。", facts),
    ).toBe(false);
  });
});

describe("buildFormStatsFactStrings", () => {
  it("allows recent win-rate percentages through the statistic guard", () => {
    const facts = buildFormStatsFactStrings({
      away: { win_rate_last_5: 0.2 },
      home: { win_rate_last_5: 0.8 },
    });

    expect(facts).toContain("アウェイチームの勝率20%");
    expect(facts).toContain("アウェイチームの勝率20.0%");
    expect(
      containsUnsupportedStatistic(
        "イングランドは直近5試合で勝率20%と苦戦している。",
        facts,
      ),
    ).toBe(false);
    expect(
      containsUnsupportedStatistic(
        "イングランドは直近5試合で勝率20.0%と苦戦している。",
        facts,
      ),
    ).toBe(false);
  });

  it("does not allow unsupported percentage or success-rate claims", () => {
    const facts = buildFormStatsFactStrings({
      away: { win_rate_last_5: 0.2 },
      home: { win_rate_last_5: null },
    });

    expect(
      containsUnsupportedStatistic(
        "イングランドは直近5試合で勝率20%と苦戦している。",
      ),
    ).toBe(true);
    expect(
      containsUnsupportedStatistic("イングランドの成功率は80%だった。", facts),
    ).toBe(true);
    expect(
      containsUnsupportedStatistic("イングランドの成功率は20%だった。", facts),
    ).toBe(true);
  });
});

describe("isFactualGroundingHardBlock", () => {
  it("treats winner mismatches as factual hard blocks", () => {
    expect(
      isFactualGroundingHardBlock({
        issues: [WINNER_MISMATCH_ISSUE],
        scores: passingScores,
        verdict: "retry",
      }),
    ).toBe(true);
  });

  it("treats contradicted zero stat claims as factual hard blocks", () => {
    expect(
      isFactualGroundingHardBlock({
        issues: [CONTRADICTED_ZERO_STAT_CLAIM_ISSUE],
        scores: passingScores,
        verdict: "retry",
      }),
    ).toBe(true);
  });
});

describe("getDeterministicQaGuardIssues", () => {
  it("includes the roster enumeration guard introduced for Japanese previews", () => {
    expect(
      getDeterministicQaGuardIssues({
        issues: [ROSTER_ENUMERATION_ISSUE],
        scores: passingScores,
        verdict: "retry",
      }),
    ).toEqual([ROSTER_ENUMERATION_ISSUE]);
  });
});

describe("evaluateNarrativeQuality", () => {
  it("returns publish when all scores are >= 3", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 3,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: [],
        verdict: "publish",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("publish");
    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        jsonMode: true,
      }),
    );
  });

  it("uses an explicit QA model override", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 3,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: [],
        verdict: "publish",
      }),
      model: "gpt-6-luna-2026-09-22",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
      model: "gpt-6-luna",
    });

    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({ model: "gpt-6-luna" }),
    );
  });

  it("returns retry when any score <= 2 and retry count < 2", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 2,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: ["x"],
        verdict: "retry",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 1,
    });
    expect(result.result.verdict).toBe("retry");
    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        jsonMode: true,
      }),
    );
  });

  it("treats ungrounded entity violations as a factual hard block", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        verdict: "publish",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      entityViolations: ["アレッサンドロ・ガルビジ"],
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
    });

    expect(result.result.issues).toContain(UNGROUNDED_ENTITY_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("retry");
  });

  it("forces factual grounding failure when stated winner contradicts the score", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedWinner: "home",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext: {
        awayScore: 47,
        awayTeam: "Scotland",
        homeScore: 38,
        homeTeam: "Argentina",
      },
      narrative: `# 試合全体像\n38対47というスコアで進んだ一戦は、結論部分でアルゼンチンが勝利を決定づけたと記述され、最終的に47対38で試合を制したとまとめてしまっている。\n${"あ".repeat(1600)}`,
      retryCount: 0,
    });

    expect(result.result.issues).toContain(WINNER_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("retry");
  });

  it("forces factual grounding failure when zero penalty claims contradict team_stats", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        verdict: "publish",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext: {
        ...matchContext,
        teamStats: {
          away: { penalties_conceded: 9 },
          home: { penalties_conceded: 9 },
        },
      },
      narrative: `# 試合全体像\nアイルランドは反則を犯さず、規律あるプレーで日本を封じ込めた。\n${longJaRecap}`,
      retryCount: 0,
    });

    expect(result.result.issues).toContain(
      CONTRADICTED_ZERO_STAT_CLAIM_ISSUE,
    );
    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("retry");
  });

  it("does not penalize when stated winner matches the actual winner", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedWinner: "home",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext,
      narrative: longJaRecap,
      retryCount: 0,
    });

    expect(result.result.issues).not.toContain(WINNER_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.verdict).toBe("publish");
  });

  it("does not penalize unclear stated winners", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedWinner: "unclear",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext: { ...matchContext, awayScore: 30, homeScore: 20 },
      narrative: longJaRecap,
      retryCount: 0,
    });

    expect(result.result.issues).not.toContain(WINNER_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.verdict).toBe("publish");
  });

  it("does not penalize draw or missing-score matches", async () => {
    for (const context of [
      { ...matchContext, awayScore: 24, homeScore: 24 },
      { ...matchContext, awayScore: null, homeScore: 24 },
    ]) {
      openAIMock.createTextResponse.mockResolvedValueOnce({
        text: JSON.stringify({
          scores: {
            factual_grounding: 5,
            information_density: 5,
            japanese_quality: 5,
            tactical_depth: 5,
          },
          issues: [],
          statedWinner: "away",
        }),
        model: "gpt-4o-mini-2024-07-18",
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      const result = await evaluateNarrativeQuality({
        contentType: "recap",
        matchContext: context,
        narrative: longJaRecap,
        retryCount: 0,
      });

      expect(result.result.issues).not.toContain(WINNER_MISMATCH_ISSUE);
      expect(result.result.scores.factual_grounding).toBe(5);
    }
  });

  it("does not apply the winner mismatch guard to previews", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedWinner: "away",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
    });

    expect(result.result.issues).not.toContain(WINNER_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
  });

  it("flags f56e9ee9 Matsunaga player stat claims that exceed match_events", async () => {
    const callCountBefore = openAIMock.createTextResponse.mock.calls.length;
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedPlayerStats: [
          {
            conversions: 3,
            penaltyGoals: 2,
            playerName: "Matsunaga",
            totalPoints: 20,
            tries: 2,
          },
        ],
        statedWinner: "home",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext: {
        awayScore: 10,
        awayTeam: "Italy",
        homeScore: 27,
        homeTeam: "Japan",
      },
      matchEvents: matsunagaMatchEvents,
      narrative: recapWithTurningPoint,
      retryCount: 0,
    });

    expect(result.result.issues).toContain(PLAYER_STAT_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("retry");
    expect(openAIMock.createTextResponse).toHaveBeenCalledTimes(
      callCountBefore + 1,
    );
  });

  it("ignores kick counts for a team with unnamed kickers but still checks tries", async () => {
    const unnamedKickerEvents = [
      { is_penalty_try: false, minute: 10, player_name: "Test Kicker", team_name: "Home", type: "try" },
      { is_penalty_try: false, minute: 11, player_name: "", team_name: "Home", type: "conversion" },
    ];
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({ scores: passingScores, issues: [], statedPlayerStats: [{ playerName: "Test Kicker", tries: 1, conversions: 1, totalPoints: 7 }] }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    const matching = await evaluateNarrativeQuality({
      contentType: "recap", hasEvents: true,
      matchContext: { awayScore: 0, awayTeam: "Away", homeScore: 7, homeTeam: "Home" },
      matchEvents: unnamedKickerEvents, narrative: recapWithTurningPoint, retryCount: 0,
    });
    expect(matching.result.issues).not.toContain(PLAYER_STAT_MISMATCH_ISSUE);

    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({ scores: passingScores, issues: [], statedPlayerStats: [{ playerName: "Test Kicker", tries: 2 }] }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    const wrongTry = await evaluateNarrativeQuality({
      contentType: "recap", hasEvents: true,
      matchContext: { awayScore: 0, awayTeam: "Away", homeScore: 7, homeTeam: "Home" },
      matchEvents: unnamedKickerEvents, narrative: recapWithTurningPoint, retryCount: 0,
    });
    expect(wrongTry.result.issues).toContain(PLAYER_STAT_MISMATCH_ISSUE);
  });

  it("accepts a player count that covers only part of the match", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({ scores: passingScores, issues: [], statedPlayerStats: [{ playerName: "Test Kicker", conversions: 1 }] }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    const kick = (minute: number) => ({ is_penalty_try: false, minute, player_name: "Test Kicker", team_name: "Home", type: "conversion" });
    const result = await evaluateNarrativeQuality({
      contentType: "recap", hasEvents: true,
      matchContext: { awayScore: 0, awayTeam: "Away", homeScore: 14, homeTeam: "Home" },
      matchEvents: [kick(11), kick(60)], narrative: recapWithTurningPoint, retryCount: 0,
    });
    expect(result.result.issues).not.toContain(PLAYER_STAT_MISMATCH_ISSUE);
  });

  it("sends a draft back when a team total is not in the match data", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({ scores: passingScores, issues: [] }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    const result = await evaluateNarrativeQuality({
      contentType: "preview", matchContext, narrative: longJaPreview, retryCount: 0,
      unsupportedTotals: ["236得点"],
    });
    expect(result.result.verdict).toBe("retry");
    expect(result.result.issues).toContain("試合データに無い数値: 236得点");
  });

  it("still checks kick claims when all team kickers are named", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({ scores: passingScores, issues: [], statedPlayerStats: [{ playerName: "Test Kicker", conversions: 1 }] }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    const result = await evaluateNarrativeQuality({
      contentType: "recap", hasEvents: true,
      matchContext: { awayScore: 0, awayTeam: "Away", homeScore: 7, homeTeam: "Home" },
      matchEvents: [
        { is_penalty_try: false, minute: 10, player_name: "Test Kicker", team_name: "Home", type: "try" },
        { is_penalty_try: false, minute: 11, player_name: "Other Kicker", team_name: "Home", type: "conversion" },
      ], narrative: recapWithTurningPoint, retryCount: 0,
    });
    expect(result.result.issues).toContain(PLAYER_STAT_MISMATCH_ISSUE);
  });

  it("flags 42bebc1f Burton player stat claims when the player has no events", async () => {
    const callCountBefore = openAIMock.createTextResponse.mock.calls.length;
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedPlayerStats: [
          {
            conversions: 5,
            playerName: "バートン",
          },
        ],
        statedWinner: "away",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext: {
        awayScore: 47,
        awayTeam: "Scotland",
        homeScore: 38,
        homeTeam: "Argentina",
      },
      matchEvents: scotlandKickerEvents,
      narrative: recapWithTurningPoint,
      retryCount: 0,
    });

    expect(result.result.issues).toContain(PLAYER_STAT_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("retry");
    expect(openAIMock.createTextResponse).toHaveBeenCalledTimes(
      callCountBefore + 1,
    );
  });

  it("does not flag player stat claims that match the actual event totals", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedPlayerStats: [
          {
            conversions: 3,
            penaltyGoals: 2,
            playerName: "Takuro Matsunaga",
            totalPoints: 17,
            tries: 1,
          },
        ],
        statedWinner: "home",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext: {
        awayScore: 10,
        awayTeam: "Italy",
        homeScore: 27,
        homeTeam: "Japan",
      },
      matchEvents: matsunagaMatchEvents,
      narrative: recapWithTurningPoint,
      retryCount: 0,
    });

    expect(result.result.issues).not.toContain(PLAYER_STAT_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.verdict).toBe("publish");
  });

  it("passes katakana scorer claims when QA resolves them to event player names", async () => {
    const callCountBefore = openAIMock.createTextResponse.mock.calls.length;
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedPlayerStats: [
          {
            conversions: 3,
            playerName: "Frawley",
          },
        ],
        statedWinner: "away",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext: {
        awayScore: 36,
        awayTeam: "Ireland",
        homeScore: 20,
        homeTeam: "Japan",
      },
      matchEvents: frawleyMatchEvents,
      narrative: `# ターニングポイント\nフローリーはコンバージョンを3本成功させ、アイルランドの勝利を支えた。${longJaRecap}`,
      retryCount: 0,
    });

    expect(openAIMock.createTextResponse).toHaveBeenCalledTimes(
      callCountBefore + 1,
    );
    expect(openAIMock.createTextResponse).toHaveBeenLastCalledWith(
      expect.objectContaining({
        input: expect.stringContaining('"Frawley"'),
      }),
    );
    expect(result.result.issues).not.toContain(PLAYER_STAT_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.verdict).toBe("publish");
  });

  it("skips the player stat guard when no quantified claims are extracted", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
        statedPlayerStats: [],
        statedWinner: "home",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext,
      matchEvents: matsunagaMatchEvents,
      narrative: recapWithTurningPoint,
      retryCount: 0,
    });

    expect(result.result.issues).not.toContain(PLAYER_STAT_MISMATCH_ISSUE);
    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.verdict).toBe("publish");
  });

  it("returns retry when tactical depth is <= 2 even if other scores pass", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 4,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 2,
        },
        issues: ["generic"],
        verdict: "publish",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("retry");
  });

  it("returns reject when retry count is already 2", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 2,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: ["x"],
        verdict: "retry",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 2,
    });
    expect(result.result.verdict).toBe("reject");
    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        jsonMode: true,
      }),
    );
  });

  it("caps Japanese preview roster enumeration within the existing retry limit", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      language: "ja",
      matchContext,
      narrative: rosterEnumerationNarrative,
      retryCount: 2,
    });

    expect(result.result.issues).toContain(ROSTER_ENUMERATION_ISSUE);
    expect(result.result.scores.information_density).toBe(2);
    expect(result.result.verdict).toBe("reject");
  });

  it("retries then rejects an invalid match duration at the existing retry limit", async () => {
    openAIMock.createTextResponse.mockResolvedValue({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const narrative =
      "互いの先発構成にどこまで圧力をかけられるかを測る90分となる。".padEnd(
        1_500,
        "分析",
      );
    const retry = await evaluateNarrativeQuality({
      contentType: "preview",
      language: "ja",
      matchContext,
      narrative,
      retryCount: 0,
    });
    const reject = await evaluateNarrativeQuality({
      contentType: "preview",
      language: "ja",
      matchContext,
      narrative,
      retryCount: 2,
    });

    expect(retry.result.issues).toContain(INVALID_MATCH_DURATION_ISSUE);
    expect(retry.result.scores.factual_grounding).toBe(1);
    expect(retry.result.verdict).toBe("retry");
    expect(reject.result.verdict).toBe("reject");
  });

  it.each([
    ["recap", "ja"],
    ["preview", "en"],
  ] as const)(
    "leaves %s %s output unchanged",
    async (contentType, language) => {
      openAIMock.createTextResponse.mockResolvedValueOnce({
        text: JSON.stringify({
          scores: {
            factual_grounding: 5,
            information_density: 5,
            japanese_quality: 5,
            tactical_depth: 5,
          },
          issues: [],
        }),
        model: "gpt-4o-mini-2024-07-18",
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      const result = await evaluateNarrativeQuality({
        contentType,
        language,
        matchContext,
        narrative:
          contentType === "recap"
            ? `# ターニングポイント\n${rosterEnumerationNarrative}`
            : `${rosterEnumerationNarrative}${" analysis".repeat(550)}`,
        retryCount: 0,
      });

      expect(result.result.issues).not.toContain(ROSTER_ENUMERATION_ISSUE);
      expect(result.result.verdict).toBe("publish");
    },
  );

  it("passes match context into the QA prompt", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 3,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: [],
        verdict: "publish",
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext,
      narrative: longJaRecap,
      retryCount: 0,
    });

    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.stringContaining("Ireland 24 — France 17"),
      }),
    );
  });

  it("caps information density when event recap lacks the turning point heading", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext,
      narrative: "# 試合全体像\n本文",
      retryCount: 0,
    });

    expect(result.result.scores.information_density).toBe(2);
    expect(result.result.issues).toContain(
      "ターニングポイントセクションが欠落しています",
    );
  });

  it("forces factual grounding failure when unsupported statistics are present", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext,
      narrative: `# ターニングポイント\nIrelandはスクラム成功率85%でFranceを押し込んだ。${"あ".repeat(
        1600,
      )}`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.issues).toContain("データに存在しない統計値を含む");
    expect(result.result.verdict).not.toBe("publish");
  });

  it("allows supported recent win-rate percentages in recaps", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext: {
        ...matchContext,
        awayTeam: "England",
        formStats: {
          away: { win_rate_last_5: 0.2 },
          home: { win_rate_last_5: null },
        },
      },
      narrative: `# ターニングポイント\nイングランドは直近5試合で勝率20%と苦戦していた。${"あ".repeat(
        2000,
      )}`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.issues).not.toContain(
      "データに存在しない統計値を含む",
    );
    expect(result.result.verdict).toBe("publish");
  });

  it("forces factual grounding failure when player references are ungrounded", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      hasEvents: false,
      hasLineups: false,
      matchContext,
      narrative: `# 見どころ\n${"あ".repeat(
        1500,
      )}\n# セクション2: キープレイヤーとマッチアップ\n山澤拓也（フライハーフ）、中野将伍（センター）、藤原信（スクラムハーフ）が焦点になる。`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.issues).toContain(
      "ラインアップ不在にもかかわらず選手個別言及を含む",
    );
    expect(result.result.verdict).toBe("retry");
  });

  it("rejects ungrounded player references after the final retry", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      hasEvents: false,
      hasLineups: false,
      matchContext,
      narrative: `# 見どころ\n${"あ".repeat(
        1500,
      )}\n# キープレイヤー\n山澤拓也（フライハーフ）が試合を動かす。`,
      retryCount: 2,
    });

    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.verdict).toBe("reject");
  });

  it("allows the same player-reference pattern when lineups are present", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      hasEvents: false,
      hasLineups: true,
      matchContext,
      narrative: `# 見どころ\n${"あ".repeat(
        1500,
      )}\n# キープレイヤー\n山澤拓也（フライハーフ）が試合を動かす。`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.issues).not.toContain(
      "ラインアップ不在にもかかわらず選手個別言及を含む",
    );
    expect(result.result.verdict).toBe("publish");
  });

  it("allows the same player-reference pattern when events are present", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      hasEvents: true,
      hasLineups: false,
      matchContext,
      narrative: `# 見どころ\n${"あ".repeat(
        1500,
      )}\n# キープレイヤー\n山澤拓也（フライハーフ）が試合を動かす。`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.issues).not.toContain(
      "ラインアップ不在にもかかわらず選手個別言及を含む",
    );
    expect(result.result.verdict).toBe("publish");
  });

  it("blocks publishing when factual grounding is <= 2 even if length passes", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 2,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: ["事実根拠が弱い"],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: longJaPreview,
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("retry");
  });

  it("rejects factual hard blocks after the final retry instead of publishing for length", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext,
      narrative: `Franceはスクラム成功率85%でIrelandを押し込んだ。${longJaPreview}`,
      retryCount: 2,
    });

    expect(result.result.scores.factual_grounding).toBe(1);
    expect(result.result.issues).toContain("データに存在しない統計値を含む");
    expect(result.result.verdict).toBe("reject");
  });

  it("allows sourced facts to ground otherwise unsupported statistics", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      matchContext: {
        ...matchContext,
        sourcedFacts: [
          {
            confidence: "high",
            fact: "Ireland had an 85% lineout success rate in the semifinal.",
            source_domain: "rugbypass.com",
            source_url: "https://www.rugbypass.com/news/lineout",
          },
        ],
      },
      narrative: `# 見どころ\nIrelandはラインアウト成功率85%を足場に戦う。${longJaPreview}`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.issues).not.toContain(
      "データに存在しない統計値を含む",
    );
    expect(result.result.verdict).toBe("publish");
  });

  it("caps information density for a short 1107-character recap", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      matchContext,
      narrative: "あ".repeat(1107),
      retryCount: 0,
    });

    expect(result.result.scores.information_density).toBe(2);
    expect(result.result.issues).toContain("本文が目標字数の下限未満です");
  });

  it("gates short Japanese preview content even when model scores are high", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      language: "ja",
      matchContext,
      narrative: "あ".repeat(1499),
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("retry");
    expect(result.result.scores.information_density).toBe(2);
    expect(result.result.issues).toContain("本文が目標字数の下限未満です");
  });

  it("publishes a 650-word English preview without triggering the length gate", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "preview",
      language: "en",
      matchContext,
      narrative: Array.from({ length: 650 }, () => "word").join(" "),
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("publish");
    expect(result.result.issues).not.toContain("本文が目標字数の下限未満です");
  });

  it("publishes a 650-word English recap without triggering the length gate", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      language: "en",
      matchContext,
      narrative: Array.from({ length: 650 }, () => "word").join(" "),
      retryCount: 0,
    });

    expect(result.result.verdict).toBe("publish");
    expect(result.result.issues).not.toContain("本文が目標字数の下限未満です");
  });

  it("does not penalize real score, try, and ranking numbers", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 5,
          japanese_quality: 5,
          tactical_depth: 5,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext,
      narrative: `# ターニングポイント\nIrelandが24-17でFranceに勝ち、トライ数2、順位1位という事実に基づいて整理した。${"あ".repeat(
        2000,
      )}`,
      retryCount: 0,
    });

    expect(result.result.scores.factual_grounding).toBe(5);
    expect(result.result.scores.information_density).toBe(5);
    expect(result.result.issues).not.toContain(
      "データに存在しない統計値を含む",
    );
  });

  it("passes hasEvents into the QA prompt", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      text: JSON.stringify({
        scores: {
          factual_grounding: 3,
          information_density: 3,
          japanese_quality: 3,
          tactical_depth: 3,
        },
        issues: [],
      }),
      model: "gpt-4o-mini-2024-07-18",
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await evaluateNarrativeQuality({
      contentType: "recap",
      hasEvents: true,
      matchContext,
      narrative: `# ターニングポイント\n${longJaRecap}`,
      retryCount: 0,
    });

    expect(openAIMock.createTextResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.stringContaining("## セクション構成チェック"),
      }),
    );
  });
});

describe("LLM-reported length issue stripping", () => {
  it("ignores a self-reported length issue when the measured length meets the minimum", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      model: "gpt-4o-mini",
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        issues: ["本文が目標字数の下限未満です"],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const response = await evaluateNarrativeQuality({
      contentType: "recap",
      language: "ja",
      matchContext,
      narrative: longJaRecap,
      retryCount: 0,
    });

    expect(response.result.issues).not.toContain(
      "本文が目標字数の下限未満です",
    );
    expect(response.result.verdict).toBe("publish");
  });

  it("re-adds the length issue from real measurement when content is genuinely short", async () => {
    openAIMock.createTextResponse.mockResolvedValueOnce({
      model: "gpt-4o-mini",
      text: JSON.stringify({
        scores: {
          factual_grounding: 5,
          information_density: 4,
          japanese_quality: 4,
          tactical_depth: 4,
        },
        issues: [],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const response = await evaluateNarrativeQuality({
      contentType: "recap",
      language: "ja",
      matchContext,
      narrative: "あ".repeat(800),
      retryCount: 0,
    });

    expect(response.result.issues).toContain("本文が目標字数の下限未満です");
    expect(response.result.verdict).toBe("retry");
  });
});
