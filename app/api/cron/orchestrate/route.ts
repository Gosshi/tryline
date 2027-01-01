import { NextResponse } from "next/server";

import { POST as ingestLeagueOneLineupsRoute } from "@/app/api/cron/ingest-league-one-lineups/route";
import { POST as ingestLineupsRoute } from "@/app/api/cron/ingest-lineups/route";
import { assertCronAuthorized, CronUnauthorizedError } from "@/lib/cron/auth";
import { runOrchestrate } from "@/lib/cron/orchestrate";
import { getSupabaseServerClient } from "@/lib/db/server";
import { getServerEnv } from "@/lib/env";
import { notifyRecapGenerationSkipped } from "@/lib/llm/notify";
import { generateMatchContent } from "@/lib/llm/pipeline";
import { fetchSourcedFactsForMatch } from "@/lib/llm/sourced-facts/fetch";

import type { PushMatchInfo, RunOrchestrateDeps } from "@/lib/cron/orchestrate";

export const maxDuration = 300;

async function ingestLineups(
  matchId: string,
  competitionFamily?: string | null,
): Promise<"triggered" | "no_url"> {
  const { CRON_SECRET } = getServerEnv();
  const route =
    competitionFamily === "league-one"
      ? ingestLeagueOneLineupsRoute
      : ingestLineupsRoute;
  const pathname =
    competitionFamily === "league-one"
      ? "ingest-league-one-lineups"
      : "ingest-lineups";
  const response = await route(
    new Request(`http://localhost/api/cron/${pathname}?match_id=${matchId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CRON_SECRET}`,
      },
    }),
  );

  if (response.ok) {
    return "triggered";
  }

  if (response.status === 400) {
    const body = await response.json();

    if (body?.error === "matches.external_ids.wikipedia_url is not set") {
      return "no_url";
    }
  }

  throw new Error(`ingest-lineups failed with status ${response.status}`);
}

async function sendPushNotification(info: PushMatchInfo): Promise<void> {
  const { CRON_SECRET } = getServerEnv();
  const baseUrl = process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000";
  const response = await fetch(`${baseUrl}/api/push/send`, {
    body: JSON.stringify(info),
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`push/send failed: ${response.status}`);
  }
}

function createDeps(): RunOrchestrateDeps {
  return {
    db: getSupabaseServerClient(),
    fetchSourcedFacts: async (matchId, contentType) => {
      await fetchSourcedFactsForMatch({ contentType, matchId });
    },
    generateContent: generateMatchContent,
    ingestLineups,
    sendPushNotification,
  };
}

/**
 * Evening run on Vercel cron: previews held for research are released at 22:00
 * JST, and GitHub Actions does not reliably start before early kickoffs.
 */
export async function GET(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await runOrchestrate({
      ...createDeps(),
      contentTypes: ["preview"],
    });
    console.info("[orchestrate] evening preview run", {
      previews: result.previews,
      remaining: result.remaining.previews,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CronUnauthorizedError) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    console.error("[orchestrate] evening preview run failed", error);

    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await runOrchestrate({
      ...createDeps(),
      notifyRecapSkipped: notifyRecapGenerationSkipped,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CronUnauthorizedError) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    console.error("[orchestrate] failed", error);

    return NextResponse.json(
      {
        previews: { triggered: 0, skipped: 0 },
        lineups: {
          triggered: 0,
          no_url: 0,
          preview_triggered: 0,
          preview_no_url: 0,
          recap_triggered: 0,
          recap_no_url: 0,
        },
        recaps: { triggered: 0, skipped: 0 },
      },
      { status: 200 },
    );
  }
}
