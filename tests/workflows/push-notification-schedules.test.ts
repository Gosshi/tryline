import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("push notification schedules", () => {
  it("schedules three jobs on Vercel and preserves weekly digest", async () => {
    const { crons } = JSON.parse(await readFile("vercel.json", "utf8")) as {
      crons: Array<{ path: string; schedule: string }>;
    };

    expect(crons).toEqual(
      expect.arrayContaining([
        {
          path: "/api/cron/send-prematch-notifications",
          schedule: "*/30 * * * *",
        },
        {
          path: "/api/cron/send-content-notifications",
          schedule: "*/30 * * * *",
        },
        { path: "/api/cron/x-post-reminders", schedule: "10,40 * * * *" },
        { path: "/api/cron/weekly-digest", schedule: "0 12 * * 1" },
        // 22:05 and 22:20 JST, after the 22:00 research hold ends.
        { path: "/api/cron/orchestrate", schedule: "5,20 13 * * *" },
      ]),
    );

    for (const { path } of crons) {
      const route = await readFile(`app${path}/route.ts`, "utf8");
      expect(route, path).toMatch(/^export (?:async )?function GET\(/m);
    }
  });

  it("refreshes recaps by hand only", async () => {
    const workflow = await readFile(
      ".github/workflows/cron-post-match-recap-refresh.yml",
      "utf8",
    );

    expect(workflow).not.toMatch(/^\s*schedule:/m);
    expect(workflow).toMatch(/^\s*workflow_dispatch:/m);
  });

  it.each(["prematch", "content"])(
    "keeps %s notifications dispatchable by hand only",
    async (kind) => {
      const workflow = await readFile(
        `.github/workflows/cron-send-${kind}-notifications.yml`,
        "utf8",
      );

      expect(workflow).not.toMatch(/^\s*schedule:/m);
      expect(workflow).toMatch(/^\s*workflow_dispatch:/m);
    },
  );
});
