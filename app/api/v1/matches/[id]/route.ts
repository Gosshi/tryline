import {
  mapNextReadMatch,
  mapPlace,
  mapResultHeadline,
  mapTeams,
} from "@/lib/api/v1/match-view";
import {
  apiError,
  apiSuccess,
  PUBLIC_CACHE_CONTROL,
} from "@/lib/api/v1/response";
import {
  getBroadcastUrlsForMatches,
  getV1BroadcastsForMatches,
} from "@/lib/api/v1/server";
import { buildNewsItems } from "@/lib/api/v1/stories";
import { publishesMatchArticles } from "@/lib/competitions/article-policy";
import { getMatchEventsForMatch } from "@/lib/db/queries/match-events";
import { getMatchLineupsForMatch } from "@/lib/db/queries/match-lineups";
import {
  getMatchById,
  getNextMatchesForTeams,
  getRelatedPublishedRecapsForMatch,
  getSingleNationCompetitionIds,
} from "@/lib/db/queries/matches";
import { getStorySourcedFactsForMatches } from "@/lib/db/queries/sourced-facts";
import { getCompetitionDisplayName } from "@/lib/format/competition";
import { deriveMatchEventHighlights } from "@/lib/format/match-key-moment";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";
import { buildScoreFacts } from "@/lib/format/score-facts";
import {
  buildScoringFigure,
  type ScoringFigureSide,
} from "@/lib/format/scoring-figure";
import { isUuid } from "@/lib/ids";
import {
  computeEventPointTotals,
  eventTotalsMatchFinalScore,
} from "@/lib/ingestion/event-integrity";

import type {
  V1MatchDetailData,
  V1ScoringFigureSide,
} from "@/lib/api/v1/types";

