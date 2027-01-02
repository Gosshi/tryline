import { mapCalendarMatch } from "@/lib/api/v1/match-view";
import {
  apiError,
  apiSuccess,
  PUBLIC_CACHE_CONTROL,
} from "@/lib/api/v1/response";
import {
  getBroadcastUrlsForMatches,
  getV1BroadcastsForMatches,
} from "@/lib/api/v1/server";
import { getCompetitionBySlug } from "@/lib/db/queries/competitions";
import { getContentStatusForMatches } from "@/lib/db/queries/match-content";
import {
  getSingleNationCompetitionIds,
  listMatchesForCompetition,
} from "@/lib/db/queries/matches";

import type {
  V1CalendarMatch,
  V1CompetitionMatchesData,
} from "@/lib/api/v1/types";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const competition = await getCompetitionBySlug(slug);

  if (!competition) {
    return apiError("competition not found", 404, PUBLIC_CACHE_CONTROL);
  }

  const matches = await listMatchesForCompetition(slug);
  const matchIds = matches.map((match) => match.id);
  const [
    contentStatuses,
    broadcastUrls,
    broadcasts,
    singleNationCompetitionIds,
  ] = await Promise.all([
    getContentStatusForMatches(matchIds),
    getBroadcastUrlsForMatches(matchIds),
    getV1BroadcastsForMatches(matchIds),
    getSingleNationCompetitionIds([competition.id]),
  ]);
  const suppressFlags = singleNationCompetitionIds.has(competition.id);
  const responseMatches: V1CalendarMatch[] = matches.map((match) => {
    const contentStatus = contentStatuses[match.id];

    return mapCalendarMatch(match, {
      broadcastUrl: broadcastUrls.get(match.id) ?? null,
      competition,
      hasBroadcasts: (broadcasts.get(match.id) ?? []).length > 0,
      hasPreview: contentStatus?.hasPreview ?? false,
      hasRecap: contentStatus?.hasRecap ?? false,
      suppressFlags,
    });
  });
  const data: V1CompetitionMatchesData = { matches: responseMatches };

  return apiSuccess(data, PUBLIC_CACHE_CONTROL);
}
