import type { Database } from "@/lib/db/types";
import type { ContentType } from "@/lib/llm/types";
import type { SupabaseClient } from "@supabase/supabase-js";

/** pipeline_runs stage that marks a match as being generated right now. */
export const GENERATION_CLAIM_STAGE = 6;
/** Longer than the 300-second function limit, shorter than the 15-minute gap between evening runs. */
export const GENERATION_CLAIM_TTL_MS = 10 * 60 * 1000;

export type GenerationClaim = {
  acquired: boolean;
  release: () => Promise<void>;
};

type ClaimTarget = { contentType: ContentType; matchId: string };

const noRelease = async () => {};

async function releaseClaim(db: SupabaseClient<Database>, claimId: string) {
  try {
    const { error } = await db.from("pipeline_runs").delete().eq("id", claimId);
    if (error) throw error;
  } catch (error) {
    console.error("[generation-claim] failed to release", { claimId, error });
  }
}

/**
 * Marks a match as being generated, and reports whether another run got there
 * first. Claim storage problems never block generation: a missing article is
 * worse than a duplicate one.
 */
export async function acquireGenerationClaim(
  db: SupabaseClient<Database>,
  {
    contentType,
    matchId,
    yieldToOthers,
  }: ClaimTarget & { yieldToOthers: boolean },
): Promise<GenerationClaim> {
  let release = noRelease;
  try {
    const { data: own, error } = await db
      .from("pipeline_runs")
      .insert({
        content_type: contentType,
        cost_usd: 0,
        duration_ms: 0,
        match_id: matchId,
        output: { claim: true },
        stage: GENERATION_CLAIM_STAGE,
        status: "retry",
      })
      .select("id, created_at")
      .single();
    if (error) throw error;
    release = () => releaseClaim(db, own.id);
    if (!yieldToOthers) return { acquired: true, release };

    const { data: claims, error: claimsError } = await db
      .from("pipeline_runs")
      .select("id")
      .eq("match_id", matchId)
      .eq("content_type", contentType)
      .eq("stage", GENERATION_CLAIM_STAGE)
      .gte(
        "created_at",
        new Date(
          Date.parse(own.created_at) - GENERATION_CLAIM_TTL_MS,
        ).toISOString(),
      )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(1);
    if (claimsError) throw claimsError;
    const [first] = claims;
    if (first && first.id !== own.id) {
      await release();
      return { acquired: false, release: noRelease };
    }
  } catch (error) {
    console.error("[generation-claim] continuing without a claim check", {
      contentType,
      matchId,
      error,
    });
  }
  return { acquired: true, release };
}

/** Generates regardless of other runs, while telling them to skip this match. */
export async function withGenerationClaim<T>(
  db: SupabaseClient<Database>,
  target: ClaimTarget,
  generate: () => Promise<T>,
): Promise<T> {
  const claim = await acquireGenerationClaim(db, {
    ...target,
    yieldToOthers: false,
  });
  try {
    return await generate();
  } finally {
    await claim.release();
  }
}