function mapFigureSide(side: ScoringFigureSide): V1ScoringFigureSide {
  return {
    kicks: side.kicks,
    tries: side.tries.map((attempt) => ({
      converted: attempt.converted,
      is_penalty_try: attempt.isPenaltyTry,
      minute: attempt.minute,
    })),
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) {
    return apiError("match not found", 404, PUBLIC_CACHE_CONTROL);
  }

  const match = await getMatchById(id);

  if (!match) {
    return apiError("match not found", 404, PUBLIC_CACHE_CONTROL);
  }

  const [
    events,
    lineups,
    broadcastUrls,
    broadcasts,
    relatedRecaps,
    nextTeamMatches,
    sourcedFacts,
  ] = await Promise.all([
    getMatchEventsForMatch(id),
    getMatchLineupsForMatch(id),
    getBroadcastUrlsForMatches([id]),
    getV1BroadcastsForMatches([id]),
    getRelatedPublishedRecapsForMatch({
      competitionSlug: match.competition.slug,
      excludeMatchId: id,
      round: match.round,
    }),
    getNextMatchesForTeams({
      afterIso: match.kickoffAt,
      excludeMatchId: id,
      teamIds: [match.homeTeamId, match.awayTeamId],
    }),
    getStorySourcedFactsForMatches([id]),
  ]);
  const relatedRecapMatches = relatedRecaps.filter(
    (relatedMatch) => relatedMatch.id !== id,
  );
  const relatedRecapIds = new Set(
    relatedRecapMatches.map((relatedMatch) => relatedMatch.id),
  );
  const nextTeamMatchIds = new Set<string>();
  const uniqueNextTeamMatches = nextTeamMatches
    .map((entry) => entry.match)
    .filter((nextMatch) => {
      if (
        nextMatch.id === id ||
        relatedRecapIds.has(nextMatch.id) ||
        nextTeamMatchIds.has(nextMatch.id)
      ) {
        return false;
      }

      nextTeamMatchIds.add(nextMatch.id);

      return true;
    });
  const competitionIds = [
    match.competition.id,
    ...relatedRecapMatches.map((relatedMatch) => relatedMatch.competition.id),
    ...uniqueNextTeamMatches.map((nextMatch) => nextMatch.competition.id),
  ].filter(
    (competitionId): competitionId is string => competitionId !== undefined,
  );
  const singleNationCompetitionIds =
    await getSingleNationCompetitionIds(competitionIds);
  const isSingleNation = (competitionId: string | undefined) =>
    competitionId !== undefined &&
    singleNationCompetitionIds.has(competitionId);
  const teams = mapTeams(match, isSingleNation(match.competition.id));
  const eventIntegrity =
    match.status !== "finished" ||
    match.homeScore === null ||
    match.awayScore === null ||
    events.length === 0
      ? "unavailable"
      : events.some(
            (event) =>
              event.teamId !== match.homeTeamId &&
              event.teamId !== match.awayTeamId,
          )
        ? "mismatch"
        : eventTotalsMatchFinalScore(
              computeEventPointTotals(events, {
                away: { id: match.awayTeamId, name: match.awayTeam.name },
                home: { id: match.homeTeamId, name: match.homeTeam.name },
              }),
              {
                away_score: match.awayScore,
                home_score: match.homeScore,
              },
            )
          ? "verified"
          : "mismatch";
  const figure = buildScoringFigure({
    awayScore: match.awayScore,
    awayTeamId: match.awayTeamId,
    events: [...events],
    homeScore: match.homeScore,
    homeTeamId: match.homeTeamId,
    status: match.status,
  });
  const scoreFacts =
    eventIntegrity === "verified"
      ? buildScoreFacts(
          deriveMatchEventHighlights({
            events: events.map((event) => ({
              ...event,
              playerName:
                formatPlayerNameDisplay(event.playerName) ?? event.playerName,
            })),
            finalAwayScore: match.awayScore ?? 0,
            finalHomeScore: match.homeScore ?? 0,
            homeTeamId: match.homeTeamId,
          }),
        ).map(({ text, value }) => ({ text, value }))
      : [];
  const data: V1MatchDetailData = {
    match: {
      ...mapPlace(match),
      away_team: {
        ...teams.away_team,
        english_name: match.awayTeam.englishName,
        id: match.awayTeamId,
      },
      broadcast_jp_url: broadcastUrls.get(id) ?? null,
      broadcasts: broadcasts.get(id) ?? [],
      competition: {
        family: match.competition.family,
        name: getCompetitionDisplayName(match.competition),
        season: match.competition.season,
        slug: match.competition.slug,
      },
      event_integrity: eventIntegrity,
      events: (eventIntegrity === "mismatch" ? [] : events).map((event) => ({
        id: event.id,
        is_penalty_try: event.isPenaltyTry,
        minute: event.minute,
        player_name: event.playerName,
        points: event.points,
        team_id: event.teamId,
        type: event.type,
      })),
      home_team: {
        ...teams.home_team,
        english_name: match.homeTeam.englishName,
        id: match.homeTeamId,
      },
      id: match.id,
      kickoff_utc: match.kickoffAt,
      kickoff_time_tbd: match.kickoffTimeTbd ?? false,
      lineups: lineups.map((player) => ({
        is_starter: player.isStarter,
        jersey_number: player.jerseyNumber,
        player_name: player.playerName,
        player_slug: player.playerSlug,
        position: player.position,
        team_id: player.teamId,
      })),
      next_team_matches: uniqueNextTeamMatches.map((nextMatch) =>
        mapNextReadMatch(nextMatch, {
          competition: nextMatch.competition,
          hasRecap: false,
          suppressFlags: isSingleNation(nextMatch.competition.id),
        }),
      ),
      pool_name: match.poolName,
      publishes_articles: publishesMatchArticles(match.competition.family),
      related_news: [
        ...buildNewsItems(match, sourcedFacts, "pre"),
        ...buildNewsItems(match, sourcedFacts, "post"),
      ],
      related_recaps: relatedRecapMatches.map((relatedMatch) =>
        mapNextReadMatch(relatedMatch, {
          competition: relatedMatch.competition,
          hasRecap: true,
          suppressFlags: isSingleNation(relatedMatch.competition.id),
        }),
      ),
      result_headline: mapResultHeadline(match, events),
      score_facts: scoreFacts,
      scoring_figure: figure && {
        away: mapFigureSide(figure.away),
        home: mapFigureSide(figure.home),
      },
      status: match.status,
      venue: match.venue,
    },
  };

  return apiSuccess(data, PUBLIC_CACHE_CONTROL);
}
