import { publishesMatchArticles } from "@/lib/competitions/article-policy";
import { deriveContentState } from "@/lib/match-content/state";

import type { MatchDetail } from "@/lib/db/queries/matches";

const AFTER_MATCH = "レビューは試合後に公開します。";

function getMessage(
  match: Pick<MatchDetail, "competition" | "kickoffAt" | "status">,
  hasPreview: boolean,
  now: Date,
): string {
  if (!publishesMatchArticles(match.competition.family))
    return "この大会の試合ごとの記事は掲載していません。";

  const preview = deriveContentState({
    contentType: "preview",
    kickoffAt: new Date(match.kickoffAt),
    matchStatus: match.status,
    now,
  });

  if (preview === "unavailable")
    return hasPreview
      ? "レビューの公開予定はありません。"
      : "記事の公開予定はありません。";
  if (hasPreview || match.status === "in_progress") return AFTER_MATCH;
  if (preview === "pre_window")
    return "プレビューは試合開始48時間前、レビューは試合後に公開します。";

  return `プレビューを準備中です。${AFTER_MATCH}`;
}

/** 終了前の試合で、まだ無い記事の案内を 1 つにまとめる。 */
export function PendingArticles({
  hasPreview,
  match,
}: {
  hasPreview: boolean;
  match: Pick<MatchDetail, "competition" | "kickoffAt" | "status">;
}) {
  return (
    <section
      aria-labelledby="pending-articles-heading"
      className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]"
    >
      <h2
        className="font-heading text-2xl font-extrabold"
        id="pending-articles-heading"
      >
        {hasPreview ? "試合後の記事" : "この試合の記事"}
      </h2>
      <p className="mt-2 text-[15px] leading-7">
        {getMessage(match, hasPreview, new Date())}
      </p>
    </section>
  );
}
