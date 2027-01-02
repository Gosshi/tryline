import { Fragment } from "react";

type MatchContentTrustStripProps = {
  eventIntegrity?: "mismatch" | "unavailable" | "verified";
  hasConfirmedLineups: boolean;
  sourcedFactSources: Array<{
    domain: string;
    sourceUrl: string | null;
  }>;
};

export function MatchContentTrustStrip({
  eventIntegrity,
  hasConfirmedLineups,
  sourcedFactSources,
}: MatchContentTrustStripProps) {
  const sourcesByDomain = new Map<
    string,
    { domain: string; sourceUrl: string | null }
  >();

  for (const source of sourcedFactSources) {
    const existing = sourcesByDomain.get(source.domain);

    if (!existing || (!existing.sourceUrl && source.sourceUrl)) {
      sourcesByDomain.set(source.domain, source);
    }
  }

  const sources = [...sourcesByDomain.values()];

  if (
    eventIntegrity !== "mismatch" &&
    !hasConfirmedLineups &&
    sources.length === 0
  ) {
    return null;
  }

  return (
    <div className="mt-1 max-w-[42em] space-y-1 text-[13px] leading-relaxed text-[var(--color-ink-muted)]">
      {eventIntegrity === "mismatch" && (
        <p>
          この記事の得点経過は現在の記録と一致していません。確認のうえ更新します。
        </p>
      )}
      {hasConfirmedLineups && <p>ラインアップ確認済み</p>}
      {sources.length > 0 && (
        <p>
          出典:{" "}
          {sources.map((source, index) => (
            <Fragment key={source.domain}>
              {index > 0 && "、"}
              {source.sourceUrl ? (
                <a
                  className="underline underline-offset-4 hover:text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  href={source.sourceUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {source.domain}
                </a>
              ) : (
                source.domain
              )}
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}
