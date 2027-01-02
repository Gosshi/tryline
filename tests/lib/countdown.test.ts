import { expect, it } from "vitest";

import {
  getDaysUntilKickoff,
  getNextMatchCountdownLabel,
} from "@/lib/format/countdown";

it.each([
  ["2026-07-17T14:59:00.000Z", 0, "次の試合は今日"],
  ["2026-07-17T15:30:00.000Z", 1, "次の試合は明日"],
  ["2026-07-20T10:30:00.000Z", 3, "次の試合まであと3日"],
])("counts Japanese calendar days to %s", (kickoffAt, days, label) => {
  const now = new Date("2026-07-17T14:30:00.000Z");
  expect(getDaysUntilKickoff(kickoffAt, now)).toBe(days);
  expect(getNextMatchCountdownLabel(kickoffAt, now)).toBe(label);
});
