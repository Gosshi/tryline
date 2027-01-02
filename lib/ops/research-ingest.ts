import { publishesMatchArticles } from "@/lib/competitions/article-policy";
import { getSupabaseServerClient } from "@/lib/db/server";
import { splitBulkResearchPaste } from "@/lib/ops/bulk-research-paste";

import type { ParsedResearchPaste } from "@/lib/discord/research-paste";
import type { ContentType } from "@/lib/llm/types";

export const MAX_RESEARCH_FACTS = 15;
const DAY_MS = 24 * 60 * 60 * 1000;
const PREVIEW_WINDOW_MS = 3 * DAY_MS;
const RECAP_WINDOW_MS = 7 * DAY_MS;

// Sites whose terms forbid automated use (docs/chatgpt-prompts/README.md),
// and our own pages, which must not become evidence for themselves.
const BLOCKED_SOURCE_DOMAINS = [
  "planetrugby.com",
  "rugbypass.com",
  "world.rugby",
  "espn.com",
  "bbc.com",
  "bbc.co.uk",
  "trylinerugby.com",
  "chatgpt.com",
];

export function isAcceptableResearchSource(sourceUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/u, "");
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.port &&
    // A public name ends in letters: this refuses IP addresses and localhost.
    /\.[a-z]{2,}$/u.test(host) &&
    !/\.(?:internal|local|localhost)$/u.test(host) &&
    !BLOCKED_SOURCE_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    )
  );
}

export type ResearchSubmission = {
  contentType: ContentType;
  factCount: number;
  matchId: string;
  paste: ParsedResearchPaste;
  refusedSources: string[];
};

/** Checks one match of automated research. Nothing is saved here. */
export async function checkResearchSubmission(
  text: string,
  now = new Date(),
): Promise<ResearchSubmission | { error: string; status: 400 | 404 | 409 }> {
  const { blocks } = splitBulkResearchPaste(text);
  const [block] = blocks;
  if (blocks.length !== 1 || !block?.matchId) {
    return { error: "one_match_heading_required", status: 400 };
  }
  const { matchId } = block;

  const refusedSources = block.paste.sources
    .map((source) => source.sourceUrl)
    .filter((url) => !isAcceptableResearchSource(url));
  const paste = {
    ...block.paste,
    sources: block.paste.sources.filter((source) =>
      isAcceptableResearchSource(source.sourceUrl),
    ),
  };
  const factCount = paste.sources.reduce(
    (count, source) => count + source.facts.length,
    0,
  );
  if (factCount === 0) return { error: "no_facts", status: 400 };
  if (factCount > MAX_RESEARCH_FACTS) {
    return { error: "too_many_facts", status: 400 };
  }

  const db = getSupabaseServerClient();
  const { data: match, error } = await db
    .from("matches")
    .select(
      "kickoff_at, status, competition:competitions!matches_competition_id_fkey (family)",
    )
    .eq("id", matchId)
    .maybeSingle();
  if (error) throw error;
  if (!match) return { error: "match_not_found", status: 404 };
  if (!publishesMatchArticles(match.competition?.family)) {
    return { error: "competition_has_no_articles", status: 400 };
  }

  const untilKickoff = Date.parse(match.kickoff_at) - now.getTime();
  const contentType: ContentType = untilKickoff > 0 ? "preview" : "recap";
  const inWindow =
    contentType === "preview"
      ? match.status === "scheduled" && untilKickoff <= PREVIEW_WINDOW_MS
      : match.status === "finished" && -untilKickoff <= RECAP_WINDOW_MS;
  if (!inWindow) return { error: "match_out_of_window", status: 400 };

  // A second run words the same facts differently, so the exact-text
  // de-duplication would not catch it and the article would be paid for twice.
  const { data: earlier, error: earlierError } = await db
    .from("match_sourced_facts")
    .select("id")
    .eq("match_id", matchId)
    .eq("content_type", contentType)
    .eq("metadata->>entry_path", "claude_research")
    .limit(1);
  if (earlierError) throw earlierError;
  if (earlier.length > 0) return { error: "already_registered", status: 409 };

  return { contentType, factCount, matchId, paste, refusedSources };
}
