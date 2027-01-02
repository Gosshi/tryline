import { getCompetitionDisplayName } from "@/lib/format/competition";
import { getResultHeadline } from "@/lib/format/result-headline";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamColorOrNull, getTeamFlagSvg } from "@/lib/format/team-identity";
import {
  getTeamBadgeText,
  getTeamKitOrNull,
  getTeamPosterName,
  resolveMatchKits,
} from "@/lib/format/team-kit";
import { formatVenueJa } from "@/lib/format/venue-ja";

import type {
  V1CalendarMatch,
  V1NextReadMatch,
  V1TeamKit,
  V1TeamSummary,
} from "@/lib/api/v1/types";
import type { MatchListItem } from "@/lib/db/queries/matches";
import type { ResultHeadlineEvent } from "@/lib/format/result-headline";
import type { ResolvedTeamKit } from "@/lib/format/team-kit";

function mapKit(kit: ResolvedTeamKit): V1TeamKit {
  return {
    accent: kit.accent,
    ball_stroke: kit.ballStroke,
    ball_text_color: kit.ballTextColor,
    ground: kit.ground,
    line_color: kit.lineColor,
    name_color: kit.nameColor,
  };
}

// クラブにも国の flagCode が入っているので、国旗の絵があるかどうかで代表チームを見分ける。
/** アプリは図の幅が狭いので、クラブは Web より短い長さから呼び名（栃木H など）にする。 */
function posterName(team: MatchListItem["homeTeam"]): string {
  const name = getTeamDisplayName(team);
  const label = getTeamFlagSvg(team.slug)
    ? null
    : getTeamKitOrNull(team.slug)?.label;

  return label && [...name].length > 7
    ? label
    : getTeamPosterName({ ...team, name });
}

function mapTeam(
  team: MatchListItem["homeTeam"],
  score: number | null,
  kit: ResolvedTeamKit,
  suppressFlags: boolean,
): V1TeamSummary {
  return {
    badge_text: getTeamBadgeText(team.slug, team.shortCode),
    color: getTeamColorOrNull(team.slug),
    flag_code: suppressFlags ? null : (team.flagCode ?? null),
    id: team.id ?? null,
    kit: mapKit(kit),
    name: team.name,
    poster_name: posterName(team),
    score,
    short_code: team.shortCode,
    slug: team.slug,
  };
}

/** 両チームの色は対戦相手に合わせて決めるので、必ず 1 試合分をまとめて作る。 */
export function mapTeams(
  match: Pick<
    MatchListItem,
    "awayScore" | "awayTeam" | "homeScore" | "homeTeam"
  >,
  suppressFlags: boolean,
): { away_team: V1TeamSummary; home_team: V1TeamSummary } {
  const kits = resolveMatchKits(match.homeTeam.slug, match.awayTeam.slug);

  return {
    away_team: mapTeam(
      match.awayTeam,
      match.awayScore,
      kits.away,
      suppressFlags,
    ),
    home_team: mapTeam(
      match.homeTeam,
      match.homeScore,
      kits.home,
      suppressFlags,
    ),
  };
}

export function mapPlace(
  match: Pick<MatchListItem, "round" | "roundName" | "venue">,
) {
  return {
    round: match.round,
    round_name: match.roundName,
    venue_ja: formatVenueJa(match.venue) || null,
  };
}

/** 結果の 1 行。終わっていない試合では null。 */
export function mapResultHeadline(
  match: MatchListItem,
  events: ResultHeadlineEvent[] = [],
): string | null {
  return match.status === "finished" ? getResultHeadline(match, events) : null;
}

type Competition = Parameters<typeof getCompetitionDisplayName>[0] & {
  season: string;
  slug: string;
};

export function mapCalendarMatch(
  match: MatchListItem,
  {
    broadcastUrl,
    competition,
    hasBroadcasts,
    hasPreview,
    hasRecap,
    resultHeadline = null,
    suppressFlags,
  }: {
    broadcastUrl: string | null;
    competition: Competition;
    hasBroadcasts: boolean;
    hasPreview: boolean;
    hasRecap: boolean;
    resultHeadline?: string | null;
    suppressFlags: boolean;
  },
): V1CalendarMatch {
  return {
    ...mapTeams(match, suppressFlags),
    ...mapPlace(match),
    broadcast_jp_url: broadcastUrl,
    competition: {
      name: getCompetitionDisplayName(competition),
      season: competition.season,
      slug: competition.slug,
    },
    has_broadcasts: hasBroadcasts,
    has_preview: hasPreview,
    has_recap: hasRecap,
    id: match.id,
    kickoff_time_tbd: match.kickoffTimeTbd ?? false,
    kickoff_utc: match.kickoffAt,
    result_headline: resultHeadline,
    status: match.status,
  };
}

export function mapNextReadMatch(
  match: MatchListItem,
  {
    competition,
    hasRecap,
    suppressFlags,
  }: {
    competition: Parameters<typeof getCompetitionDisplayName>[0];
    hasRecap: boolean;
    suppressFlags: boolean;
  },
): V1NextReadMatch {
  return {
    ...mapTeams(match, suppressFlags),
    ...mapPlace(match),
    competition_name: getCompetitionDisplayName(competition),
    has_recap: hasRecap,
    id: match.id,
    kickoff_time_tbd: match.kickoffTimeTbd ?? false,
    kickoff_utc: match.kickoffAt,
  };
}
