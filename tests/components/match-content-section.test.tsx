// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MatchContentSection } from "@/components/match-content-section";

import type { PublishedMatchContent } from "@/lib/db/queries/match-content";
import type { MatchDetail } from "@/lib/db/queries/matches";

vi.mock("@/lib/billing/paywall", () => ({ PREMIUM_SALES_ENABLED: true }));

const match: MatchDetail = {
  awayScore: null,
  awayTeam: {
    englishName: "France",
    name: "France",
    shortCode: "FRA",
    slug: "france",
  },
  awayTeamId: "00000000-0000-0000-0000-000000000003",
  broadcasts: [],
  competition: {
    family: "six-nations",
    name: "Six Nations 2027",
    season: "2027",
    slug: "six-nations-2027",
  },
  homeScore: null,
  homeTeam: {
    englishName: "Ireland",
    name: "Ireland",
    shortCode: "IRL",
    slug: "ireland",
  },
  homeTeamId: "00000000-0000-0000-0000-000000000002",
  id: "00000000-0000-0000-0000-000000000001",
  kickoffAt: "2027-02-06T15:00:00.000Z",
  kickoffTimeTbd: false,
  poolName: null,
  round: 1,
  roundName: null,
  status: "scheduled",
  venue: "Aviva Stadium",
};

const content: PublishedMatchContent = {
  contentMdJa: "本文コンテンツ",
  contentType: "preview",
  generatedAt: "2027-02-04T14:12:00.000Z",
  modelVersion: "gpt-4o-2024-11-20",
  promptVersion: "preview@1.0.0",
};

