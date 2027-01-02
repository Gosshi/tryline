import Anthropic from "@anthropic-ai/sdk";

import { getServerEnv, hasConfiguredValue } from "@/lib/env";
import { MODELS } from "@/lib/llm/models";
import { createTextResponse } from "@/lib/llm/openai";

import type { OpenAITextResponse } from "@/lib/llm/openai";

// Thinking tokens count towards this limit, so leave room above the JSON.
const MAX_TOKENS = 16_000;
// The content routes stop at 300 seconds and may check an article twice.
const TIMEOUT_MS = 90_000;

let anthropicClient: Anthropic | undefined;

function getAnthropicClient(): Anthropic | null {
  const apiKey = getServerEnv().ANTHROPIC_API_KEY;
  if (!apiKey || !hasConfiguredValue(apiKey)) return null;

  return (anthropicClient ??= new Anthropic({
    apiKey,
    maxRetries: 0,
    timeout: TIMEOUT_MS,
  }));
}

function stripCodeFence(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}

async function createClaudeResponse(
  client: Anthropic,
  options: { input: string; model: string },
): Promise<OpenAITextResponse> {
  const message = await client.messages.create({
    max_tokens: MAX_TOKENS,
    messages: [{ content: options.input, role: "user" }],
    model: options.model,
    output_config: { effort: "medium" },
  });

  if (message.stop_reason !== "end_turn") {
    throw new Error(`Claude stopped with ${message.stop_reason}`);
  }

  return {
    model: message.model,
    text: stripCodeFence(
      message.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join(""),
    ),
    usage: {
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
    },
  };
}

/** Runs the article check. A missing key or a Claude failure must not stop publishing. */
export async function createQaTextResponse(options: {
  input: string;
  model: string;
}): Promise<OpenAITextResponse> {
  if (!options.model.startsWith("claude-")) {
    return createTextResponse({ ...options, jsonMode: true });
  }

  const client = getAnthropicClient();
  if (client) {
    try {
      return await createClaudeResponse(client, options);
    } catch (error) {
      // Log the class and status only: the error body can echo the request.
      console.error("[qa] Claude check failed; using the fallback model", {
        name: error instanceof Error ? error.name : "unknown",
        status: error instanceof Anthropic.APIError ? error.status : undefined,
      });
    }
  } else {
    console.warn("[qa] ANTHROPIC_API_KEY is not set; using the fallback model");
  }

  return createTextResponse({
    input: options.input,
    jsonMode: true,
    model: MODELS.FAST,
  });
}
