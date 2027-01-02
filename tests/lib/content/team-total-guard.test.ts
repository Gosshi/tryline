import { describe, expect, it } from "vitest";

import { findUnsupportedTeamTotals } from "@/lib/content/team-total-guard";

import type { AssembledContentInput } from "@/lib/llm/types";

const team = (name: string) => ({
  id: name,
  name,
  english_name: null,
  short_code: null,
  country: "",
});
const standing = (
  team_name: string,
  points_for: number,
  points_against: number,
  tries_for: number,
) => ({
  position: 1,
  team_name,
  played: 6,
  won: 4,
  drawn: 0,
  lost: 2,
  points_for,
  points_against,
  tries_for,
  bonus_points_try: 0,
  bonus_points_losing: 0,
  total_points: 20,
});
const stats = {
  avg_points_for_last_5: 32.8,
  avg_points_against_last_5: 23.8,
  avg_score_diff_last_5: 9,
  win_rate_last_5: 0.6,
  result_streak: "mixed" as const,
  games_counted: 5,
  wins: 3,
  losses: 2,
  draws: 0,
  current_streak: null,
};
const played = (home_score: number, away_score: number) => ({
  match_id: `${home_score}`,
  kickoff_at: "2026-11-01T00:00:00Z",
  home_team_name: "スコットランド",
  away_team_name: "日本",
  home_score,
  away_score,
  status: "finished",
});

const input = {
  match: {
    id: "m",
    home_team: team("スコットランド"),
    away_team: team("アルゼンチン"),
    home_score: null,
    away_score: null,
  },
  recent_form: { home: [played(67, 5), played(51, 13)], away: [] },
  h2h_last_5: [],
  match_events: [],
  competition_standings: [
    standing("フランス", 236, 128, 34),
    standing("スコットランド", 211, 157, 32),
    standing("アルゼンチン", 145, 200, 20),
  ],
  key_stats: { home: stats, away: stats, match: {} },
  score_timeline: null,
  derived_stats: null,
  team_stats: null,
  sourced_facts: [
    {
      fact: "Scotland scored seven tries in the pool match.",
      source_url: "https://example.com",
      source_domain: "example.com",
      confidence: "high",
    },
  ],
} as unknown as AssembledContentInput;

describe("findUnsupportedTeamTotals", () => {
  it("finds another team's total written as this team's", () => {
    expect(
      findUnsupportedTeamTotals(
        "スコットランドは6試合4勝、32トライ、236得点で4位。",
        input,
      ),
    ).toEqual(["236得点"]);
  });

  it("accepts another team's total when the sentence names that team", () => {
    expect(
      findUnsupportedTeamTotals(
        "スコットランドの211得点は、フランスの236得点に届かない。",
        input,
      ),
    ).toEqual([]);
  });

  it.each([
    "平均32.8得点、平均23.8失点。",
    "得失点差は+54、勝ち点20。",
    "直近2試合で計118得点。",
    "7月の対戦では7トライを許した。",
    "２１１得点を挙げた。",
    "20得点台の展開になれば、25点前後の勝負になる。",
  ])("accepts a supported or unmeasurable number: %s", (text) => {
    expect(findUnsupportedTeamTotals(text, input)).toEqual([]);
  });

  it("finds a wrong points difference", () => {
    expect(findUnsupportedTeamTotals("得失点差は91だった。", input)).toEqual([
      "得失点差は91",
    ]);
  });
});
