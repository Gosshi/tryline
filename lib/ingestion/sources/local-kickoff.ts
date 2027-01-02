import { parse } from "date-fns";

export function localKickoffToUtc(
  dateText: string,
  timeText: string,
  timeZone: string,
): string {
  const date = parse(dateText, "d MMMM yyyy", new Date());
  const [hours, minutes] = timeText.split(":").map(Number);

  if (
    Number.isNaN(date.getTime()) ||
    hours === undefined ||
    minutes === undefined ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error(
      `Unable to parse local kickoff: ${dateText} ${timeText}`,
    );
  }

  const wallTimestamp = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
  );
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  });
  let utcTimestamp = wallTimestamp;

  // Re-evaluate at the UTC candidate: its offset can differ from the initial
  // wall-clock-as-UTC probe on the day daylight saving changes.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const offsetText =
      formatter
        .formatToParts(new Date(utcTimestamp))
        .find((part) => part.type === "timeZoneName")?.value ?? "";
    const offset = offsetText.match(/^GMT([+-])(\d{2}):(\d{2})$/);

    if (!offset) {
      throw new Error(
        `Unable to resolve kickoff timezone offset: ${timeZone} ${offsetText}`,
      );
    }

    const offsetMinutes =
      (Number(offset[2]) * 60 + Number(offset[3])) *
      (offset[1] === "+" ? 1 : -1);
    const nextTimestamp = wallTimestamp - offsetMinutes * 60 * 1000;

    if (nextTimestamp === utcTimestamp) {
      return new Date(utcTimestamp).toISOString();
    }

    utcTimestamp = nextTimestamp;
  }

  throw new Error(
    `Unable to resolve local kickoff: ${dateText} ${timeText} ${timeZone}`,
  );
}
