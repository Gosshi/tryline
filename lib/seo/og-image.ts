import type { MatchStatus } from "@/lib/format/status";

type MatchOgImageParams = {
  awayScore: number | null;
  homeScore: number | null;
  id: string;
  kickoffAt: string;
  kickoffTimeTbd: boolean;
  status: MatchStatus;
};

/** 状態・点数・日時が変わると URL も変わり、SNS に古い画像が残らない。 */
export function createMatchOgImage(
  match: MatchOgImageParams,
  language: "en" | "ja" = "ja",
) {
  const version = [
    match.status,
    match.homeScore ?? "x",
    match.awayScore ?? "x",
    match.kickoffTimeTbd ? "tbd" : Date.parse(match.kickoffAt) / 60_000,
  ].join("-");

  return {
    height: 630,
    url: `/api/og/match/${match.id}?v=${version}${language === "en" ? "&lang=en" : ""}`,
    width: 1200,
  };
}

type CompetitionOgImageParams = {
  accentColor: string;
  familyName: string;
  season?: string;
};

export function createCompetitionOgImage(params: CompetitionOgImageParams) {
  const searchParams = new URLSearchParams({
    type: "competition",
    family_name: params.familyName,
    accent: params.accentColor,
  });

  if (params.season) {
    searchParams.set("season", params.season);
  }

  return {
    height: 630,
    url: `/api/og?${searchParams.toString()}`,
    width: 1200,
  };
}

type CalendarOgImageParams = {
  competitionCount: number;
  focusAway?: string;
  focusCompetition?: string;
  focusHome?: string;
  focusKickoffAt?: string;
  focusKickoffTimeTbd?: boolean;
  matchCount: number;
  weekLabel: string;
};

export function createCalendarOgImage(params: CalendarOgImageParams) {
  const searchParams = new URLSearchParams({
    type: "calendar",
    week_label: params.weekLabel,
    match_count: String(params.matchCount),
    competition_count: String(params.competitionCount),
  });

  if (params.focusHome && params.focusAway) {
    searchParams.set("focus_home", params.focusHome);
    searchParams.set("focus_away", params.focusAway);

    if (params.focusCompetition) {
      searchParams.set("focus_competition", params.focusCompetition);
    }

    if (params.focusKickoffAt) {
      searchParams.set("focus_kickoff", params.focusKickoffAt);
      if (params.focusKickoffTimeTbd)
        searchParams.set("focus_kickoff_tbd", "true");
    }
  }

  return {
    height: 630,
    url: `/api/og?${searchParams.toString()}`,
    width: 1200,
  };
}

type RoundScoreboardOgImageParams = {
  competitionId: string;
  competitionLabel?: string;
  round: number;
};

export function createRoundScoreboardOgImage(
  params: RoundScoreboardOgImageParams,
) {
  const searchParams = new URLSearchParams({
    type: "round-scoreboard",
    competition_id: params.competitionId,
    round: String(params.round),
  });

  if (params.competitionLabel) {
    searchParams.set("competition", params.competitionLabel);
  }

  return {
    height: 630,
    url: `/api/og?${searchParams.toString()}`,
    width: 1200,
  };
}
