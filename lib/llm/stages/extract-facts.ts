import {
  collectSupportedNumbers,
  getMatchTeamStandings,
  hasUnsupportedTacticalNumber,
} from "@/lib/content/team-total-guard";
import { MODELS } from "@/lib/llm/models";
import { createTextResponse } from "@/lib/llm/openai";
import {
  buildExtractTacticalPointsPrompt,
  PROMPT_VERSION,
} from "@/lib/llm/prompts/extract-tactical-points";

import type {
  AssembledContentInput,
  FactExtractionResult,
} from "@/lib/llm/types";

const MAX_EVENTS = 40;
const APPROX_TOKEN_WARNING_THRESHOLD = 20_000;

export type FactExtractionResponse = {
  result: FactExtractionResult;
  modelVersion: string;
  promptVersion: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  attempts: number;
};

function parseFactExtraction(jsonText: string): FactExtractionResult {
  const parsed = JSON.parse(jsonText) as FactExtractionResult;
  const pointCount = Array.isArray(parsed.tactical_points)
    ? parsed.tactical_points.length
    : 0;

  if (pointCount < 2 || pointCount > 5) {
    throw new Error("extract-facts must return 2 to 5 tactical points");
  }

  return parsed;
}

// The table also holds other teams, and the model has copied their totals into
// this match's comparison (236 points from the top row instead of 211). Only the
// two teams are passed on, with the difference already calculated.
function trimAssembledInput(
  input: AssembledContentInput,
): AssembledContentInput {
  return {
    ...input,
    competition_standings: getMatchTeamStandings(input).map((row) => ({
      ...row,
      points_diff: row.points_for - row.points_against,
    })),
    match_events: input.match_events.slice(0, MAX_EVENTS),
  };
}

function dropUnsupportedPoints(
  result: FactExtractionResult,
  input: AssembledContentInput,
): FactExtractionResult {
  const supported = collectSupportedNumbers(input);
  return {
    ...result,
    tactical_points: result.tactical_points.filter((point) => {
      const unsupported = [
        point.home_situation,
        point.away_situation,
        point.matchup_implication,
      ].some((text) => hasUnsupportedTacticalNumber(text ?? "", input, supported));
      if (unsupported) {
        console.warn("[extract-facts] dropped point with unsupported number", {
          matchId: input.match.id,
          point: point.tactical_dimension,
        });
      }
      return !unsupported;
    }),
  };
}

function warnIfPromptInputIsLarge(input: AssembledContentInput): void {
  const approximateTokens = JSON.stringify(input).length / 4;

  if (approximateTokens > APPROX_TOKEN_WARNING_THRESHOLD) {
    console.warn(
      `extract-facts prompt input is approximately ${Math.round(approximateTokens)} tokens after trimming`,
    );
  }
}

export async function extractTacticalPoints(
  input: AssembledContentInput,
  model: string = MODELS.FAST,
): Promise<FactExtractionResponse> {
  const trimmedInput = trimAssembledInput(input);
  warnIfPromptInputIsLarge(trimmedInput);

  const prompt = buildExtractTacticalPointsPrompt(trimmedInput);
  let attempts = 0;

  while (attempts < 2) {
    attempts += 1;

    const response = await createTextResponse({
      model,
      input: prompt,
      jsonMode: true,
    });

    try {
      const result = dropUnsupportedPoints(
        parseFactExtraction(response.text),
        input,
      );

      return {
        result,
        modelVersion: response.model,
        promptVersion: PROMPT_VERSION,
        usage: response.usage,
        attempts,
      };
    } catch (error) {
      if (attempts >= 2) {
        throw error;
      }
    }
  }

  throw new Error("unreachable");
}
