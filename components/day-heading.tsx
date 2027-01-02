import { formatKickoffJstDate } from "@/lib/format/kickoff";

/** 日ごとの見出し。例: 12/26 (土)　2試合 */
export function DayHeading({
  as: Heading = "h3",
  count,
  kickoffAt,
}: {
  as?: "h2" | "h3";
  count: number;
  kickoffAt: string;
}) {
  const [date, weekday] = formatKickoffJstDate(kickoffAt).split(" ");
  const [, month, day] = date!.split("-").map(Number);

  return (
    <Heading className="flex items-baseline gap-2 border-t border-[var(--color-ink)] pb-1.5 pt-2 font-body text-base font-bold">
      <span>
        <span className="font-number text-[28px] leading-none">
          {month}/{day}
        </span>
        {weekday}
      </span>
      <span className="ml-auto text-[13px] text-[var(--color-ink-muted)]">
        {count}試合
      </span>
    </Heading>
  );
}
