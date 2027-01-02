export const FACT_MISMATCH_PREFIX = "事実の食い違い: ";

const MIN_QUOTE_LENGTH = 4;

const normalize = (text: string) =>
  text.normalize("NFKC").replace(/[\s"\\「」]/g, "");

/**
 * The checker has to quote both sides. A finding whose quotes are not in the
 * article and in the data it was given is dropped.
 */
export function collectFactMismatchIssues(
  value: unknown,
  narrative: string,
  prompt: string,
): string[] {
  if (!Array.isArray(value)) return [];
  const article = normalize(narrative);
  const data = normalize(prompt.replace(narrative, ""));

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const { claim, evidence } = entry as Record<string, unknown>;
    if (typeof claim !== "string" || typeof evidence !== "string") return [];
    const quotedClaim = normalize(claim);
    const quotedEvidence = normalize(evidence);
    return quotedClaim.length >= MIN_QUOTE_LENGTH &&
      quotedEvidence.length >= MIN_QUOTE_LENGTH &&
      article.includes(quotedClaim) &&
      data.includes(quotedEvidence)
      ? [`${FACT_MISMATCH_PREFIX}本文「${claim}」／データ「${evidence}」`]
      : [];
  });
}
