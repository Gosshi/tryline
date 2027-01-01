import { describe, expect, it } from "vitest";

import {
  getCompetitionRetirementNotice,
  isRetiredCompetitionFamily,
} from "@/lib/competitions/retired";
import { LIVE_COMPETITION_SOURCES } from "@/lib/ingestion/live-competitions";
import { WEEKLY_STANDINGS_FAMILIES } from "@/lib/ingestion/weekly-standings";

const retired = ["top-14", "premiership", "urc"];

describe("retired competition families", () => {
  it.each(retired)("retires %s with a reader-facing notice", (family) => {
    expect(isRetiredCompetitionFamily(family)).toBe(true);
    expect(getCompetitionRetirementNotice(family)).toMatch(/終了しました/);
  });

  it.each([
    "league-one",
    "six-nations",
    "super-rugby-pacific",
    null,
    undefined,
    "",
  ])("keeps %s active", (family) => {
    expect(isRetiredCompetitionFamily(family)).toBe(false);
    expect(getCompetitionRetirementNotice(family)).toBeNull();
  });

  it("stops live and standings ingestion only for retired competitions", () => {
    const liveFamilies = LIVE_COMPETITION_SOURCES.map(({ family }) => family);
    for (const family of retired) {
      expect(liveFamilies).not.toContain(family);
      expect(WEEKLY_STANDINGS_FAMILIES).not.toContain(family);
    }
    for (const family of ["league-one", "six-nations"]) {
      expect(liveFamilies).toContain(family);
      expect(WEEKLY_STANDINGS_FAMILIES).toContain(family);
    }
  });
});
