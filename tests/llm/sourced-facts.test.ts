import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  extractSourcedFactDates,
  filterAllowedSourcedFacts,
  getDbAuthoritativeFactRejectionReason,
  isAllowedSourcedFactDomain,
  SOURCED_FACT_ALLOWED_DOMAINS,
} from "@/lib/llm/sourced-facts/allowlist";
import {
  SEARCH_PROMPT_VERSION,
  buildSearchPrompt,
  fetchSourcedFactsForMatch,
  isManualSourcedFact,
  loadAllowedSourcedFactRows,
  isSourcedFactsEnabledForMatch,
  loadSourcedFactsForMatch,
  MAX_MANUAL_FACTS_FOR_GENERATION,
  parseSourcedFactsResponse,
  replaceSourcedFactsForSourceDomains,
  selectSourcedFactsForGeneration,
} from "@/lib/llm/sourced-facts/fetch";
import { parseJrfuMatchLineupHtml } from "@/lib/scrapers/jrfu-lineups";

import type {
  SourcedFactRejection,
  StoredSourcedFact,
} from "@/lib/llm/sourced-facts/types";

const dbMock = vi.hoisted(() => ({
  delete: vi.fn(),
  deleteEq: vi.fn(),
  deleteOr: vi.fn(),
  from: vi.fn(),
  matchSingle: vi.fn(),
  pipelineRunInsert: vi.fn(),
  pipelineRun: null as unknown,
  sourcedFactsThen: vi.fn(),
  upsert: vi.fn(),
}));

const openAIMock = vi.hoisted(() => ({
  createWebSearchJsonResponse: vi.fn(),
}));

const jrfuMock = vi.hoisted(() => ({
  fetchJrfuMatchLineup: vi.fn(),
}));

vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: () => dbMock,
}));
vi.mock("@/lib/llm/openai", () => openAIMock);
vi.mock("@/lib/scrapers/jrfu-lineups", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scrapers/jrfu-lineups")>()),
  ...jrfuMock,
}));

const jrfuMatchHtml = readFileSync(
  path.join(process.cwd(), "tests/fixtures/jrfu-match-30035-lineups.html"),
  "utf8",
);
const jrfuLineup = parseJrfuMatchLineupHtml(
  jrfuMatchHtml,
  "https://www.rugby-japan.jp/match/30035",
);

if (!jrfuLineup) {
  throw new Error("Expected the JRFU lineup fixture to parse.");
}

function createMatchBuilder() {
  return {
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    single: dbMock.matchSingle,
  };
}

function createPipelineRunsBuilder(run: unknown = null) {
  return {
    eq: vi.fn().mockReturnThis(),
    insert: dbMock.pipelineRunInsert,
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: run, error: null }),
    order: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
  };
}

function createSourcedFactsBuilder(cachedRows: unknown[] = []) {
  const deleteBuilder = {
    eq: dbMock.deleteEq,
    or: dbMock.deleteOr,
    then: (resolve: (value: { error: null }) => unknown) =>
      Promise.resolve(resolve({ error: null })),
  };
  dbMock.delete.mockReturnValue(deleteBuilder);
  dbMock.deleteEq.mockReturnValue(deleteBuilder);
  dbMock.deleteOr.mockReturnValue(deleteBuilder);

  return {
    delete: dbMock.delete,
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
      Promise.resolve(resolve({ data: cachedRows, error: null })),
    upsert: dbMock.upsert,
  };
}

const leagueOneMatch = {
  away_team: {
    english_name: "Kubota Spears",
    name: "Kubota Spears",
    name_ja: "クボタスピアーズ",
  },
  competition: {
    family: "league-one",
    name: "Japan Rugby League One",
    season: "2025-26",
  },
  external_ids: { round_name: "Final" },
  home_team: {
    english_name: "Kobe Steelers",
    name: "Kobe Steelers",
    name_ja: "コベルコ神戸スティーラーズ",
  },
  id: "match-1",
  kickoff_at: "2026-06-10T09:00:00.000Z",
  status: "scheduled",
};

const nationsChampionshipMatch = {
  ...leagueOneMatch,
  competition: {
    family: "nations-championship",
    name: "Nations Championship",
    season: "2026",
  },
  external_ids: { round_name: "Round 1" },
};

const japanMatch = {
  ...nationsChampionshipMatch,
  away_team: {
    english_name: "Australia",
    name: "Australia",
    name_ja: "オーストラリア",
    slug: "australia",
  },
  home_team: {
    english_name: "Japan",
    name: "Japan",
    name_ja: "日本",
    slug: "japan",
  },
  id: "japan-match-1",
  kickoff_at: "2026-08-15T06:15:00.000Z",
};

function cachedFact(
  overrides: Record<string, unknown> = {},
): StoredSourcedFact {
  return {
    confidence: "high",
    content_type: "preview",
    fact: "Malcolm Marx is unavailable for the final.",
    fetched_at: "2026-06-09T12:00:00.000Z",
    metadata: { prompt_version: SEARCH_PROMPT_VERSION },
    model_version: "gpt-4o",
    source_domain: "therugbypaper.co.uk",
    source_url: "https://www.therugbypaper.co.uk/news/marx",
    ...overrides,
  };
}

