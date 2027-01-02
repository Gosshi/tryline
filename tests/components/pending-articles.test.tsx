// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PendingArticles } from "@/components/pending-articles";

describe("PendingArticles", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime("2027-01-02T00:00:00Z");
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each([
    ["2027-01-09T03:00:00Z", "scheduled", false, "プレビューは試合開始48時間前、レビューは試合後に公開します。"],
    ["2027-01-03T03:00:00Z", "scheduled", false, "プレビューを準備中です。レビューは試合後に公開します。"],
    ["2027-01-03T03:00:00Z", "scheduled", true, "レビューは試合後に公開します。"],
    ["2027-01-02T00:00:00Z", "in_progress", false, "レビューは試合後に公開します。"],
    ["2027-01-09T03:00:00Z", "cancelled", false, "記事の公開予定はありません。"],
  ] as const)("explains %s %s (preview=%s)", (kickoffAt, status, hasPreview, text) => {
    render(
      <PendingArticles
        hasPreview={hasPreview}
        match={{
          competition: {
            family: "six-nations",
            name: "Six Nations",
            season: "2027",
            slug: "six-nations-2027",
          },
          kickoffAt,
          status,
        }}
      />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
