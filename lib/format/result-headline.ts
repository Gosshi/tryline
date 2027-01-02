import { pointsForMatchEvent } from "@/lib/format/match-event-points";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";
import { getTeamDisplayName } from "@/lib/format/team";
import { getTeamPosterName } from "@/lib/format/team-kit";

import type { MatchListItem } from "@/lib/db/queries/matches";

/** 勝ったチームの短い名前。引き分けとスコアなしは null。 */
export function getWinnerName(match: MatchListItem): string | null {
  const { awayScore, homeScore } = match;

  if (homeScore === null || awayScore === null || homeScore === awayScore) {
    return null;
  }

  const winner = homeScore > awayScore ? match.homeTeam : match.awayTeam;

  return getTeamPosterName({ ...winner, name: getTeamDisplayName(winner) });
}

export type ResultHeadlineEvent = {
  isPenaltyTry?: boolean;
  minute: number | null;
  playerName: string;
  teamId: string;
  type: string;
};

type ScoringStep = {
  lead: number;
  minute: number;
  previousLead: number;
};

const LATE_MINUTE = 70;
const COMEBACK_MARGIN = 10;
const CLOSE_MARGIN = 7;
const HAT_TRICK = 3;
const MANY_TRIES = 8;
const JAPANESE_TEXT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function formatMinute(minute: number): string {
  return minute >= 80 ? "終了間際" : `${minute}分`;
}

/** 勝ったチーム（引き分けならホーム）から見た点差の動き。記録が最終スコアと合わなければ null。 */
function buildSteps(
  match: MatchListItem,
  events: ResultHeadlineEvent[],
  side: "away" | "home",
): ScoringStep[] | null {
  const scores = { away: 0, home: 0 };
  const steps: ScoringStep[] = [];
  const ordered = events
    .filter((event) => pointsForMatchEvent(event) > 0)
    .map((event, index) => ({ event, index }))
    .sort(
      (a, b) =>
        (a.event.minute ?? Infinity) - (b.event.minute ?? Infinity) ||
        // 同じ分のトライとゴールは、トライを先に数える。
        Number(a.event.type === "conversion") -
          Number(b.event.type === "conversion") ||
        a.index - b.index,
    );

  for (const { event } of ordered) {
    const team =
      event.teamId === match.homeTeam.id
        ? "home"
        : event.teamId === match.awayTeam.id
          ? "away"
          : null;
    if (team === null || event.minute === null) return null;

    const previousLead =
      (scores.home - scores.away) * (side === "home" ? 1 : -1);
    scores[team] += pointsForMatchEvent(event);
    steps.push({
      lead: (scores.home - scores.away) * (side === "home" ? 1 : -1),
      minute: event.minute,
      previousLead,
    });
  }

  return scores.home === match.homeScore && scores.away === match.awayScore
    ? steps
    : null;
}

function getDrawHeadline(
  match: MatchListItem,
  events: ResultHeadlineEvent[],
): string {
  const steps = buildSteps(match, events, "home");
  const last = steps?.at(-1);
  if (!steps || !last) return "引き分け";

  // 追いついた側は、最後に点差を 0 にした側。
  const equalizer = last.previousLead < 0 ? match.homeTeam : match.awayTeam;
  const name = getTeamPosterName({
    ...equalizer,
    name: getTeamDisplayName(equalizer),
  });

  return `${name} ${formatMinute(last.minute)}に追いつき引き分け`;
}

function getTopTryScorer(
  events: ResultHeadlineEvent[],
  teamId: string | undefined,
): { count: number; name: string } | null {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.type !== "try" || event.isPenaltyTry || event.teamId !== teamId) {
      continue;
    }
    counts.set(event.playerName, (counts.get(event.playerName) ?? 0) + 1);
  }

  const top = [...counts].sort((a, b) => b[1] - a[1])[0];
  // 英字のままの名前は、日本語の 1 行に混ぜない。
  if (!top || top[1] < HAT_TRICK || !JAPANESE_TEXT.test(top[0])) return null;

  return { count: top[1], name: formatPlayerNameDisplay(top[0]) ?? top[0] };
}

/**
 * スコアの下に置く 1 行。点差は上のスコアで分かるので、得点の記録から
 * その試合で起きたことを書く。記録が足りなければ点差に戻す。
 * 結果が分かる文なので、スコアを隠すときは出さない。
 */
export function getResultHeadline(
  match: MatchListItem,
  events: ResultHeadlineEvent[] = [],
): string | null {
  const { awayScore, homeScore } = match;

  if (homeScore === null || awayScore === null) return null;
  if (homeScore === awayScore) return getDrawHeadline(match, events);

  const winner = getWinnerName(match);
  const side = homeScore > awayScore ? "home" : "away";
  const fallback = `${winner} ${Math.abs(homeScore - awayScore)}点差で勝利`;
  const steps = buildSteps(match, events, side);
  if (!steps || steps.length === 0) return fallback;

  const decider = steps.findLast(
    (step) => step.previousLead <= 0 && step.lead > 0,
  );
  const maxDeficit = -Math.min(0, ...steps.map((step) => step.lead));

  if (decider && decider.minute >= LATE_MINUTE) {
    const verb = decider.previousLead < 0 ? "逆転" : "勝ち越し";
    return `${winner} ${formatMinute(decider.minute)}に${verb}`;
  }
  if (maxDeficit >= COMEBACK_MARGIN) {
    return `${winner} ${maxDeficit}点差をひっくり返す`;
  }

  const winnerId = side === "home" ? match.homeTeam.id : match.awayTeam.id;
  const scorer = getTopTryScorer(events, winnerId);
  if (scorer) return `${winner} ${scorer.name}が${scorer.count}トライ`;

  const tries = events.filter(
    (event) => event.type === "try" && event.teamId === winnerId,
  ).length;
  if (tries >= MANY_TRIES) return `${winner} ${tries}トライの大勝`;
  if (tries === 0) return `${winner} トライなしで勝利`;

  const loserTries = events.filter(
    (event) => event.type === "try" && event.teamId !== winnerId,
  ).length;
  if (loserTries === 0) return `${winner} 相手をトライなしに抑える`;
  if (loserTries > tries) return `${winner} トライ数で下回るも勝利`;

  if (maxDeficit === 0) return `${winner} 一度もリードを許さず勝利`;
  if (!decider) return fallback;

  const verb = decider.previousLead < 0 ? "逆転" : "勝ち越し";
  return Math.abs(homeScore - awayScore) <= CLOSE_MARGIN
    ? `${winner} ${formatMinute(decider.minute)}の${verb}から逃げ切る`
    : `${winner} ${formatMinute(decider.minute)}の${verb}から突き放す`;
}
