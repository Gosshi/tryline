/** 節の帯の 1 マス。シーズンページはボタン、節のページはリンクで使う。 */
export const ROUND_STRIP_CLASS =
  "-mx-4 flex overflow-x-auto border-y border-[var(--color-ink)] bg-card [scrollbar-width:none] sm:mx-0 [&::-webkit-scrollbar]:hidden";

export function getRoundCellClass(isSelected: boolean, isDone: boolean): string {
  return `min-h-[62px] min-w-14 flex-1 shrink-0 border-r border-[var(--color-rule)] px-2 py-2 text-center leading-tight transition-colors last:border-r-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ink)] ${
    isSelected
      ? "bg-[var(--color-accent)] text-white"
      : `hover:bg-[#f3ecdc] ${isDone ? "bg-[#e9e3d6]" : ""}`
  }`;
}

export function RoundCellLabel({
  date,
  isSelected,
  label,
}: {
  date: string | null;
  isSelected: boolean;
  label: string;
}) {
  const number = /^第(\d+)節$/.exec(label)?.[1];

  return (
    <>
      <span
        className={`block whitespace-nowrap font-bold ${number ? "font-number text-[22px]" : "py-1 text-sm"}`}
      >
        {number ?? label}
      </span>
      <span
        className={`block text-xs ${isSelected ? "" : "text-[var(--color-ink-muted)]"}`}
      >
        {date}
      </span>
    </>
  );
}

/** 選んだマスが帯の中央に来るように、帯だけを横に送る。 */
export function centerRoundCell(
  strip: HTMLElement | null,
  cell: HTMLElement | null | undefined,
) {
  if (strip && cell) {
    strip.scrollLeft =
      cell.offsetLeft -
      strip.offsetLeft -
      (strip.clientWidth - cell.offsetWidth) / 2;
  }
}
