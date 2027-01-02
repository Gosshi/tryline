import type { MatchEventHighlights } from "@/lib/format/match-key-moment";

export const EVENT_TYPE_LABEL: Record<string, string> = {
  conversion: "コンバージョン",
  drop_goal: "ドロップゴール",
  penalty_goal: "ペナルティゴール",
  red_card: "レッドカード",
  try: "トライ",
  yellow_card: "イエローカード",
};

const LABELS = {
  en: {
    first: "biggest first-half lead",
    lead: (margin: number) => `${margin} pts`,
    most: "biggest lead of the match",
  },
  ja: {
    first: "前半の最大リード",
    lead: (margin: number) => `${margin}点差`,
    most: "試合の最大リード",
  },
} as const;

export type ScoreFact = { key: string; text: string; value: string };

/** 得点の流れの下に並べる数字。 */
export function buildScoreFacts(
  { firstHalfMaxLead, maxLead, primary }: MatchEventHighlights,
  language: "en" | "ja" = "ja",
): ScoreFact[] {
  const labels = LABELS[language];
  const facts: ScoreFact[] = [];

  if (language === "ja" && primary && primary.event.minute !== null) {
    const { event, score } = primary;
    const scorer =
      event.isPenaltyTry || event.playerName === "—"
        ? ""
        : `${event.playerName}の`;
    const label = event.isPenaltyTry
      ? "ペナルティトライ"
      : (EVENT_TYPE_LABEL[event.type] ?? event.type);

    facts.push({
      key: "primary",
      text: `${scorer}${label}で${score.home}-${score.away}`,
      value: `${event.minute}分`,
    });
  }
  if (firstHalfMaxLead) {
    facts.push({
      key: "first-half",
      text: labels.first,
      value: labels.lead(firstHalfMaxLead.margin),
    });
  }
  if (maxLead && maxLead.margin !== firstHalfMaxLead?.margin) {
    facts.push({
      key: "match",
      text: labels.most,
      value: labels.lead(maxLead.margin),
    });
  }

  return facts;
}