describe("sourced facts allowlist", () => {
  it("allows configured domains and subdomains only", () => {
    expect(isAllowedSourcedFactDomain("www.therugbypaper.co.uk")).toBe(true);
    expect(isAllowedSourcedFactDomain("rugby-japan.jp")).toBe(true);
    expect(isAllowedSourcedFactDomain("www.rugby.com.au")).toBe(true);
    expect(isAllowedSourcedFactDomain("stats.unitedrugby.com")).toBe(true);
    expect(isAllowedSourcedFactDomain("en.wikipedia.org")).toBe(true);
    expect(isAllowedSourcedFactDomain("ja.wikipedia.org")).toBe(true);
    expect(isAllowedSourcedFactDomain("www.rugby-rp.com")).toBe(true);
    expect(isAllowedSourcedFactDomain("www.onrugby.it")).toBe(true);
    expect(isAllowedSourcedFactDomain("springboks.rugby")).toBe(true);
    expect(
      isAllowedSourcedFactDomain("https://www.springboks.rugby/news"),
    ).toBe(true);
    expect(isAllowedSourcedFactDomain("sportytrader.com")).toBe(false);
    expect(isAllowedSourcedFactDomain("allblacks.com")).toBe(false);
    expect(isAllowedSourcedFactDomain(null)).toBe(false);
  });

  it("rejects every removed domain", () => {
    const removedDomains = [
      "world.rugby",
      "rugbyworldcup.com",
      "sixnationsrugby.com",
      "rugbychampionship.com",
      "rugbypass.com",
      "planetrugby.com",
      "bbc.com",
      "bbc.co.uk",
      "espn.com",
      "nbcsports.com",
      "sports.yahoo.com",
      "skysports.com",
      "news.yahoo.co.jp",
      "allblacks.com",
      "englandrugby.com",
      "lnr.fr",
    ];

    for (const domain of removedDomains) {
      expect(SOURCED_FACT_ALLOWED_DOMAINS).not.toContain(domain);
      expect(isAllowedSourcedFactDomain(`www.${domain}`)).toBe(false);
    }
  });

  it("hard-filters non-allowlisted sources after extraction", () => {
    const facts = filterAllowedSourcedFacts([
      {
        confidence: "medium",
        fact: "Malcolm Marx is expected to miss the final through injury.",
        source_url: "https://www.therugbypaper.co.uk/news/example",
      },
      {
        confidence: "high",
        fact: "A betting site predicts a high-scoring match.",
        source_url: "https://www.sportytrader.com/example",
      },
    ]);

    expect(facts).toHaveLength(1);
    expect(facts[0]?.source_domain).toBe("therugbypaper.co.uk");
    expect(facts[0]?.confidence).toBe("medium");
  });

  it("records rejected non-allowlisted sources by domain", () => {
    const rejected: SourcedFactRejection[] = [];

    const facts = filterAllowedSourcedFacts(
      [
        {
          confidence: "high",
          fact: "A betting site has published unrelated squad rumours.",
          source_url: "https://www.rugbypass.com/news/japan-squad",
        },
      ],
      {
        rejected,
        relevance: {
          kickoffAt: "2026-08-08T10:05:00.000Z",
          teamNames: [
            "Japan",
            "日本",
            "日本代表",
            "Australia",
            "オーストラリア",
          ],
        },
      },
    );

    expect(facts).toEqual([]);
    expect(rejected).toEqual([
      {
        fact: "A betting site has published unrelated squad rumours.",
        reason: "domain_not_allowed",
        source_domain: "rugbypass.com",
      },
    ]);
  });

  it("uses the supplied allowlist when evaluating a domain", () => {
    expect(isAllowedSourcedFactDomain("rugbypass.com")).toBe(false);
    expect(
      isAllowedSourcedFactDomain("rugbypass.com", [
        ...SOURCED_FACT_ALLOWED_DOMAINS,
        "rugbypass.com",
      ]),
    ).toBe(true);
  });

  it("promotes official-source facts to high confidence", () => {
    const facts = filterAllowedSourcedFacts([
      {
        confidence: "medium",
        fact: "The final will be played at National Stadium.",
        source_url: "https://league-one.jp/en/news/final",
      },
    ]);

    expect(facts[0]?.confidence).toBe("high");
  });

  it("keeps single-source Wikipedia facts at medium confidence", () => {
    const facts = filterAllowedSourcedFacts([
      {
        confidence: "medium",
        fact: "Wikipedia lists the competition's inaugural season.",
        source_url: "https://en.wikipedia.org/wiki/Rugby_union",
      },
    ]);

    expect(facts[0]).toMatchObject({
      confidence: "medium",
      source_domain: "en.wikipedia.org",
    });
  });

  it("rejects DB-authoritative score facts", () => {
    const rejected: SourcedFactRejection[] = [];
    const facts = filterAllowedSourcedFacts(
      [
        {
          confidence: "high",
          fact: "Kubota Spears defeated Kobelco Kobe 33-28 in their December meeting.",
          source_url: "https://www.therugbypaper.co.uk/news/result",
        },
      ],
      { rejected },
    );

    expect(facts).toEqual([]);
    expect(rejected).toEqual([
      {
        fact: "Kubota Spears defeated Kobelco Kobe 33-28 in their December meeting.",
        reason: "db_authoritative_score",
      },
    ]);
    expect(
      getDbAuthoritativeFactRejectionReason("Kobe won 24–19 in May."),
    ).toBe("db_authoritative_score");
  });

  it("rejects score or date facts while allowing scoreless previous-meeting context", () => {
    const facts = filterAllowedSourcedFacts([
      {
        confidence: "high",
        fact: "In their most recent meeting, the Wallabies missed a match-winning penalty in the final minute.",
        source_url: "https://www.therugbypaper.co.uk/news/recent",
      },
    ]);

    expect(facts).toHaveLength(1);
    expect(facts[0]?.fact).toBe(
      "In their most recent meeting, the Wallabies missed a match-winning penalty in the final minute.",
    );
    expect(
      getDbAuthoritativeFactRejectionReason(
        "In their most recent meeting, South Africa won 45-21",
      ),
    ).toBe("db_authoritative_score");
    expect(
      getDbAuthoritativeFactRejectionReason(
        "In their most recent meeting, the Wallabies missed a match-winning penalty in the final minute",
      ),
    ).toBeNull();
    expect(
      getDbAuthoritativeFactRejectionReason(
        "The two sides last met in November 2025",
      ),
    ).toBe("db_authoritative_relative_recency");
    expect(
      getDbAuthoritativeFactRejectionReason(
        "On 4 July 2026, England's fly-half missed a match-winning penalty attempt against South Africa in the final minute",
      ),
    ).toBe("db_authoritative_relative_recency");
    expect(
      getDbAuthoritativeFactRejectionReason(
        "On 4 July 2026, South Africa and England played a Nations Championship match in Twickenham",
      ),
    ).toBe("db_authoritative_relative_recency");
  });

  it("allows off-DB injury and lineup facts", () => {
    const facts = filterAllowedSourcedFacts([
      {
        confidence: "medium",
        fact: "Player X is out with a hamstring injury.",
        source_url: "https://www.therugbypaper.co.uk/news/injury",
      },
      {
        confidence: "medium",
        fact: "Kobe lineup features Retallick, Savea.",
        source_url: "https://www.therugbypaper.co.uk/news/lineup",
      },
    ]);

    expect(facts).toHaveLength(2);
    expect(facts.map((fact) => fact.fact)).toEqual([
      "Player X is out with a hamstring injury.",
      "Kobe lineup features Retallick, Savea.",
    ]);
  });

  it("rejects facts unrelated to the match teams or kickoff date", () => {
    const rejected: SourcedFactRejection[] = [];
    const facts = filterAllowedSourcedFacts(
      [
        {
          confidence: "medium",
          fact: "2026年6月25日、リポビタンDチャレンジカップ2026のマオリ・オールブラックス戦に出場する JAPAN XV の試合登録メンバーが発表されました。",
          source_url: "https://www.rugby-japan.jp/news/japan-xv",
        },
        {
          confidence: "medium",
          fact: "Japan will meet Australia on 2026年8月8日 after a squad update on 2026年6月25日.",
          source_url: "https://www.rugby-japan.jp/news/japan-australia",
        },
        {
          confidence: "medium",
          fact: "2026年6月26日、名古屋でマオリ・オールブラックス戦に向けたキャプテンズランが行われました。",
          source_url: "https://www.rugby-rp.com/news/captains-run",
        },
      ],
      {
        rejected,
        relevance: {
          kickoffAt: "2026-08-08T10:05:00.000Z",
          teamNames: [
            "Japan",
            "日本",
            "日本代表",
            "Australia",
            "オーストラリア",
          ],
        },
      },
    );

    expect(facts).toEqual([]);
    expect(rejected).toEqual([
      expect.objectContaining({ reason: "unrelated_fixture" }),
      expect.objectContaining({ reason: "unrelated_fixture" }),
      expect.objectContaining({ reason: "unrelated_fixture" }),
    ]);
  });

  it("keeps team-name variants and accepts either fact language", () => {
    const rejected: SourcedFactRejection[] = [];
    const facts = filterAllowedSourcedFacts(
      [
        {
          confidence: "medium",
          fact: "JAPAN XV have named a training squad for the upcoming fixture.",
          source_url: "https://www.rugby-japan.jp/news/japan-xv",
        },
        {
          confidence: "medium",
          fact: "The squad announcement is available.",
          fact_ja: "日本代表はオーストラリア戦に向けてメンバーを発表した。",
          source_url: "https://www.rugby-japan.jp/news/japan-australia",
        },
        {
          confidence: "medium",
          fact: "Japan released a squad update on 2026年7月25日.",
          source_url: "https://www.rugby-japan.jp/news/japan-squad",
        },
      ],
      {
        rejected,
        relevance: {
          kickoffAt: "2026-08-08T10:05:00.000Z",
          teamNames: [
            "Japan",
            "日本",
            "日本代表",
            "Australia",
            "オーストラリア",
          ],
        },
      },
    );

    expect(facts).toHaveLength(3);
    expect(rejected).toEqual([]);
  });

  it("uses every extracted date when checking the relevance window", () => {
    expect(
      extractSourcedFactDates(
        "Japan play Australia on 2026年8月8日 after a June 25, 2026 squad announcement.",
      ).map((date) => date.toISOString()),
    ).toEqual(["2026-08-08T00:00:00.000Z", "2026-06-25T00:00:00.000Z"]);
  });
});

