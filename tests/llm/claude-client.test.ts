import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  createTextResponse: vi.fn(),
  env: { ANTHROPIC_API_KEY: "test-key" as string | undefined },
}));

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 529;
  }
  return {
    default: class {
      static APIError = APIError;
      messages = { create: mocks.create };
    },
  };
});
vi.mock("@/lib/env", () => ({
  getServerEnv: () => mocks.env,
  hasConfiguredValue: (value: string) => value.trim().length > 0,
}));
vi.mock("@/lib/llm/openai", () => ({
  createTextResponse: mocks.createTextResponse,
}));

import { createModelTextResponse } from "@/lib/llm/claude-client";
import { MODELS } from "@/lib/llm/models";

const message = (text: string, stop_reason = "end_turn") => ({
  content: [{ type: "thinking" }, { text, type: "text" }],
  model: MODELS.QA,
  stop_reason,
  usage: { input_tokens: 10, output_tokens: 5 },
});

describe("createModelTextResponse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.env.ANTHROPIC_API_KEY = "test-key";
    mocks.createTextResponse.mockResolvedValue({ text: "fallback" });
  });

  it("returns the JSON without a code fence and reports usage", async () => {
    mocks.create.mockResolvedValue(message('```json\n{"a":1}\n```'));

    await expect(
      createModelTextResponse({
        fallbackModel: MODELS.FAST,
        input: "check",
        jsonMode: true,
        model: MODELS.QA,
      }),
    ).resolves.toEqual({
      model: MODELS.QA,
      text: '{"a":1}',
      usage: { inputTokens: 10, outputTokens: 5 },
    });
    expect(mocks.createTextResponse).not.toHaveBeenCalled();
  });

  it.each([
    ["the call fails", () => mocks.create.mockRejectedValue(new Error("x"))],
    [
      "the answer is cut off",
      () => mocks.create.mockResolvedValue(message("{", "max_tokens")),
    ],
    [
      "the answer is refused",
      () => mocks.create.mockResolvedValue(message("", "refusal")),
    ],
    ["the key is missing", () => (mocks.env.ANTHROPIC_API_KEY = undefined)],
  ])("uses the fallback model when %s", async (_, arrange) => {
    arrange();

    await createModelTextResponse({
      fallbackModel: MODELS.FAST,
      input: "check",
      jsonMode: true,
      model: MODELS.QA,
    });

    expect(mocks.createTextResponse).toHaveBeenCalledWith({
      input: "check",
      jsonMode: true,
      model: MODELS.FAST,
    });
  });
});
