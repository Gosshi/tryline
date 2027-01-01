import { isRetiredCompetitionFamily } from "@/lib/competitions/retired";

/** Active competitions that show fixtures and results without match articles. */
const SCHEDULE_ONLY_COMPETITION_FAMILIES = ["super-rugby-pacific"] as const;

export function isScheduleOnlyCompetitionFamily(
  family: string | null | undefined,
): boolean {
  return SCHEDULE_ONLY_COMPETITION_FAMILIES.some((item) => item === family);
}

export function publishesMatchArticles(
  family: string | null | undefined,
): boolean {
  return (
    !isRetiredCompetitionFamily(family) &&
    !isScheduleOnlyCompetitionFamily(family)
  );
}
