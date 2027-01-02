import { SpoilerScore } from "@/components/spoiler-score";
import { formatPlayerNameDisplay } from "@/lib/format/player-name-display";

import type { TeamStatsData } from "@/lib/db/queries/team-stats";

const LOSS_COLOR = "#686b72";

function Average({
  color,
  label,
  largest,
  value,
}: {
  color: string;
  label: string;
  largest: number;
  value: number;
}) {
  return (
    <div className="grid grid-cols-[72px_1fr] items-center gap-3 text-sm font-bold">
      <dt>{label}</dt>
      <dd className="flex items-center gap-2">
        <span
          aria-hidden
          className="h-5"
          style={{
            background: color,
            width: `${(value / Math.max(largest, 1)) * 72}%`,
          }}
        />
        <span className="font-number text-[22px] leading-none">
          {value.toFixed(1)}
        </span>
      </dd>
    </div>
  );
}

/** 勝敗・得失点・得点の多い選手を、チームの色の棒で比べる。 */
export function TeamNumbers({
  color,
  stats: { record, scoring, topScorers },
}: {
  color: string;
  stats: TeamStatsData;
}) {
  const results = [
    { color, count: record.wins, label: "勝" },
    { color: "#956137", count: record.draws, label: "分" },
    { color: LOSS_COLOR, count: record.losses, label: "敗" },
  ].filter(({ count }) => count > 0);
  const averageFor = record.pointsFor / Math.max(record.matchCount, 1);
  const averageAgainst = record.pointsAgainst / Math.max(record.matchCount, 1);
  const mostPoints = Math.max(1, ...topScorers.map(({ points }) => points));

  return (
    <div className="grid gap-x-12 gap-y-6 sm:grid-cols-2">
      {record.matchCount > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold">
            直近 {record.matchCount} 試合
          </h3>
          <div className="tl-h2h-guarded mb-4">
            <SpoilerScore className="min-h-11" location="team_page">
              <span className="flex h-[34px] text-sm font-bold text-white">
                {results.map((result) => (
                  <span
                    className="flex min-w-max items-center px-2.5 last:justify-end"
                    key={result.label}
                    style={{
                      background: result.color,
                      flex: `${result.count} 1 0`,
                    }}
                  >
                    {result.count}
                    {result.label}
                  </span>
                ))}
              </span>
            </SpoilerScore>
          </div>
          <dl className="space-y-1.5">
            <Average
              color={color}
              label="平均得点"
              largest={Math.max(averageFor, averageAgainst)}
              value={averageFor}
            />
            <Average
              color={LOSS_COLOR}
              label="平均失点"
              largest={Math.max(averageFor, averageAgainst)}
              value={averageAgainst}
            />
          </dl>
          {scoring.matchCount > 0 && (
            <p className="mt-3 text-xs leading-5 text-[var(--color-ink-muted)]">
              1試合平均でトライ {scoring.triesPerMatch.toFixed(1)}、PG{" "}
              {scoring.penaltyGoalsPerMatch.toFixed(1)}
              （得点の記録がある {scoring.matchCount} 試合）
            </p>
          )}
        </div>
      )}
      {topScorers.length > 0 && (
        <div>
          <h3 className="text-sm font-bold">得点の多い選手</h3>
          <ol>
            {topScorers.map((scorer) => (
              <li
                className="grid grid-cols-2 items-center gap-2.5 border-b border-[var(--color-rule)] py-2 text-sm leading-snug"
                key={scorer.playerName}
              >
                <span>
                  <span className="block font-bold">
                    {formatPlayerNameDisplay(scorer.playerName)}
                  </span>
                  <span className="text-xs text-[var(--color-ink-muted)]">
                    {[
                      { count: scorer.tries, label: "トライ" },
                      { count: scorer.conversions, label: "コンバージョン" },
                      { count: scorer.penalties, label: "PG/DG" },
                    ]
                      .filter(({ count }) => count > 0)
                      .map(({ count, label }) => `${label} ${count}`)
                      .join("・")}
                  </span>
                </span>
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    aria-hidden
                    className="h-4"
                    style={{
                      background: color,
                      width: `${(scorer.points / mostPoints) * 58}%`,
                    }}
                  />
                  <span>
                    <span className="font-number text-xl font-bold leading-none">
                      {scorer.points}
                    </span>{" "}
                    点
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
