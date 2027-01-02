import { after } from "next/server";
import { z } from "zod";

import { isResearchRequestAuthorized } from "@/lib/auth/research";
import { withGenerationClaim } from "@/lib/cron/generation-claim";
import { getSupabaseServerClient } from "@/lib/db/server";
import { generateMatchContent } from "@/lib/llm/pipeline";
import { checkResearchSubmission } from "@/lib/ops/research-ingest";
import {
  decideManualFactRegeneration,
  saveManualResearchFacts,
} from "@/lib/sourced-facts/manual-entry";

export const maxDuration = 300;

const inputSchema = z.object({
  dryRun: z.boolean().default(false),
  text: z.string().max(20_000),
});

/** Registers one match of research from the scheduled Claude task (D043). */
export async function POST(request: Request) {
  if (!isResearchRequestAuthorized(request)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }

  const checked = await checkResearchSubmission(input.data.text);
  if ("error" in checked) {
    return Response.json({ error: checked.error }, { status: checked.status });
  }
  const { contentType, factCount, matchId, paste, refusedSources } = checked;
  const summary = {
    contentType,
    matchId,
    refusedSources,
    skippedLines: paste.skippedLines,
  };
  if (input.data.dryRun) {
    return Response.json({ ...summary, dryRun: true, factCount });
  }

  const saved = await saveManualResearchFacts({
    entryPath: "claude_research",
    matchId,
    paste,
  });
  const action =
    saved.savedCount > 0 && saved.contentType
      ? await decideManualFactRegeneration({
          contentType: saved.contentType,
          matchId,
        })
      : "none";
  const savedType = saved.contentType;
  if (action !== "none" && savedType) {
    // One article per match; the caller sends each match once.
    after(async () => {
      try {
        const result = await withGenerationClaim(
          getSupabaseServerClient(),
          { contentType: savedType, matchId },
          () => generateMatchContent(matchId, savedType, "ja"),
        );
        console.info("[research] generation finished", {
          contentType: savedType,
          matchId,
          status: result.status,
        });
      } catch (error) {
        console.error("[research] generation failed", {
          contentType: savedType,
          matchId,
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    });
  }

  return Response.json({
    ...summary,
    duplicateCount: saved.duplicateCount,
    generation: action,
    rejectedSources: saved.rejectedSources,
    savedCount: saved.savedCount,
  });
}