describe("buildSearchPrompt", () => {
  it("uses sourced facts prompt version 1.4.0", () => {
    expect(SEARCH_PROMPT_VERSION).toBe("sourced-facts@1.4.0");
  });

  it("targets post-match statistics, incidents, and official awards for recaps", () => {
    const prompt = buildSearchPrompt(leagueOneMatch, "recap");

    expect(prompt).toContain("Search intent (post-match):");
    expect(prompt).toContain("post-match statistics");
    expect(prompt).toContain("Player of the Match");
    expect(prompt).toContain("yellow/red cards");
    expect(prompt).toContain("sin-bins");
    expect(prompt).toContain("permanent send-offs");
    expect(prompt).toContain("resulting suspensions");
    expect(prompt).toContain("both teams' values exactly as reported");
    expect(prompt).not.toContain("latest lineup changes");
    expect(prompt).not.toContain("Search intent:\n- latest team news");
    expect(prompt).toContain('"fact_ja":"..."');
    expect(prompt).toContain("natural Japanese news-style paraphrase");
    expect(prompt).toContain("must only restate the information in fact");
  });

  it("adds scoreless previous-meeting context to the preview search intent only", () => {
    const prompt = buildSearchPrompt(leagueOneMatch, "preview");

    expect(prompt).toContain(
      [
        "Search intent:",
        "- latest team news",
        "- injuries",
        "- latest lineup changes",
        "- player news such as retirements, transfers, and availability",
        "- key players",
        "- stakes and knockout/final context",
        "- how the previous meeting between these two teams ended, focusing on narrative details a bare scoreline would not capture (e.g., a missed match-winning penalty, a last-minute momentum swing, a memorable individual play). Do NOT restate the final score or the date of that match — those are already known; only report contextual/dramatic details not captured by the score itself",
      ].join("\n"),
    );
    expect(prompt).not.toContain("Search intent (post-match):");
    expect(prompt).not.toContain("post-match statistics");
    expect(prompt).not.toContain("yellow/red cards");
    expect(prompt).not.toContain("sin-bins");
    expect(prompt).not.toContain("both teams' values exactly as reported");
    expect(prompt).toContain('"fact_ja":"..."');
    expect(prompt).toContain("natural Japanese news-style paraphrase");
    expect(prompt).toContain("must only restate the information in fact");

    const recapPrompt = buildSearchPrompt(leagueOneMatch, "recap");
    expect(recapPrompt).not.toContain("how the previous meeting");
  });

  it("derives allowed source domains from the supplied allowlist", () => {
    const defaultPrompt = buildSearchPrompt(leagueOneMatch, "preview");
    const reducedDomains = SOURCED_FACT_ALLOWED_DOMAINS.slice(0, -1);
    const reducedPrompt = buildSearchPrompt(
      leagueOneMatch,
      "preview",
      reducedDomains,
    );
    const extendedPrompt = buildSearchPrompt(leagueOneMatch, "preview", [
      ...SOURCED_FACT_ALLOWED_DOMAINS,
      "example-rugby.test",
    ]);

    expect(defaultPrompt).toContain(SOURCED_FACT_ALLOWED_DOMAINS.join(", "));
    expect(defaultPrompt).toContain("wikipedia.org");
    expect(defaultPrompt).not.toContain("rugbypass.com");
    expect(defaultPrompt).not.toContain("planetrugby.com");
    expect(reducedPrompt).not.toContain(
      SOURCED_FACT_ALLOWED_DOMAINS[SOURCED_FACT_ALLOWED_DOMAINS.length - 1] ??
        "",
    );
    expect(extendedPrompt).toContain("example-rugby.test");
  });
});

describe("isSourcedFactsEnabledForMatch", () => {
  it("enables Nations Championship regular-round matches", () => {
    expect(isSourcedFactsEnabledForMatch(nationsChampionshipMatch)).toBe(true);
  });

  it("keeps League One and knockout-round behavior enabled", () => {
    expect(isSourcedFactsEnabledForMatch(leagueOneMatch)).toBe(true);
    expect(
      isSourcedFactsEnabledForMatch({
        ...leagueOneMatch,
        competition: {
          family: "six-nations",
          name: "Six Nations",
          season: "2027",
        },
        external_ids: { round_name: "Semi-finals" },
      }),
    ).toBe(true);
  });

  it("enables regular-round matches for all supported overseas families", () => {
    const families = [
      null,
      "six-nations",
      "rugby-championship",
      "pnc",
      "autumn-nations",
      "rwc",
    ];

    for (const family of families) {
      expect(
        isSourcedFactsEnabledForMatch({
          ...leagueOneMatch,
          competition: {
            family,
            name: family ?? "Unknown",
            season: "2025-26",
          },
          external_ids: { round_name: "Round 12" },
        }),
      ).toBe(true);
    }
  });
});

describe("isSourcedFactsEnabledForMatch without articles", () => {
  it.each(["premiership", "urc", "top-14", "super-rugby-pacific"])(
    "disables searches for %s",
    (family) => {
      expect(
        isSourcedFactsEnabledForMatch({
          ...leagueOneMatch,
          competition: { family, name: family, season: "2026-27" },
        }),
      ).toBe(false);
    },
  );
});

