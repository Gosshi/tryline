import { beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "t".repeat(40);
const MATCH_ID = "1e74662b-af45-4ef1-b267-156eb87329d5";

const mocks = vi.hoisted(() => ({
  afterTasks: [] as Array<() => Promise<void>>,
  decide: vi.fn(),
  earlier: [] as Array<{ id: string }>,
  from: vi.fn(),
  generate: vi.fn(),
  match: null as unknown,
  save: vi.fn(),
  token: undefined as string | undefined,
}));

vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => mocks.afterTasks.push(task),
}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ RESEARCH_INGEST_TOKEN: mocks.token }),
}));
vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: () => ({ from: mocks.from }),
}));
vi.mock("@/lib/cron/generation-claim", () => ({
  withGenerationClaim: (
    _db: unknown,
    _target: unknown,
    generate: () => Promise<unknown>,
  ) => generate(),
}));
vi.mock("@/lib/llm/pipeline", () => ({ generateMatchContent: mocks.generate }));
vi.mock("@/lib/sourced-facts/manual-entry", () => ({
  decideManualFactRegeneration: mocks.decide,
  saveManualResearchFacts: mocks.save,
}));

import { POST } from "@/app/api/research/facts/route";
import { isAcceptableResearchSource } from "@/lib/ops/research-ingest";

const hours = (count: number) =>
  new Date(Date.now() + count * 60 * 60 * 1000).toISOString();

function text(facts = 1, url = "https://league-one.jp/news/1") {
  return [
    `## ホーム 対 アウェイ — https://www.trylinerugby.com/matches/${MATCH_ID}`,
    `### 出典: ${url}`,
    ...Array.from({ length: facts }, (_, index) => `- 事実${index + 1}。`),
  ].join("\n");
}

function post(body: unknown, token: string | null = TOKEN) {
  return POST(
    new Request("https://www.trylinerugby.com/api/research/facts", {
      body: JSON.stringify(body),
      headers: token === null ? {} : { "X-Research-Token": token },
      method: "POST",
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.afterTasks.length = 0;
  mocks.earlier = [];
  mocks.token = TOKEN;
  mocks.match = {
    competition: { family: "league-one" },
    kickoff_at: hours(18),
    status: "scheduled",
  };
  mocks.from.mockImplementation(() => {
    const builder = {
      eq: () => builder,
      limit: () => Promise.resolve({ data: mocks.earlier, error: null }),
      maybeSingle: () => Promise.resolve({ data: mocks.match, error: null }),
      select: () => builder,
    };
    return builder;
  });
  mocks.save.mockResolvedValue({
    contentType: "preview",
    duplicateCount: 0,
    rejectedSources: [],
    savedCount: 1,
  });
  mocks.decide.mockResolvedValue("generate");
  mocks.generate.mockResolvedValue({ status: "published" });
});

describe("research facts API", () => {
  it.each([
    ["no token", TOKEN, null],
    ["a wrong token", TOKEN, "x".repeat(40)],
    ["an unset server token", undefined, TOKEN],
    ["a short server token", "short", "short"],
  ])("is hidden with %s", async (_name, server, sent) => {
    mocks.token = server;
    expect((await post({ text: text() }, sent)).status).toBe(404);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("saves one match, answers, then generates once", async () => {
    const response = await post({ text: text(2) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      generation: "generate",
      savedCount: 1,
    });
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        entryPath: "claude_research",
        matchId: MATCH_ID,
      }),
    );
    expect(mocks.generate).not.toHaveBeenCalled();
    for (const task of mocks.afterTasks) await task();
    expect(mocks.generate).toHaveBeenCalledExactlyOnceWith(
      MATCH_ID,
      "preview",
      "ja",
    );
  });

  it("only checks the text on a dry run", async () => {
    const response = await post({ dryRun: true, text: text(3) });
    expect(await response.json()).toMatchObject({ dryRun: true, factCount: 3 });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.afterTasks).toHaveLength(0);
  });

  it("does not generate when nothing new was saved", async () => {
    mocks.save.mockResolvedValue({
      contentType: "preview",
      duplicateCount: 1,
      rejectedSources: [],
      savedCount: 0,
    });
    await post({ text: text() });
    expect(mocks.decide).not.toHaveBeenCalled();
    expect(mocks.afterTasks).toHaveLength(0);
  });

  it("refuses a second registration for the same match", async () => {
    mocks.earlier = [{ id: "fact" }];
    const response = await post({ text: text() });
    expect(response.status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([
    ["two matches", `${text()}\n${text().replace("1e74662b", "2e74662b")}`],
    ["no match", "- 事実。"],
    ["too many facts", text(16)],
    ["only blocked sources", text(1, "https://www.rugbypass.com/news/1")],
  ])("refuses %s", async (_name, body) => {
    expect((await post({ text: body })).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([
    ["a retired competition", { competition: { family: "urc" } }],
    ["a distant match", { kickoff_at: hours(24 * 5) }],
    ["an unfinished match", { kickoff_at: hours(-1) }],
    ["an old match", { kickoff_at: hours(-24 * 8), status: "finished" }],
  ])("refuses %s", async (_name, change) => {
    mocks.match = { ...(mocks.match as object), ...change };
    expect((await post({ text: text() })).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([
    ["https://league-one.jp/news/1", true],
    ["https://www.kobesteelers.com/interview/post1/", true],
    ["http://league-one.jp/news/1", false],
    ["https://127.0.0.1/a", false],
    ["https://localhost/a", false],
    ["https://[::1]/a", false],
    ["https://db.internal/a", false],
    ["https://league-one.jp:8443/a", false],
    ["https://www.trylinerugby.com/matches/a", false],
    ["https://notespn.com/a", true],
  ])("judges the source %s", (url, expected) => {
    expect(isAcceptableResearchSource(url)).toBe(expected);
  });
});
