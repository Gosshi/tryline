// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ContentPlaceholder } from "@/components/content-placeholder";

describe("ContentPlaceholder", () => {
  afterEach(() => {
    cleanup();
  });

  it.each([
    ["preview", "not_covered", "この大会の試合ごとの記事は掲載していません"],
    ["recap", "not_covered", "この大会の試合ごとの記事は掲載していません"],
    ["preview", "pre_window", "プレビューは試合開始 48 時間前に公開予定"],
    ["preview", "preparing", "プレビューを準備中です"],
    ["preview", "unavailable", "このプレビューは公開されませんでした"],
    ["recap", "pre_window", "レビューは試合データの確認後、順次公開されます"],
    ["recap", "preparing", "レビューを準備中です"],
    ["recap", "unavailable", "このレビューは公開されませんでした"],
  ] as const)("renders copy for %s x %s", (type, state, expectedText) => {
    render(<ContentPlaceholder state={state} type={type} />);

    expect(screen.getByText(expectedText)).toBeInTheDocument();
    expect(screen.queryByText(/自動生成/)).not.toBeInTheDocument();
    expect(screen.getByRole("img", { hidden: true })).toBeInTheDocument();
  });
});
