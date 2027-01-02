import { createHash, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/lib/env";

export const RESEARCH_TOKEN_HEADER = "x-research-token";
const MIN_TOKEN_LENGTH = 32;

/** An unset or short token keeps the endpoint closed. */
export function isResearchRequestAuthorized(request: Request): boolean {
  const expected = getServerEnv().RESEARCH_INGEST_TOKEN?.trim() ?? "";
  const received = request.headers.get(RESEARCH_TOKEN_HEADER)?.trim() ?? "";
  if (expected.length < MIN_TOKEN_LENGTH || !received) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(expected), digest(received));
}
