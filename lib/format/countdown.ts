const DAY_MS = 24 * 60 * 60 * 1_000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1_000;

/** 日本時間の日付どうしの差。当日なら 0。 */
export function getDaysUntilKickoff(
  kickoffAt: string,
  now = new Date(),
): number {
  const day = (date: Date) =>
    Math.floor((date.getTime() + JST_OFFSET_MS) / DAY_MS);

  return day(new Date(kickoffAt)) - day(now);
}

export function getNextMatchCountdownLabel(
  kickoffAt: string,
  now = new Date(),
): string {
  const days = getDaysUntilKickoff(kickoffAt, now);

  if (days <= 0) return "次の試合は今日";
  if (days === 1) return "次の試合は明日";

  return `次の試合まであと${days}日`;
}