describe("parseSourcedFactsResponse", () => {
  const allowedFact = {
    confidence: "medium",
    fact: "Malcolm Marx is expected to miss the final through injury.",
    source_url: "https://www.therugbypaper.co.uk/news/marx",
  };

  it("extracts facts from a plain JSON string", () => {
    const facts = parseSourcedFactsResponse(
      JSON.stringify({ facts: [allowedFact] }),
    );

    expect(facts).toHaveLength(1);
    expect(facts[0]?.source_domain).toBe("therugbypaper.co.uk");
  });

  it("keeps a non-empty fact_ja and ignores blank fact_ja values", () => {
    const facts = parseSourcedFactsResponse(
      JSON.stringify({
        facts: [
          {
            ...allowedFact,
            fact_ja:
              "マルコム・マークスはハムストリング負傷により決勝戦を欠場する見込みだ。",
          },
          {
            ...allowedFact,
            fact: "A second eligible source reports an unchanged squad.",
            fact_ja: "   ",
          },
        ],
      }),
    );

    expect(facts[0]?.fact_ja).toBe(
      "マルコム・マークスはハムストリング負傷により決勝戦を欠場する見込みだ。",
    );
    expect(facts[1]?.fact_ja).toBeUndefined();
  });

  it("extracts facts from a json code fence", () => {
    const facts = parseSourcedFactsResponse(
      ["```json", JSON.stringify({ facts: [allowedFact] }), "```"].join("\n"),
    );

    expect(facts).toHaveLength(1);
    expect(facts[0]?.fact).toBe(allowedFact.fact);
  });

  it("extracts facts from JSON with surrounding prose", () => {
    const facts = parseSourcedFactsResponse(
      `Here are the sourced facts:\n${JSON.stringify({
        facts: [allowedFact],
      })}\nUse them carefully.`,
    );

    expect(facts).toHaveLength(1);
    expect(facts[0]?.confidence).toBe("medium");
  });

  it("returns an empty array for invalid non-JSON text", () => {
    expect(parseSourcedFactsResponse("not json")).toEqual([]);
    expect(parseSourcedFactsResponse("")).toEqual([]);
    expect(parseSourcedFactsResponse('{"facts":')).toEqual([]);
    expect(
      parseSourcedFactsResponse('{"facts":{"fact":"not an array"}}'),
    ).toEqual([]);
  });

  it("filters out non-allowlisted domains", () => {
    const facts = parseSourcedFactsResponse(
      JSON.stringify({
        facts: [
          allowedFact,
          {
            confidence: "high",
            fact: "A betting site lists made-up team news.",
            source_url: "https://www.sportytrader.com/rugby",
          },
        ],
      }),
    );

    expect(facts).toHaveLength(1);
    expect(facts[0]?.source_domain).toBe("therugbypaper.co.uk");
  });
});

describe("fetchSourcedFactsForMatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbMock.matchSingle.mockResolvedValue({ data: leagueOneMatch, error: null });
    dbMock.pipelineRunInsert.mockResolvedValue({ error: null });
    dbMock.pipelineRun = null;
    dbMock.upsert.mockResolvedValue({ error: null });
    jrfuMock.fetchJrfuMatchLineup.mockResolvedValue(null);
  });

  it("skips preview search for manual facts even when forced and records the skip", async () => {
    const manualFact = cachedFact({
      metadata: { entry_method: "manual" },
      model_version: "manual",
    });
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([manualFact]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
    });

    expect(result).toMatchObject({ cached: true, fetched: false });
    expect(result.facts).toContainEqual(manualFact);
    expect(openAIMock.createWebSearchJsonResponse).not.toHaveBeenCalled();
    expect(dbMock.pipelineRunInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        cost_usd: 0,
        output: expect.objectContaining({
          prompt_version: SEARCH_PROMPT_VERSION,
          skipped_reason: "manual_facts_present",
        }),
        stage: 5,
        status: "success",
      }),
    );
  });

  it("reuses a current successful search record when recap search returned no facts", async () => {
    dbMock.pipelineRun = {
      created_at: "2026-06-11T17:00:00.000Z",
      output: { facts_found: 0, prompt_version: SEARCH_PROMPT_VERSION },
      status: "success",
    };
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      matchId: "match-1",
      now: new Date("2026-06-11T18:00:00.000Z"),
    });

    expect(result).toMatchObject({ cached: true, fetched: false, facts: [] });
    expect(openAIMock.createWebSearchJsonResponse).not.toHaveBeenCalled();
  });

  it.each([
    ["stale prompt version", "sourced-facts@1.2.0", "success"],
    ["failed search", SEARCH_PROMPT_VERSION, "failed"],
  ])("searches again after a %s stage 5 record", async (_label, promptVersion, status) => {
    dbMock.pipelineRun = {
      created_at: "2026-06-11T17:00:00.000Z",
      output: { facts_found: 0, prompt_version: promptVersion },
      status,
    };
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      matchId: "match-1",
      now: new Date("2026-06-11T18:00:00.000Z"),
    });

    expect(result.fetched).toBe(true);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("refreshes a preview after its successful zero-fact search is over 24 hours old", async () => {
    dbMock.pipelineRun = {
      created_at: "2026-06-08T17:00:00.000Z",
      output: { facts_found: 0, prompt_version: SEARCH_PROMPT_VERSION },
      status: "success",
    };
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("continues fact persistence when recording the pipeline run fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    dbMock.pipelineRunInsert.mockResolvedValueOnce({
      error: new Error("pipeline run insert failed"),
    });
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Kobe Steelers confirmed the matchday squad.",
            source_url: "https://www.therugbypaper.co.uk/news/squad",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
    });

    expect(result.facts).toHaveLength(1);
    expect(dbMock.upsert).toHaveBeenCalledOnce();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("records search usage cost and records failures before rethrowing", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
    });

    expect(dbMock.pipelineRunInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        cost_usd: 0.000125,
        output: expect.objectContaining({
          facts_found: 0,
          prompt_version: SEARCH_PROMPT_VERSION,
          skipped_reason: null,
        }),
        stage: 5,
        status: "success",
      }),
    );

    const searchError = new Error("web search failed");
    openAIMock.createWebSearchJsonResponse.mockRejectedValueOnce(searchError);
    await expect(
      fetchSourcedFactsForMatch({
        contentType: "recap",
        force: true,
        matchId: "match-2",
      }),
    ).rejects.toBe(searchError);
    expect(dbMock.pipelineRunInsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage: 5, status: "failed" }),
    );
  });

  it("replaces only refreshed source domains, so revised wording converges without deleting other sources", async () => {
    const builder = createSourcedFactsBuilder();
    dbMock.from.mockReturnValue(builder);

    await replaceSourcedFactsForSourceDomains(dbMock as never, [
      {
        confidence: "high",
        content_type: "preview",
        fact: "Siya Kolisi is unavailable and Pieter-Steph du Toit will captain.",
        match_id: "match-1",
        model_version: "test-model",
        source_domain: "rugby.com.au",
        source_url: "https://www.rugby.com.au/news/kolisi",
      },
    ]);

    expect(dbMock.delete).toHaveBeenCalledOnce();
    expect(dbMock.deleteEq.mock.calls).toEqual([
      ["match_id", "match-1"],
      ["content_type", "preview"],
      ["source_domain", "rugby.com.au"],
    ]);
    expect(dbMock.upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          fact: "Siya Kolisi is unavailable and Pieter-Steph du Toit will captain.",
          source_domain: "rugby.com.au",
        }),
      ],
      { onConflict: "match_id,content_type,fact" },
    );
    expect(dbMock.deleteEq).not.toHaveBeenCalledWith(
      "source_domain",
      "springboks.rugby",
    );
    expect(dbMock.deleteOr).toHaveBeenCalledWith(
      "metadata->>entry_method.is.null,metadata->>entry_method.neq.manual",
    );
  });

  it("does not persist a non-allowlisted fact from the automatic search path", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "high",
            fact: "A non-allowlisted source claims a lineup change.",
            source_url: "https://allblacks.com/news/lineup",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.facts).toEqual([]);
    expect(dbMock.upsert).not.toHaveBeenCalled();
  });

  it("preserves a manual fact from an allowlisted domain during automatic replacement", async () => {
    const builder = createSourcedFactsBuilder();
    dbMock.from.mockReturnValue(builder);

    await replaceSourcedFactsForSourceDomains(dbMock as never, [
      {
        confidence: "high",
        content_type: "preview",
        fact: "An automatic fact from Springboks Rugby.",
        match_id: "match-1",
        model_version: "test-model",
        source_domain: "springboks.rugby",
        source_url: "https://springboks.rugby/news/test",
      },
    ]);

    expect(dbMock.deleteOr).toHaveBeenCalledWith(
      "metadata->>entry_method.is.null,metadata->>entry_method.neq.manual",
    );
  });

  it("does not delete cached facts when a refreshed search has no rows", async () => {
    await replaceSourcedFactsForSourceDomains(dbMock as never, []);

    expect(dbMock.from).not.toHaveBeenCalled();
    expect(dbMock.delete).not.toHaveBeenCalled();
    expect(dbMock.upsert).not.toHaveBeenCalled();
  });

  it("uses cached facts without calling web search inside the freshness window", async () => {
    const cachedRows = [cachedFact()];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.cached).toBe(true);
    expect(result.facts).toHaveLength(1);
    expect(openAIMock.createWebSearchJsonResponse).not.toHaveBeenCalled();
  });

  it("stores deterministic JRFU lineup facts for both teams without touching players or match_lineups", async () => {
    dbMock.matchSingle.mockResolvedValue({ data: japanMatch, error: null });
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    jrfuMock.fetchJrfuMatchLineup.mockResolvedValue(jrfuLineup);
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: japanMatch.id,
      now: new Date("2026-08-13T00:00:00.000Z"),
    });

    expect(result.facts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          confidence: "high",
          fact: expect.stringContaining("1 岡部崇人"),
          fact_ja: expect.stringContaining("15 松永拓朗"),
          metadata: {
            deterministic: true,
            source: "jrfu_match_lineup",
          },
          source_domain: "rugby-japan.jp",
          source_url: "https://www.rugby-japan.jp/match/30035",
        }),
        expect.objectContaining({
          fact: expect.stringContaining("16 原田衛"),
          fact_ja: expect.stringContaining("23 植田和磨"),
          source_domain: "rugby-japan.jp",
        }),
        expect.objectContaining({
          fact: expect.stringContaining("1 アンガス・ベル"),
          fact_ja: expect.stringContaining("15 トム・ライト"),
          source_domain: "rugby-japan.jp",
        }),
        expect.objectContaining({
          fact: expect.stringContaining("16 ブランドン・パエンガ＝アモサ"),
          fact_ja: expect.stringContaining("23 フィリポ・ダウグヌ"),
          source_domain: "rugby-japan.jp",
        }),
      ]),
    );
    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ model_version: "jrfu-lineups@1.0.0" }),
      ]),
      { onConflict: "match_id,content_type,fact" },
    );
    expect(dbMock.from.mock.calls.map(([table]) => table)).toEqual(
      expect.not.arrayContaining(["players", "match_lineups"]),
    );
  });

  it("upserts the same JRFU facts on repeat fetches instead of adding duplicates", async () => {
    dbMock.matchSingle.mockResolvedValue({ data: japanMatch, error: null });
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    jrfuMock.fetchJrfuMatchLineup.mockResolvedValue(jrfuLineup);
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: japanMatch.id,
      now: new Date("2026-08-13T00:00:00.000Z"),
    });
    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: japanMatch.id,
      now: new Date("2026-08-13T01:00:00.000Z"),
    });

    const jrfuUpserts = dbMock.upsert.mock.calls.filter(
      ([rows]) => rows[0]?.model_version === "jrfu-lineups@1.0.0",
    );
    expect(jrfuUpserts).toHaveLength(2);
    expect(
      (jrfuUpserts[0]?.[0] as Array<{ fact: string }>).map(({ fact }) => fact),
    ).toEqual(
      (jrfuUpserts[1]?.[0] as Array<{ fact: string }>).map(({ fact }) => fact),
    );
    expect(
      jrfuUpserts.every(
        ([, options]) => options.onConflict === "match_id,content_type,fact",
      ),
    ).toBe(true);
  });

  it("continues the existing web search when JRFU lineup parsing fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    dbMock.matchSingle.mockResolvedValue({ data: japanMatch, error: null });
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    const parseError = new Error("JRFU lineup parser returned no valid teams");
    jrfuMock.fetchJrfuMatchLineup.mockRejectedValue(parseError);
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Japan have named a captain for the Australia test.",
            source_url: "https://www.therugbypaper.co.uk/news/japan-captain",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: japanMatch.id,
      now: new Date("2026-08-13T00:00:00.000Z"),
    });

    expect(warn).toHaveBeenCalledWith(
      `[sourced-facts] Failed to fetch JRFU lineup for match_id=${japanMatch.id}; continuing with web search.`,
      parseError,
    );
    expect(result.facts).toEqual([
      expect.objectContaining({
        fact: "Japan have named a captain for the Australia test.",
      }),
    ]);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("does not request a JRFU lineup for non-Japan matches", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: leagueOneMatch.id,
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(jrfuMock.fetchJrfuMatchLineup).not.toHaveBeenCalled();
  });

  it("excludes non-allowlisted cached facts and logs their count", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const cachedRows = [
      cachedFact(),
      cachedFact({ source_domain: "allblacks.com" }),
      cachedFact({ source_domain: "" }),
      cachedFact({ source_domain: null }),
    ];
    dbMock.from.mockReturnValue(createSourcedFactsBuilder(cachedRows));

    await expect(
      loadSourcedFactsForMatch("match-1", "preview"),
    ).resolves.toEqual([cachedRows[0]]);
    expect(warn).toHaveBeenCalledWith(
      "[sourced-facts] Excluded 3 non-allowlisted cached fact(s) for match_id=match-1.",
    );

    warn.mockRestore();
  });

  it("prioritizes manual cached facts before automatic facts up to the stored-facts limit", async () => {
    const automaticFacts = Array.from({ length: 10 }, (_, index) =>
      cachedFact({
        fact: `automatic fact ${index + 1}`,
        fetched_at: `2026-06-10T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    const manualFacts = Array.from({ length: 3 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        fetched_at: `2026-06-09T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
        metadata: { entry_method: "manual" },
      }),
    );
    dbMock.from.mockReturnValue(
      createSourcedFactsBuilder([...automaticFacts, ...manualFacts]),
    );

    const facts = await loadSourcedFactsForMatch("match-1", "preview");

    expect(facts.map(({ fact }) => fact)).toEqual([
      "manual fact 1",
      "manual fact 2",
      "manual fact 3",
      "automatic fact 1",
      "automatic fact 2",
      "automatic fact 3",
      "automatic fact 4",
      "automatic fact 5",
    ]);
  });

  it("uses all manual cached facts when they are within the generation cap", async () => {
    const automaticFacts = Array.from({ length: 2 }, (_, index) =>
      cachedFact({
        fact: `automatic fact ${index + 1}`,
        fetched_at: `2026-06-11T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    const manualFacts = Array.from({ length: 10 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        fetched_at: `2026-06-09T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
        metadata: { entry_method: "manual" },
      }),
    );
    dbMock.from.mockReturnValue(
      createSourcedFactsBuilder([...automaticFacts, ...manualFacts]),
    );

    const facts = await loadSourcedFactsForMatch("match-1", "preview");

    expect(facts.map(({ fact }) => fact)).toEqual([
      "manual fact 1",
      "manual fact 2",
      "manual fact 3",
      "manual fact 4",
      "manual fact 5",
      "manual fact 6",
      "manual fact 7",
      "manual fact 8",
      "manual fact 9",
      "manual fact 10",
    ]);
  });

  it("selects manual facts before automatic facts within the generation cap", () => {
    const manualFacts = Array.from({ length: 3 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        metadata: { entry_method: "manual", paste_index: index },
      }),
    );
    const automaticFacts = Array.from({ length: 10 }, (_, index) =>
      cachedFact({ fact: `automatic fact ${index + 1}` }),
    );

    expect(
      selectSourcedFactsForGeneration([...manualFacts, ...automaticFacts]),
    ).toMatchObject({
      automaticSelected: 5,
      automaticTotal: 10,
      droppedManual: [],
      manualTotal: 3,
      selected: [...manualFacts, ...automaticFacts.slice(0, 5)],
    });
  });

  it("uses eight manual facts without automatic facts", () => {
    const manualFacts = Array.from({ length: 8 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        metadata: { entry_method: "manual", paste_index: index },
      }),
    );
    const automaticFacts = [cachedFact({ fact: "automatic fact" })];

    expect(
      selectSourcedFactsForGeneration([...manualFacts, ...automaticFacts]),
    ).toMatchObject({
      automaticSelected: 0,
      automaticTotal: 1,
      droppedManual: [],
      manualTotal: 8,
      selected: manualFacts,
    });
  });

  it("uses all twelve manual facts without automatic facts", () => {
    const manualFacts = Array.from({ length: 12 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        metadata: { entry_method: "manual", paste_index: index },
      }),
    );
    const automaticFacts = Array.from({ length: 5 }, (_, index) =>
      cachedFact({ fact: `automatic fact ${index + 1}` }),
    );

    expect(
      selectSourcedFactsForGeneration([...manualFacts, ...automaticFacts]),
    ).toMatchObject({
      automaticSelected: 0,
      automaticTotal: 5,
      droppedManual: [],
      manualTotal: 12,
      selected: manualFacts,
    });
  });

  it("keeps thirty manual facts and drops the thirty-first", () => {
    expect(MAX_MANUAL_FACTS_FOR_GENERATION).toBe(30);
    const manualFacts = Array.from({ length: 31 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${String(index).padStart(2, "0")}`,
        fetched_at: "2026-06-09T12:00:00.000Z",
        metadata: { entry_method: "manual", paste_index: index },
      }),
    );
    const withinLimit = selectSourcedFactsForGeneration(manualFacts.slice(0, 30));
    expect(withinLimit).toMatchObject({
      droppedManual: [],
      manualTotal: 30,
      selected: manualFacts.slice(0, 30),
    });

    const selection = selectSourcedFactsForGeneration(manualFacts);
    expect(selection).toMatchObject({
      automaticSelected: 0,
      automaticTotal: 0,
      droppedManual: [manualFacts[30]],
      manualTotal: 31,
      selected: manualFacts.slice(0, 30),
    });
  });

  it("uses paste order instead of fact order when fetched times are equal", () => {
    const manualFacts = Array.from({ length: 31 }, (_, index) =>
      cachedFact({
        fact:
          index === 30 ? "a fact is alphabetically first" : `z fact ${index}`,
        fetched_at: "2026-06-09T12:00:00.000Z",
        metadata: { entry_method: "manual", paste_index: index },
      }),
    );
    const originalOrder = manualFacts.map(({ fact }) => fact);
    const selection = selectSourcedFactsForGeneration(
      [...manualFacts].reverse(),
    );

    expect(
      selection.selected.map(({ metadata }) => metadata?.paste_index),
    ).toEqual(Array.from({ length: 30 }, (_, index) => index));
    expect(selection.droppedManual).toEqual([manualFacts[30]]);
    expect(manualFacts.map(({ fact }) => fact)).toEqual(originalOrder);
  });

  it("orders numeric paste indexes before missing and nonnumeric indexes", () => {
    const manualFacts = [
      cachedFact({
        fact: "b string index",
        metadata: { entry_method: "manual", paste_index: "0" },
      }),
      cachedFact({ fact: "z missing index", metadata: null }),
      cachedFact({
        fact: "indexed three",
        metadata: { entry_method: "manual", paste_index: 3 },
      }),
      cachedFact({
        fact: "a missing metadata",
        metadata: { entry_method: "manual" },
      }),
      cachedFact({
        fact: "indexed zero",
        metadata: { entry_method: "manual", paste_index: 0 },
      }),
    ];

    expect(
      selectSourcedFactsForGeneration(manualFacts).selected.map(
        ({ fact }) => fact,
      ),
    ).toEqual([
      "indexed zero",
      "indexed three",
      "a missing metadata",
      "b string index",
      "z missing index",
    ]);
  });

  it("compares fetched timestamps as dates before paste order", () => {
    const manualFacts = [
      cachedFact({
        fact: "same instant in Z",
        fetched_at: "2026-06-09T12:00:00Z",
        metadata: { entry_method: "manual", paste_index: 5 },
      }),
      cachedFact({
        fact: "older timestamp",
        fetched_at: "2026-06-09T11:00:00Z",
        metadata: { entry_method: "manual", paste_index: 0 },
      }),
      cachedFact({
        fact: "newer timestamp",
        fetched_at: "2026-06-09T13:00:00+00:00",
        metadata: { entry_method: "manual", paste_index: 10 },
      }),
      cachedFact({
        fact: "same instant in offset form",
        fetched_at: "2026-06-09T12:00:00+00:00",
        metadata: { entry_method: "manual", paste_index: 0 },
      }),
    ];

    expect(
      selectSourcedFactsForGeneration(manualFacts).selected.map(
        ({ fact }) => fact,
      ),
    ).toEqual([
      "newer timestamp",
      "same instant in offset form",
      "same instant in Z",
      "older timestamp",
    ]);
  });

  it("selects the newest eight automatic facts when there are no manual facts", () => {
    const automaticFacts = Array.from({ length: 10 }, (_, index) =>
      cachedFact({ fact: `automatic fact ${index + 1}` }),
    );

    expect(selectSourcedFactsForGeneration(automaticFacts)).toMatchObject({
      automaticSelected: 8,
      automaticTotal: 10,
      droppedManual: [],
      manualTotal: 0,
      selected: automaticFacts.slice(0, 8),
    });
    expect(selectSourcedFactsForGeneration([])).toMatchObject({
      automaticSelected: 0,
      automaticTotal: 0,
      droppedManual: [],
      manualTotal: 0,
      selected: [],
    });
  });

  it("orders allowed sourced facts by newest fetch and fact", async () => {
    const builder = createSourcedFactsBuilder();
    dbMock.from.mockReturnValue(builder);

    await loadAllowedSourcedFactRows("match-1", "preview");

    expect(builder.order).toHaveBeenNthCalledWith(1, "fetched_at", {
      ascending: false,
    });
    expect(builder.order).toHaveBeenNthCalledWith(2, "fact", {
      ascending: true,
    });
  });

  it("keeps the previous newest-first selection when no cached facts are manual", async () => {
    const automaticFacts = Array.from({ length: 10 }, (_, index) =>
      cachedFact({
        fact: `automatic fact ${index + 1}`,
        fetched_at: `2026-06-10T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    dbMock.from.mockReturnValue(createSourcedFactsBuilder(automaticFacts));

    const facts = await loadSourcedFactsForMatch("match-1", "preview");

    expect(facts.map(({ fact }) => fact)).toEqual([
      "automatic fact 1",
      "automatic fact 2",
      "automatic fact 3",
      "automatic fact 4",
      "automatic fact 5",
      "automatic fact 6",
      "automatic fact 7",
      "automatic fact 8",
    ]);
  });

  it("fills the stored-facts limit after excluding non-allowlisted automatic facts", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const excludedFacts = Array.from({ length: 3 }, (_, index) =>
      cachedFact({
        fact: `excluded fact ${index + 1}`,
        fetched_at: `2026-06-11T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
        source_domain: "allblacks.com",
      }),
    );
    const allowedFacts = Array.from({ length: 8 }, (_, index) =>
      cachedFact({
        fact: `allowed fact ${index + 1}`,
        fetched_at: `2026-06-10T${String(9 - index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    dbMock.from.mockReturnValue(
      createSourcedFactsBuilder([...excludedFacts, ...allowedFacts]),
    );

    const facts = await loadSourcedFactsForMatch("match-1", "preview");

    expect(facts.map(({ fact }) => fact)).toEqual(
      allowedFacts.map(({ fact }) => fact),
    );
    expect(warn).toHaveBeenCalledWith(
      "[sourced-facts] Excluded 3 non-allowlisted cached fact(s) for match_id=match-1.",
    );

    warn.mockRestore();
  });

  it("returns a manually entered fact from a non-allowlisted domain", async () => {
    const manualFact = cachedFact({
      metadata: {
        entry_method: "manual",
        entry_path: "discord_research_command",
      },
      model_version: "manual",
      source_domain: "rnz.co.nz",
      source_url: "https://www.rnz.co.nz/news/sport/1",
    });
    dbMock.from.mockReturnValue(createSourcedFactsBuilder([manualFact]));

    await expect(
      loadSourcedFactsForMatch("match-1", "preview"),
    ).resolves.toEqual([manualFact]);
    expect(isManualSourcedFact(manualFact)).toBe(true);
  });

  it("returns no cached facts when every source is excluded", async () => {
    const cachedRows = [cachedFact({ source_domain: "allblacks.com" })];
    dbMock.from.mockReturnValue(createSourcedFactsBuilder(cachedRows));

    await expect(
      loadSourcedFactsForMatch("match-1", "preview"),
    ).resolves.toEqual([]);
  });

  it("uses current-version recap cached facts without calling web search", async () => {
    const cachedRows = [
      cachedFact({
        content_type: "recap",
        fetched_at: "2026-06-09T12:00:00.000Z",
      }),
    ];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      matchId: "match-1",
      now: new Date("2026-06-11T18:00:00.000Z"),
    });

    expect(result.cached).toBe(true);
    expect(result.facts).toHaveLength(1);
    expect(openAIMock.createWebSearchJsonResponse).not.toHaveBeenCalled();
  });

  it("uses nine manual facts and current automatic facts from cache unless forced", async () => {
    const manualFacts = Array.from({ length: 9 }, (_, index) =>
      cachedFact({
        fact: `manual fact ${index + 1}`,
        metadata: { entry_method: "manual" },
      }),
    );
    const automaticFacts = Array.from({ length: 3 }, (_, index) =>
      cachedFact({ fact: `automatic fact ${index + 1}` }),
    );
    const cachedRows = [...manualFacts, ...automaticFacts];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const cachedResult = await fetchSourcedFactsForMatch({
      contentType: "preview",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(cachedResult).toMatchObject({ cached: true, fetched: false });
    expect(cachedResult.facts).toEqual(manualFacts);
    expect(openAIMock.createWebSearchJsonResponse).not.toHaveBeenCalled();

    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });
    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it.each([
    [8, false, 0],
    [8, true, 0],
    [7, true, 1],
  ])(
    "with %i manual recap facts and force=%s runs %i searches",
    async (manualCount, force, searches) => {
      dbMock.pipelineRun = null;
      const cachedRows = Array.from({ length: manualCount }, (_, index) =>
        cachedFact({
          content_type: "recap",
          fact: `manual fact ${index + 1}`,
          metadata: { entry_method: "manual" },
        }),
      );
      dbMock.from.mockImplementation((table: string) => {
        if (table === "matches") return createMatchBuilder();
        if (table === "pipeline_runs") {
          return createPipelineRunsBuilder(dbMock.pipelineRun);
        }
        if (table === "match_sourced_facts") {
          return createSourcedFactsBuilder(cachedRows);
        }
        throw new Error(`Unexpected table: ${table}`);
      });
      openAIMock.createWebSearchJsonResponse.mockResolvedValue({
        model: "gpt-4o-2024-11-20",
        text: JSON.stringify({ facts: [] }),
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      const result = await fetchSourcedFactsForMatch({
        contentType: "recap",
        force,
        matchId: "match-1",
        now: new Date("2026-06-11T18:00:00.000Z"),
      });

      expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledTimes(
        searches,
      );
      if (searches === 0) {
        expect(result).toMatchObject({
          cached: true,
          fetched: false,
          skippedReason: null,
        });
        expect(result.facts).toHaveLength(manualCount);
        expect(dbMock.pipelineRunInsert).not.toHaveBeenCalled();
      }
    },
  );

  it("refetches recap cached facts from stale prompt versions", async () => {
    const cachedRows = [
      cachedFact({
        content_type: "recap",
        metadata: { prompt_version: "sourced-facts@1.2.0" },
      }),
    ];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Kobe Steelers and Kubota Spears both conceded nine penalties.",
            source_url: "https://www.therugbypaper.co.uk/news/penalties",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.cached).toBe(false);
    expect(result.fetched).toBe(true);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
    expect(dbMock.upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          metadata: expect.objectContaining({
            prompt_version: SEARCH_PROMPT_VERSION,
          }),
        }),
      ],
      { onConflict: "match_id,content_type,fact" },
    );
  });

  it("searches recap once when the response has no allowed facts", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse
      .mockResolvedValueOnce({
        model: "gpt-4o-2024-11-20",
        text: JSON.stringify({ facts: [] }),
        usage: { inputTokens: 10, outputTokens: 10 },
      });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
    expect(result.facts).toEqual([]);
  });

  it("keeps the first recap response when it has no statistical fact", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse
      .mockResolvedValueOnce({
        model: "gpt-4o-2024-11-20",
        text: JSON.stringify({
          facts: [
            {
              confidence: "medium",
              fact: "The head coach praised Kobe Steelers' response after halftime.",
              source_url: "https://www.therugbypaper.co.uk/news/japan-recap",
            },
          ],
        }),
        usage: { inputTokens: 10, outputTokens: 10 },
      });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
    expect(result.facts).toEqual([
      expect.objectContaining({
        fact: "The head coach praised Kobe Steelers' response after halftime.",
      }),
    ]);
  });

  it("does not retry a recap search when one fact contains statistics", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Kobe Steelers conceded nine penalties in the first half.",
            source_url: "https://www.therugbypaper.co.uk/news/japan-penalties",
          },
          {
            confidence: "medium",
            fact: "The coach praised Kobe Steelers' composure after halftime.",
            source_url: "https://www.therugbypaper.co.uk/news/japan-coach",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "recap",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("returns an empty result after one recap search has no allowed facts", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
    expect(result.facts).toEqual([]);
    expect(dbMock.upsert).not.toHaveBeenCalled();
  });

  it("does not retry a preview search when non-empty facts have no statistics", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "The head coach praised Kobe Steelers' preparation this week.",
            source_url: "https://www.therugbypaper.co.uk/news/preview",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("refetches cached facts with missing prompt version metadata", async () => {
    const cachedRows = [
      cachedFact({
        content_type: "recap",
        metadata: null,
      }),
    ];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "recap",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.cached).toBe(false);
    expect(result.fetched).toBe(true);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("keeps preview freshness expiry even when cached prompt version is current", async () => {
    const cachedRows = [
      cachedFact({
        content_type: "preview",
        fetched_at: "2026-06-08T12:00:00.000Z",
      }),
    ];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.cached).toBe(false);
    expect(result.fetched).toBe(true);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("refetches preview cached facts from stale prompt versions inside the freshness window", async () => {
    const cachedRows = [
      cachedFact({
        content_type: "preview",
        metadata: { prompt_version: "sourced-facts@1.2.0" },
      }),
    ];
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder(cachedRows);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.cached).toBe(false);
    expect(result.fetched).toBe(true);
    expect(openAIMock.createWebSearchJsonResponse).toHaveBeenCalledOnce();
  });

  it("stores only allowlisted web-search facts", async () => {
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Kobe Steelers expect Malcolm Marx to miss the final through injury.",
            source_url: "https://www.therugbypaper.co.uk/news/marx",
          },
          {
            confidence: "high",
            fact: "A betting site lists made-up team news.",
            source_url: "https://www.sportytrader.com/rugby",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const result = await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(result.fetched).toBe(true);
    expect(result.facts).toHaveLength(1);
    expect(dbMock.upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          fact: "Kobe Steelers expect Malcolm Marx to miss the final through injury.",
          source_domain: "therugbypaper.co.uk",
        }),
      ],
      { onConflict: "match_id,content_type,fact" },
    );
    expect(consoleInfo).toHaveBeenCalledWith(
      "Sourced facts rejected by disallowed domain",
      { "sportytrader.com": 1 },
    );
    consoleInfo.mockRestore();
  });

  it("stores recap fact_ja and normalizes missing or blank values to null", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({
        facts: [
          {
            confidence: "medium",
            fact: "Kobe Steelers expect Malcolm Marx to miss the final through injury.",
            fact_ja:
              "コベルコ神戸スティーラーズは、マルコム・マークスが負傷により決勝戦を欠場する見込みだとした。",
            source_url: "https://www.therugbypaper.co.uk/news/marx",
          },
          {
            confidence: "medium",
            fact: "Kobe have named an unchanged squad for the final.",
            fact_ja: " ",
            source_url: "https://www.therugbypaper.co.uk/news/kobe-squad",
          },
        ],
      }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "recap",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    expect(dbMock.upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          fact: "Kobe Steelers expect Malcolm Marx to miss the final through injury.",
          fact_ja:
            "コベルコ神戸スティーラーズは、マルコム・マークスが負傷により決勝戦を欠場する見込みだとした。",
        }),
        expect.objectContaining({
          fact: "Kobe have named an unchanged squad for the final.",
          fact_ja: null,
        }),
      ]),
      { onConflict: "match_id,content_type,fact" },
    );
  });

  it("scopes web search away from DB-authoritative records and results", async () => {
    dbMock.from.mockImplementation((table: string) => {
      if (table === "matches") return createMatchBuilder();
      if (table === "pipeline_runs") {
        return createPipelineRunsBuilder(dbMock.pipelineRun);
      }
      if (table === "match_sourced_facts") {
        return createSourcedFactsBuilder([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    openAIMock.createWebSearchJsonResponse.mockResolvedValue({
      model: "gpt-4o-2024-11-20",
      text: JSON.stringify({ facts: [] }),
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    await fetchSourcedFactsForMatch({
      contentType: "preview",
      force: true,
      matchId: "match-1",
      now: new Date("2026-06-09T18:00:00.000Z"),
    });

    const input = openAIMock.createWebSearchJsonResponse.mock.calls[0]?.[0]
      ?.input as string;
    expect(input).not.toContain("head-to-head");
    expect(input).not.toContain("recent form");
    expect(input).toContain("player news such as retirements");
    expect(input).toContain(
      "Do not return past result scores, league standings, or win/loss records",
    );
    expect(input).toContain(
      "Do not return past-match dates or relative recency phrasing",
    );
  });
});
