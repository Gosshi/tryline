function getFormatterParts(
  kickoffAtUtc: string,
  options: {
    locale: string;
    timeZone: string;
  },
) {
  const formatter = new Intl.DateTimeFormat(options.locale, {
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "2-digit",
    timeZone: options.timeZone,
    timeZoneName: "short",
    weekday: "short",
    year: "numeric",
  });

  const parts = formatter.formatToParts(new Date(kickoffAtUtc));

  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function formatFromParts(parts: Record<string, string>) {
  return `${parts.year}-${parts.month}-${parts.day} (${parts.weekday}) ${parts.hour}:${parts.minute} ${parts.timeZoneName}`;
}

export function formatKickoffJst(
  kickoffAtUtc: string,
  kickoffTimeTbd = false,
): string {
  if (kickoffTimeTbd) return `${formatKickoffJstDate(kickoffAtUtc)} 時刻未定`;

  return formatFromParts(
    getFormatterParts(kickoffAtUtc, {
      locale: "ja-JP",
      timeZone: "Asia/Tokyo",
    }),
  );
}

export function formatKickoffJstDate(kickoffAtUtc: string): string {
  const parts = getFormatterParts(kickoffAtUtc, {
    locale: "ja-JP",
    timeZone: "Asia/Tokyo",
  });

  return `${parts.year}-${parts.month}-${parts.day} (${parts.weekday})`;
}

export function formatKickoffJstTime(
  kickoffAtUtc: string,
  kickoffTimeTbd = false,
): string {
  if (kickoffTimeTbd) return "時刻未定";
  const parts = getFormatterParts(kickoffAtUtc, {
    locale: "ja-JP",
    timeZone: "Asia/Tokyo",
  });

  return `${parts.hour}:${parts.minute} JST`;
}

export function formatKickoffJstCompact(
  kickoffAtUtc: string,
  kickoffTimeTbd = false,
): string {
  const parts = getFormatterParts(kickoffAtUtc, {
    locale: "ja-JP",
    timeZone: "Asia/Tokyo",
  });

  return `${Number(parts.month)}/${Number(parts.day)} (${parts.weekday}) ${kickoffTimeTbd ? "時刻未定" : `${parts.hour}:${parts.minute} JST`}`;
}

export function formatKickoffLocal(
  kickoffAtUtc: string,
  ianaTimezone = "Europe/London",
  kickoffTimeTbd = false,
): string {
  if (kickoffTimeTbd) return "時刻未定";
  return formatFromParts(
    getFormatterParts(kickoffAtUtc, {
      locale: "en-GB",
      timeZone: ianaTimezone,
    }),
  );
}

/** 画像や大きな図に載せる短い表記。例: 「2月6日(土)」と「05:10」 */
export function formatKickoffPoster(
  kickoffAtUtc: string,
  language: "en" | "ja" = "ja",
): { date: string; time: string } {
  const parts = getFormatterParts(kickoffAtUtc, {
    locale: language === "ja" ? "ja-JP" : "en-GB",
    timeZone: "Asia/Tokyo",
  });

  return {
    date:
      language === "ja"
        ? `${Number(parts.month)}月${Number(parts.day)}日(${parts.weekday})`
        : new Intl.DateTimeFormat("en-GB", {
            day: "numeric",
            month: "short",
            timeZone: "Asia/Tokyo",
            weekday: "short",
          })
            .format(new Date(kickoffAtUtc))
            .replace(",", ""),
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** 日本時間の日付で数えた残り日数。 */
export function getCountdownLabel(kickoffAt: string, now: number): string {
  const day = (value: number) =>
    Math.floor((value + 9 * 3_600_000) / 86_400_000);
  const days = day(Date.parse(kickoffAt)) - day(now);

  return days <= 0 ? "今日" : days === 1 ? "明日" : `あと${days}日`;
}

/** 日本時間の月日だけを短く書く。例: 12/26 */
export function formatShortJstDate(kickoffAt: string): string {
  return formatKickoffJstDate(kickoffAt)
    .slice(5, 10)
    .split("-")
    .map(Number)
    .join("/");
}
