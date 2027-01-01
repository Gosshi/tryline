import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  family: "top-14",
  assemble: vi.fn(),
  openai: vi.fn(),
  from: vi.fn(),
  single: vi.fn(),
}));
vi.mock("@/lib/llm/client", () => ({ getOpenAIClient: mocks.openai }));
vi.mock("@/lib/llm/stages/assemble", () => ({
  assembleMatchContentInput: mocks.assemble,
}));
vi.mock("@/lib/db/server", () => ({
  getSupabaseServerClient: () => ({ from: mocks.from }),
}));
import { generateMatchContent } from "@/lib/llm/pipeline";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.family = "top-14";
  mocks.assemble.mockRejectedValue(new Error("assemble reached"));
  mocks.single.mockImplementation(async () => ({
    data: { competition: { family: mocks.family } },
    error: null,
  }));
  mocks.from.mockReturnValue({
    select: () => ({ eq: () => ({ single: mocks.single }) }),
  });
});
describe("retired pipeline entry guard", () => {
  it.each(
    ["top-14", "premiership", "urc"].flatMap((family) =>
      [true, false].map((persist) => ({ family, persist })),
    ),
  )(
    "skips retired matches without LLM, assembly, logs or writes ($family, persist=$persist)",
    async ({ family, persist }) => {
      mocks.family = family;
      expect(
        await generateMatchContent("retired", "preview", "ja", { persist }),
      ).toEqual({
        status: "skipped",
        skipReason: "competition_retired",
        qa: null,
        matchId: "retired",
        contentType: "preview",
      });
      expect(mocks.single).toHaveBeenCalledTimes(1);
      expect(mocks.from.mock.calls).toEqual([["matches"]]);
      expect(mocks.assemble).not.toHaveBeenCalled();
      expect(mocks.openai).not.toHaveBeenCalled();
    },
  );
  it("skips schedule-only competitions without LLM or assembly", async () => {
    mocks.family = "super-rugby-pacific";
    expect(await generateMatchContent("schedule-only", "recap")).toEqual({
      status: "skipped",
      skipReason: "competition_schedule_only",
      qa: null,
      matchId: "schedule-only",
      contentType: "recap",
    });
    expect(mocks.assemble).not.toHaveBeenCalled();
    expect(mocks.openai).not.toHaveBeenCalled();
  });
  it("still assembles League One matches", async () => {
    mocks.family = "league-one";
    await expect(generateMatchContent("active", "preview")).rejects.toThrow(
      "assemble reached",
    );
    expect(mocks.assemble).toHaveBeenCalledWith("active", "ja", "preview");
  });
  it("propagates failure to read the competition", async () => {
    mocks.single.mockResolvedValue({
      data: null,
      error: new Error("lookup failed"),
    });
    await expect(generateMatchContent("retired", "recap")).rejects.toThrow(
      "lookup failed",
    );
    expect(mocks.assemble).not.toHaveBeenCalled();
  });
});
