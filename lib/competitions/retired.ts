export const RETIRED_COMPETITION_FAMILIES = [
  "top-14",
  "premiership",
  "urc",
] as const;

type RetiredCompetitionFamily = (typeof RETIRED_COMPETITION_FAMILIES)[number];

const RETIREMENT_NOTICES: Record<RetiredCompetitionFamily, string> = {
  "top-14":
    "トップ14の記事更新は2026年11月で終了しました。これまでの試合結果と記事は引き続きご覧いただけます。",
  premiership:
    "プレミアシップの更新は2027年1月で終了しました。以降の試合結果・順位・記事は追加されません。これまでの試合結果と記事は引き続きご覧いただけます。",
  urc: "URCの更新は2027年1月で終了しました。以降の試合結果・順位・記事は追加されません。これまでの試合結果と記事は引き続きご覧いただけます。",
};

function findRetiredFamily(
  family: string | null | undefined,
): RetiredCompetitionFamily | undefined {
  return RETIRED_COMPETITION_FAMILIES.find((retired) => retired === family);
}

export function isRetiredCompetitionFamily(
  family: string | null | undefined,
): boolean {
  return findRetiredFamily(family) !== undefined;
}

export function getCompetitionRetirementNotice(
  family: string | null | undefined,
): string | null {
  const retired = findRetiredFamily(family);
  return retired ? RETIREMENT_NOTICES[retired] : null;
}
