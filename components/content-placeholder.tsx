type ContentPlaceholderProps = {
  type: "preview" | "recap";
  state: "not_covered" | "pre_window" | "preparing" | "unavailable";
};

const COPY: Record<
  ContentPlaceholderProps["type"],
  Record<ContentPlaceholderProps["state"], string>
> = {
  preview: {
    not_covered: "この大会の試合ごとの記事は掲載していません",
    pre_window: "プレビューは試合開始 48 時間前に公開予定",
    preparing: "プレビューを準備中です",
    unavailable: "このプレビューは公開されませんでした",
  },
  recap: {
    not_covered: "この大会の試合ごとの記事は掲載していません",
    pre_window: "レビューは試合データの確認後、順次公開されます",
    preparing: "レビューを準備中です",
    unavailable: "このレビューは公開されませんでした",
  },
};

export function ContentPlaceholder({ state, type }: ContentPlaceholderProps) {
  return (
    <p className="border-y border-[var(--color-rule)] py-3 text-[15px] font-bold text-[var(--color-ink)]">
      {COPY[type][state]}
    </p>
  );
}