describe("MatchContentSection", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each(["super-rugby-pacific", "premiership", "urc", "top-14"])(
    "does not promise upcoming articles for %s but keeps published ones",
    (family) => {
      const articleFreeMatch = {
        ...match,
        competition: { ...match.competition, family },
      };
      const { rerender } = render(
        <MatchContentSection
          content={null}
          contentType="preview"
          isPremium
          match={articleFreeMatch}
        />,
      );

      expect(
        screen.getByText("この大会の試合ごとの記事は掲載していません"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/公開予定|準備中/)).not.toBeInTheDocument();

      rerender(
        <MatchContentSection
          content={content}
          contentType="preview"
          isPremium
          match={articleFreeMatch}
        />,
      );
      expect(screen.getByText("本文コンテンツ")).toBeInTheDocument();
    },
  );

  it("renders MatchContent when published content exists", () => {
    render(
      <MatchContentSection
        content={content}
        contentType="preview"
        isPremium
        match={match}
      />,
    );

    expect(screen.getByText("本文コンテンツ")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "プレビュー" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Match Preview")).not.toBeInTheDocument();
    expect(
      screen.queryByText("プレビューは試合開始 48 時間前に公開予定"),
    ).not.toBeInTheDocument();
  });

  it.each(["paragraph", "blockquote"] as const)(
    "uses only the immediate %s as the card lead and preserves the second section",
    (type) => {
      const { container } = render(
        <MatchContentSection
          content={{
            ...content,
            contentMdJa: `# この試合の核心\n\n${type === "blockquote" ? "> " : ""}核心の文。\n\n# 二つ目の見出し\n\n二つ目の段落。\n\n# 三つ目の見出し\n\n三つ目の段落。`,
          }}
          contentType="preview"
          isPremium
          match={match}
        />,
      );
      const [card, body] = container.querySelectorAll("section");
      const lead = within(card!).getByText("核心の文。");
      expect(lead.tagName).toBe("P");
      expect(lead).toHaveClass(
        "mx-auto",
        "mt-4",
        "max-w-[40em]",
        "text-[15px]",
        "leading-[2]",
        "text-[var(--color-ink)]",
      );
      expect(card!.querySelector("blockquote")).toBeNull();
      const secondHeading = within(body!).getByRole("heading", {
        name: "二つ目の見出し",
      });
      expect(secondHeading.nextElementSibling).toBe(
        within(body!).getByText("二つ目の段落。"),
      );
      expect(within(body!).queryByText("核心の文。")).toBeNull();
      expect(
        within(body!).queryByRole("heading", { name: "この試合の核心" }),
      ).toBeNull();
      expect(within(body!).getByText("三つ目の段落。")).toBeInTheDocument();
    },
  );

  it("does not search beyond a list for the card lead", () => {
    const { container } = render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa:
            "# 核心\n\n- 箇条書きの本文\n\n# 次の見出し\n\n次の段落。",
        }}
        contentType="preview"
        isPremium
        match={match}
      />,
    );
    const [card, body] = container.querySelectorAll("section");
    expect(
      within(card!).getByRole("heading", { name: "核心" }),
    ).toBeInTheDocument();
    expect(card!.querySelector("p")).toBeNull();
    expect(within(body!).getByRole("listitem")).toHaveTextContent(
      "箇条書きの本文",
    );
    expect(
      within(body!).getByRole("heading", { name: "次の見出し" })
        .nextElementSibling,
    ).toBe(within(body!).getByText("次の段落。"));
  });

  it.each(["paragraph", "blockquote"] as const)(
    "uses the first %s when there is no heading",
    (type) => {
      const { container } = render(
        <MatchContentSection
          content={{
            ...content,
            contentMdJa: `${type === "blockquote" ? "> " : ""}冒頭文。\n\n後の段落。`,
          }}
          contentType="preview"
          isPremium
          match={match}
        />,
      );
      const [card, body] = container.querySelectorAll("section");
      expect(
        within(card!).getByRole("heading", { name: "プレビュー" }),
      ).toBeInTheDocument();
      expect(within(card!).getByText("冒頭文。").tagName).toBe("P");
      expect(within(body!).queryByText("冒頭文。")).toBeNull();
      expect(within(body!).getByText("後の段落。")).toBeInTheDocument();
    },
  );

  it("passes showCta to published MatchContent", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: "# 概要\n\n無料本文\n\n# 続き\n\nロック本文",
        }}
        contentType="preview"
        isPremium={false}
        match={match}
        showCta={false}
      />,
    );

    expect(
      screen.queryByText("Ireland 対 France の勝負どころを最後まで読む"),
    ).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Premium を始める - ¥980/月" }),
    ).toBeNull();
  });

  it("passes a match title to the locked MatchContent CTA", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: "# 概要\n\n無料本文\n\n# 続き\n\nロック本文",
        }}
        contentType="preview"
        isPremium={false}
        match={match}
      />,
    );

    expect(
      screen.getByText("Ireland 対 France の勝負どころを最後まで読む"),
    ).toBeInTheDocument();
  });

  it("uses English team names for English locked content CTA", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: "# Overview\n\nFree body\n\n# Analysis\n\nLocked body",
        }}
        contentType="preview"
        isPremium={false}
        language="en"
        match={{
          ...match,
          awayTeam: {
            ...match.awayTeam,
            englishName: "Les Bleus",
          },
          homeTeam: {
            ...match.homeTeam,
            englishName: "Irish Rugby",
          },
        }}
      />,
    );

    expect(
      screen.getByText(
        "Read the full Irish Rugby vs Les Bleus analysis with Premium",
      ),
    ).toBeInTheDocument();
  });

  it("calculates Japanese reading time from rendered Markdown text, not syntax", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: `# 見出し\n\n${"あ".repeat(490)}**強調** [表示](https://example.com/${"x".repeat(1_000)})`,
        }}
        contentType="preview"
        isPremium
        match={match}
      />,
    );

    expect(screen.getByText("約1分")).toBeInTheDocument();
  });

  it("does not count a Markdown URL toward Japanese reading time", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: `${"あ".repeat(497)} [表示](https://example.com/${"x".repeat(1_000)})`,
        }}
        contentType="preview"
        isPremium
        match={match}
      />,
    );

    expect(screen.getByText("約1分")).toBeInTheDocument();
  });

  it("uses the full article reading time for Premium users with locked content", () => {
    render(
      <MatchContentSection
        content={{ ...content, contentMdJa: "あ".repeat(499) }}
        contentType="recap"
        hasLockedContent
        isPremium
        lockedContentMd={"い".repeat(1_000)}
        match={match}
      />,
    );

    expect(screen.getByText("約3分")).toBeInTheDocument();
    expect(screen.queryByText(/無料部分/)).not.toBeInTheDocument();
  });

  it("keeps the free-section reading time stable while locked content loads", () => {
    const { rerender } = render(
      <MatchContentSection
        content={{ ...content, contentMdJa: "あ".repeat(499) }}
        contentType="recap"
        hasLockedContent
        isPremium={false}
        lockedContentMd={null}
        lockedLoading
        match={match}
      />,
    );

    expect(screen.getByText("無料部分で約1分")).toBeInTheDocument();

    rerender(
      <MatchContentSection
        content={{ ...content, contentMdJa: "あ".repeat(499) }}
        contentType="recap"
        hasLockedContent
        isPremium={false}
        lockedContentMd={"い".repeat(1_000)}
        lockedLoading={false}
        match={match}
      />,
    );

    expect(screen.getByText("無料部分で約1分")).toBeInTheDocument();
  });

  it("keeps a one-minute minimum for empty and Markdown-only content", () => {
    render(
      <MatchContentSection
        content={{ ...content, contentMdJa: "# **" }}
        contentType="preview"
        isPremium
        match={match}
      />,
    );

    expect(screen.getByText("約1分")).toBeInTheDocument();
  });

  it("keeps English word-based reading time after Markdown is parsed", () => {
    render(
      <MatchContentSection
        content={{
          ...content,
          contentMdJa: `# Heading\n\n${Array.from({ length: 220 }, () => "word").join(" ")}`,
        }}
        contentType="preview"
        isPremium
        language="en"
        match={match}
      />,
    );

    expect(screen.getByText("About 2 min read")).toBeInTheDocument();
  });

  it("does not add source or timeline content to reading time", () => {
    render(
      <MatchContentSection
        afterBody={<p>{"after body ".repeat(1_000)}</p>}
        betweenLeadAndBody={<p>{"timeline ".repeat(1_000)}</p>}
        content={{ ...content, contentMdJa: "あ".repeat(499) }}
        contentType="preview"
        isPremium
        match={match}
      />,
    );

    expect(screen.getByText("約1分")).toBeInTheDocument();
  });

  it("places the existing highlights beside the article at lg and preserves their mobile order", () => {
    const { container } = render(
      <MatchContentSection
        betweenLeadAndBody={<p>イベント由来の要点</p>}
        content={{
          ...content,
          contentMdJa: "# 核心\n\n導入\n\n# 全体像\n\n記事本文",
        }}
        contentType="recap"
        isPremium
        match={match}
      />,
    );
    const aside = screen.getByRole("complementary", { name: "試合の要点" });
    expect(aside.parentElement).toHaveClass(
      "lg:grid-cols-[minmax(0,1fr)_320px]",
    );
    expect(aside).toHaveClass(
      "lg:col-start-2",
      "lg:row-start-1",
      "lg:row-span-2",
    );
    expect(aside).toHaveTextContent("イベント由来の要点");
    const body = screen.getByText("記事本文");
    expect(body.closest("section")).toHaveClass("lg:col-start-1");
    expect(
      Boolean(
        aside.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(container.querySelector(".max-w-\\[40em\\]")).toBeInTheDocument();
  });

  it("uses a single column when no event highlights are provided", () => {
    render(
      <MatchContentSection
        content={content}
        contentType="preview"
        isPremium
        match={match}
      />,
    );
    expect(
      screen.queryByRole("complementary", { name: "試合の要点" }),
    ).toBeNull();
  });

  it("renders ContentPlaceholder when content is null", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-02-03T00:00:00.000Z"));

    render(
      <MatchContentSection
        content={null}
        contentType="preview"
        isPremium={false}
        match={match}
      />,
    );

    expect(
      screen.getByText("プレビューは試合開始 48 時間前に公開予定"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/無料部分で約/)).not.toBeInTheDocument();
  });
});
