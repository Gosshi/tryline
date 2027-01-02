import Link from "next/link";

import {
  getPositionGroup,
  POSITION_GROUP_LABEL,
} from "@/lib/utils/rugby-positions";

import type { TeamPlayerItem } from "@/lib/db/queries/players";
import type { PositionGroup } from "@/lib/utils/rugby-positions";

const GROUP_ORDER: PositionGroup[] = ["fw", "bk", "unknown"];
const VISIBLE_PLAYERS = 8;

function PlayerList({ players }: { players: TeamPlayerItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
      {players.map((player) => (
        <li className="min-w-0" key={player.slug}>
          <Link
            className="block h-full min-h-11 break-words border-b border-[var(--color-rule)] py-2.5 text-sm transition-colors hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            href={`/players/${player.slug}`}
          >
            <span className="block">{player.name}</span>
            {player.position && (
              <span className="block text-xs text-[var(--color-ink-muted)]">
                {player.position}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function TeamPlayersSection({ players }: { players: TeamPlayerItem[] }) {
  if (players.length === 0) {
    return (
      <p className="text-sm text-[var(--color-ink-muted)]">
        選手データがありません
      </p>
    );
  }

  const groups = GROUP_ORDER.map((group) => ({
    group,
    players: players.filter(
      (player) => getPositionGroup(player.position) === group,
    ),
  })).filter((entry) => entry.players.length > 0);

  return (
    <div className="space-y-5">
      {groups.map(({ group, players: groupPlayers }) => {
        const hidden = groupPlayers.slice(VISIBLE_PLAYERS);

        return (
          <div key={group}>
            {groups.length > 1 && (
              <h3 className="text-sm font-bold">
                {POSITION_GROUP_LABEL[group]}
              </h3>
            )}
            <PlayerList players={groupPlayers.slice(0, VISIBLE_PLAYERS)} />
            {hidden.length > 0 && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center py-3 text-sm font-bold text-[var(--color-accent)]">
                  残り {hidden.length} 人を表示
                </summary>
                <PlayerList players={hidden} />
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}
