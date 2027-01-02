import Link from "next/link";

type SeasonSwitcherProps = {
  seasons: { season: string }[];
  currentSeason: string;
  competition: string;
};

/** ほかのシーズンへのリンクをたたんで置く。リンクは開く前から HTML にある。 */
export function SeasonSwitcher({
  seasons,
  currentSeason,
  competition,
}: SeasonSwitcherProps) {
  if (seasons.length <= 1) {
    return null;
  }

  return (
    <nav aria-label="シーズン選択">
      <details className="group relative">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-[var(--color-ink)] px-4 text-sm font-bold marker:content-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] [&::-webkit-details-marker]:hidden">
          <span aria-current="page">{currentSeason}</span>
          シーズン
          <span
            aria-hidden
            className="text-xs transition-transform group-open:rotate-180"
          >
            ▼
          </span>
        </summary>
        <ul className="absolute left-0 top-full z-20 mt-1 max-h-72 min-w-40 overflow-y-auto border border-[var(--color-ink)] bg-card">
          {seasons
            .filter(({ season }) => season !== currentSeason)
            .map(({ season }) => (
              <li
                className="border-b border-[var(--color-rule)] last:border-b-0"
                key={season}
              >
                <Link
                  className="flex min-h-11 items-center px-4 text-sm font-bold transition-colors hover:bg-[#f3ecdc] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
                  href={`/c/${competition}/${season}`}
                >
                  {season}
                </Link>
              </li>
            ))}
        </ul>
      </details>
    </nav>
  );
}
