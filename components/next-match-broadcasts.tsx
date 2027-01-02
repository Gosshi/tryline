import {
  formatBroadcastVerifiedDate,
  getBroadcastKindLabel,
} from "@/lib/format/broadcast";

import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";

const FOCUS_CLASS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

export function NextMatchBroadcasts({
  broadcasts,
  title,
}: {
  broadcasts: MatchBroadcast[];
  title: string;
}) {
  if (broadcasts.length === 0) return null;
  const verifiedDate = formatBroadcastVerifiedDate(broadcasts);

  return (
    <section
      aria-label={title}
      className="mt-3 border border-[var(--color-rule)] bg-card px-4 py-3 text-sm"
    >
      <p className="font-bold">
        {title}
        {verifiedDate && (
          <span className="ml-3 text-xs font-normal text-[var(--color-ink-muted)]">
            確認日: {verifiedDate}
          </span>
        )}
      </p>
      <ul aria-label="放送・配信" className="flex flex-wrap gap-x-5">
        {broadcasts.map((broadcast) => (
          <li
            className="flex items-center gap-2"
            key={`${broadcast.kind}:${broadcast.serviceName}`}
          >
            <span className="text-xs text-[var(--color-ink-muted)]">
              {getBroadcastKindLabel(broadcast.kind)}
            </span>
            {broadcast.url ? (
              <a
                className={`inline-flex min-h-11 items-center gap-1 font-bold text-[var(--color-accent)] hover:underline ${FOCUS_CLASS}`}
                href={broadcast.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {broadcast.serviceName} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center font-bold">
                {broadcast.serviceName}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
