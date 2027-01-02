// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FeaturedCompetitionCard } from "@/components/featured-competition-card";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <span
      aria-label={alt || undefined}
      data-src={src}
      data-testid="featured-competition-image"
    />
  ),
}));

describe("FeaturedCompetitionCard", () => {
  it("renders supplied competition copy and falls back to the default visual", () => {
    render(
      <FeaturedCompetitionCard
        description="次戦はJapan 対 Australia（2027-10-01）。"
        family="rwc"
        headline="ラグビーワールドカップ 2027を追う"
        season="2027"
        stats={{
          nextMatchLabel: "2026-07-11 (土) 19:30 JST",
          nextMatchSubLabel: "Japan 対 Ireland",
          publishedReviewCount: 12,
          weekMatchCount: 1,
        }}
      />,
    );

    const headline = screen.getByRole("heading", {
      name: "ラグビーワールドカップ 2027を追う",
    });
    expect(headline).toBeInTheDocument();
    expect(headline).toHaveClass("text-balance");
    expect(screen.getByTestId("featured-competition-image")).toHaveAttribute(
      "data-src",
      "/visuals/default.jpg",
    );
    expect(
      screen.getByRole("link", { name: "大会ページを見る →" }),
    ).toHaveAttribute("href", "/c/rwc/2027");
    expect(screen.getByText("12本")).toBeInTheDocument();
    expect(screen.getByText("1試合")).toBeInTheDocument();
  });

  it("hides counts while they are zero", () => {
    cleanup();
    render(
      <FeaturedCompetitionCard
        description="日本の次の試合は、対戦カードの確定後に表示します。"
        family="rwc"
        headline="ラグビーワールドカップ 2027を追う"
        season="2027"
        stats={{
          nextMatchLabel: "2027-10-01 (金) 19:45 JST",
          nextMatchSubLabel: "",
          publishedReviewCount: 0,
          weekMatchCount: 0,
        }}
      />,
    );

    expect(screen.queryByText("レビュー")).not.toBeInTheDocument();
    expect(screen.queryByText("今週")).not.toBeInTheDocument();
  });
});
