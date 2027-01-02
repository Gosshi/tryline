import { describe, expect, it } from "vitest";

import { getResultHeadline } from "@/lib/format/result-headline";

import type { MatchListItem } from "@/lib/db/queries/matches";
import type { ResultHeadlineEvent } from "@/lib/format/result-headline";

const team = (id: string, name: string) => ({
  id,
  name,
  shortCode: name,
  slug: id,
});

function headline(
  homeScore: number | null,
  awayScore: number | null,
  events: [number | null, string, "a" | "h", string?][] = [],
) {
  return getResultHeadline(
    {
      awayScore,
      awayTeam: team("a", "アウェー"),
      homeScore,
      homeTeam: team("h", "ホーム"),
    } as MatchListItem,
    events.map(
      ([minute, type, teamId, playerName = "山田太郎"], index) =>
        ({
          minute,
          playerName: playerName === "山田太郎" ? `選手${index}` : playerName,
          teamId,
          type,
        }) satisfies ResultHeadlineEvent,
    ),
  );
}

describe("getResultHeadline", () => {
  it("falls back to the margin without usable scoring events", () => {
    expect(headline(10, 7)).toBe("ホーム 3点差で勝利");
    expect(headline(10, 7, [[5, "try", "h"]])).toBe("ホーム 3点差で勝利");
    expect(headline(5, 0, [[null, "try", "h"]])).toBe("ホーム 5点差で勝利");
    expect(headline(7, 7)).toBe("引き分け");
    expect(headline(null, null)).toBeNull();
  });

  it("separates a late comeback from a late winner at level scores", () => {
    expect(
      headline(7, 5, [
        [10, "try", "a"],
        [76, "conversion", "h"],
        [76, "try", "h"],
      ]),
    ).toBe("ホーム 76分に勝ち越し");
    expect(
      headline(8, 6, [
        [10, "penalty_goal", "a"],
        [20, "penalty_goal", "a"],
        [30, "penalty_goal", "h"],
        [80, "try", "h"],
      ]),
    ).toBe("ホーム 終了間際に逆転");
  });

  it("names the biggest deficit overturned", () => {
    expect(
      headline(15, 10, [
        [5, "try", "a"],
        [9, "try", "a"],
        [20, "try", "h"],
        [40, "try", "h"],
        [50, "try", "h"],
      ]),
    ).toBe("ホーム 10点差をひっくり返す");
  });

  it("names a hat-trick, but not in Latin letters", () => {
    const tries = (name: string): [number, string, "a" | "h", string][] => [
      [5, "try", "h", name],
      [9, "try", "h", name],
      [20, "try", "h", name],
      [60, "try", "a", "相手"],
    ];
    expect(headline(15, 5, tries("大西 将史"))).toBe(
      "ホーム 大西将史が3トライ",
    );
    expect(headline(15, 5, tries("Poynton"))).toBe(
      "ホーム 一度もリードを許さず勝利",
    );
  });

  it("names the team that levelled a draw", () => {
    expect(
      headline(5, 5, [
        [5, "try", "h"],
        [64, "try", "a"],
      ]),
    ).toBe("アウェー 64分に追いつき引き分け");
  });
});
