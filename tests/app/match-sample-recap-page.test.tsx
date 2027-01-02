// @vitest-environment jsdom

const sales = vi.hoisted(() => ({ enabled: undefined as boolean | undefined }));
vi.mock("@/lib/billing/paywall", async (original) => {
  const actual = await original<typeof import("@/lib/billing/paywall")>();
  return { get PREMIUM_SALES_ENABLED() { return sales.enabled ?? actual.PREMIUM_SALES_ENABLED; } };
});

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const matchContentMocks = vi.hoisted(() => ({
  getPublishedContentForMatch: vi.fn(),
}));

const matchEventMocks = vi.hoisted(() => ({
  getMatchEventsForMatch: vi.fn(),
}));

const matchLineupMocks = vi.hoisted(() => ({
  getMatchLineupsForMatch: vi.fn(),
}));

const standingsMocks = vi.hoisted(() => ({
  getStandingsForCompetition: vi.fn(),
}));

const authServerMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserProfile: vi.fn(),
}));

const authClientMocks = vi.hoisted(() => ({
  getClientUserState: vi.fn(),
}));

const sourcedFactMocks = vi.hoisted(() => ({
  getSourcedFactSummaryForMatch: vi.fn(),
}));

const sampleMatchMocks = vi.hoisted(() => ({
  isSampleMatch: vi.fn(),
}));

const matchMocks = vi.hoisted(() => ({
  countHeadToHeadMatches: vi.fn(),
  getMatchById: vi.fn(),
  getMatchContentEn: vi.fn(),
  getNextMatchesForTeams: vi.fn(),
  getPoolTeamsForMatch: vi.fn(),
  getRelatedPublishedRecapsForMatch: vi.fn(),
  listAllMatchIds: vi.fn(),
  listMatchIdsWithContent: vi.fn(),
  listPrerenderMatchIds: vi.fn(),
  normalizeHeadToHeadSlug: vi.fn(() => "sample-home-vs-sample-away"),
}));

const navigationMocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  useRouter: vi.fn(() => ({ refresh: vi.fn() })),
}));

const premiumRecapMocks = vi.hoisted(() => ({
  PremiumRecapSection: vi.fn(
    ({
      content,
      hasLockedContent,
      nextLockedHeading,
    }: {
      content: { contentMdJa: string } | null;
      hasLockedContent: boolean;
      nextLockedHeading: string | null;
    }) => (
      <div data-testid="premium-recap-section">
        <span data-testid="premium-recap-content">
          {content?.contentMdJa ?? ""}
        </span>
        <span data-testid="premium-recap-has-locked">
          {String(hasLockedContent)}
        </span>
        <span data-testid="premium-recap-next-heading">
          {nextLockedHeading}
        </span>
      </div>
    ),
  ),
}));

vi.mock("@/components/lang-toggle", () => ({
  LangToggle: () => <div data-testid="lang-toggle" />,
}));

const scoringUi = vi.hoisted(() => ({ enabled: false }));
vi.mock("@/components/match-events-section", async (original) => {
  const { MatchEventsSection } = await original<typeof import("@/components/match-events-section")>();
  return {
    MatchEventsSection: (props: React.ComponentProps<typeof MatchEventsSection>) =>
      scoringUi.enabled ? <MatchEventsSection {...props} /> : <div data-testid="match-events" />,
  };
});

vi.mock("@/components/match-header", async (original) => {
  const { MatchHeader } = await original<typeof import("@/components/match-header")>();
  return {
    MatchHeader: (props: React.ComponentProps<typeof MatchHeader> & { spoilerGuardEnabled?: boolean }) =>
      scoringUi.enabled ? (
        <MatchHeader {...props} />
      ) : (
        <div
          data-spoiler-guard-enabled={String(props.spoilerGuardEnabled ?? false)}
          data-testid="match-header"
        >
          {props.match.status === "scheduled" &&
            props.calendarSubscription && (
              <a href={`/${props.calendarSubscription.feed}.ics`}>
                iPhone・Mac
              </a>
            )}
        </div>
      ),
  };
});

vi.mock("@/components/match-lineups-section", () => ({
  MatchLineupsSection: () => <div data-testid="match-lineups" />,
}));

vi.mock("@/components/premium-match-chat", () => ({
  PremiumMatchChat: () => <div data-testid="premium-match-chat" />,
}));

vi.mock("@/components/premium-recap-section", () => premiumRecapMocks);

vi.mock("@/lib/auth/client", () => authClientMocks);
vi.mock("@/lib/auth/server", () => authServerMocks);
vi.mock("@/lib/db/queries/match-content", () => matchContentMocks);
vi.mock("@/lib/db/queries/match-events", () => matchEventMocks);
vi.mock("@/lib/db/queries/match-lineups", () => matchLineupMocks);
vi.mock("@/lib/db/queries/matches", () => matchMocks);
vi.mock("@/lib/db/queries/sourced-facts", () => sourcedFactMocks);
vi.mock("@/lib/db/queries/standings", () => standingsMocks);
vi.mock("@/lib/sample-matches", () => sampleMatchMocks);
vi.mock("next/navigation", () => navigationMocks);

import MatchEnglishPage, {
  generateStaticParams as generateEnglishStaticParams,
  generateMetadata as generateEnglishMetadata,
} from "@/app/matches/[id]/en/page";
import MatchDetailPage, {
  generateMetadata,
  generateStaticParams as generateMatchStaticParams,
} from "@/app/matches/[id]/page";

import type { PublishedMatchContentBundle } from "@/lib/db/queries/match-content";
import type {
  EnglishMatchContentBundle,
  MatchDetail,
} from "@/lib/db/queries/matches";

const sampleMatchId = "a06219be-9d24-486b-92a5-7f9f88ef8826";
const nonSampleMatchId = "00000000-0000-0000-0000-000000000000";

const match: MatchDetail = {
  awayScore: 32,
  awayTeam: {
    englishName: "Sample Away",
    name: "サンプルアウェイ",
    shortCode: "AWY",
    slug: "sample-away",
  },
  awayTeamId: "away-team",
  broadcasts: [],
  competition: {
    family: "premiership",
    name: "Premiership Rugby",
    season: "2025-26",
    slug: "premiership-2025-26",
  },
  homeScore: 36,
  homeTeam: {
    englishName: "Sample Home",
    name: "サンプルホーム",
    shortCode: "HME",
    slug: "sample-home",
  },
  homeTeamId: "home-team",
  id: sampleMatchId,
  kickoffAt: "2026-05-30T14:00:00.000Z",
  kickoffTimeTbd: false,
  poolName: null,
  round: 18,
  roundName: null,
  status: "finished",
  venue: "Sample Stadium",
};

const sampleRecap = {
  contentMdJa:
    "# この試合の核心\n\n無料で見える冒頭。\n\n# 試合全体像\n\n全体像。\n\n# ターニングポイント\n\nサンプル全文だけに含まれる終盤分析。\n\n# 次戦への示唆\n\n締め。",
  contentType: "recap" as const,
  generatedAt: "2026-05-30T18:00:00.000Z",
  modelVersion: "gpt-4o",
  promptVersion: "recap@4.4.0",
};

const preview = {
  contentMdJa: "プレビュー本文",
  contentType: "preview" as const,
  generatedAt: "2026-05-29T18:00:00.000Z",
  modelVersion: "gpt-4o",
  promptVersion: "preview@3.1.0",
};

function setCommonMocks(params: {
  englishContent?: EnglishMatchContentBundle;
  id?: string;
  match?: Partial<MatchDetail>;
  publishedContent?: PublishedMatchContentBundle;
}) {
  matchMocks.getMatchById.mockResolvedValue({
    ...match,
    id: params.id ?? sampleMatchId,
    ...params.match,
  });
  matchContentMocks.getPublishedContentForMatch.mockResolvedValue(
    params.publishedContent ?? {
      preview,
      recap: sampleRecap,
    },
  );
  matchMocks.getMatchContentEn.mockResolvedValue(
    params.englishContent ?? {
      preview: null,
      recap: null,
    },
  );
  matchEventMocks.getMatchEventsForMatch.mockResolvedValue([]);
  matchLineupMocks.getMatchLineupsForMatch.mockResolvedValue([]);
  sourcedFactMocks.getSourcedFactSummaryForMatch.mockResolvedValue({
    preview: 0,
    previewSources: [],
    recap: 0,
    recapSources: [],
  });
  standingsMocks.getStandingsForCompetition.mockResolvedValue([]);
  matchMocks.countHeadToHeadMatches.mockResolvedValue(0);
  matchMocks.getNextMatchesForTeams.mockResolvedValue([]);
  matchMocks.getRelatedPublishedRecapsForMatch.mockResolvedValue([]);
  matchMocks.getPoolTeamsForMatch.mockResolvedValue([]);
  authClientMocks.getClientUserState.mockResolvedValue({
    favoriteTeamSlugs: [],
    isPremium: false,
    spoilerGuardEnabled: false,
    user: null,
  });
  sampleMatchMocks.isSampleMatch.mockImplementation(
    async (matchId: string) => matchId === sampleMatchId,
  );
}

describe("match sample recap page", () => {
  it.each(["ja", "en"])("server-renders formerly locked paragraphs for anonymous %s readers", async (language) => {
    sales.enabled = undefined;
    setCommonMocks({ id: nonSampleMatchId });
    matchMocks.getMatchContentEn.mockResolvedValue({ preview: null, recap: sampleRecap });
    const { default: Page } = language === "ja"
      ? await import("@/app/matches/[id]/page")
      : await import("@/app/matches/[id]/en/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: nonSampleMatchId }) }));
    expect(html).toContain("サンプル全文だけに含まれる終盤分析。");
    expect(html).not.toContain("他の試合も");
    expect(premiumRecapMocks.PremiumRecapSection).toHaveBeenCalledWith(expect.objectContaining({ hasLockedContent: false, nextLockedHeading: null }), undefined);
  });
  it.each(["ja", "en"])("does not advertise Premium after the %s sample recap", async (language) => {
    sales.enabled = undefined;
    matchMocks.getMatchContentEn.mockResolvedValue({ preview: null, recap: sampleRecap });
    const { default: Page } = language === "ja"
      ? await import("@/app/matches/[id]/page")
      : await import("@/app/matches/[id]/en/page");
    render(await Page({ params: Promise.resolve({ id: sampleMatchId }) }));
    expect(document.querySelector('a[href="/pricing"]')).toBeNull();
    expect(screen.getByText(/サンプル全文だけに含まれる終盤分析/)).toBeInTheDocument();
  });

  afterEach(() => {
    cleanup();
    scoringUi.enabled = false;
  });

  beforeEach(() => {
    sales.enabled = true;
    vi.clearAllMocks();
    setCommonMocks({});
  });

  it.each([
    { language: "ja", finalScore: 5 },
    { language: "en", finalScore: 5 },
    { language: "ja", finalScore: 8 },
    { language: "en", finalScore: 8 },
  ])("renders the $language match score with server-side event validation (final=$finalScore)", async ({ language, finalScore }) => {
    scoringUi.enabled = true;
    setCommonMocks({
      match: { homeScore: finalScore, awayScore: 0 },
      publishedContent: { preview: null, recap: null },
      englishContent: { preview: null, recap: sampleRecap },
    });
    matchEventMocks.getMatchEventsForMatch.mockResolvedValue([
      { id: "try", type: "try", teamId: match.homeTeamId, minute: 12,
        isPenaltyTry: false, playerName: "Fixture", points: null },
    ]);
    const Page = language === "ja" ? MatchDetailPage : MatchEnglishPage;
    const { container } = render(await Page({ params: Promise.resolve({ id: sampleMatchId }) }));
    const figures = container.querySelectorAll("[data-scoring-layout]");
    const headline = container.querySelector("[data-scoring-headline]");
    if (finalScore === 5) {
      expect(figures).toHaveLength(2);
      expect(figures[0]).toHaveAccessibleName(language === "ja"
        ? "サンプルホーム5、サンプルアウェイ0。サンプルホームはトライ12分。サンプルアウェイは得点なし。"
        : "Sample Home 5, Sample Away 0. Sample Home: Try at 12 min. Sample Away did not score.");
      if (language === "ja") expect(headline).toHaveTextContent("HME5点差で勝利");
      else expect(headline).toBeNull();
    } else {
      expect(figures).toHaveLength(0);
      expect(headline).toBeNull();
      expect(container.querySelector("[data-pitch-figure]")?.parentElement).toHaveTextContent("8");
      expect(screen.getByText(/得点経過は確認中です/)).toBeInTheDocument();
    }
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("prerenders only recent content matches and their league-one English pages", async () => {
    matchMocks.listPrerenderMatchIds.mockResolvedValue([
      { competitionFamily: "league-one", id: "recent-league-one" },
      { competitionFamily: "six-nations", id: "recent-six-nations" },
    ]);

    await expect(generateMatchStaticParams()).resolves.toEqual([
      { id: "recent-league-one" },
      { id: "recent-six-nations" },
    ]);
    await expect(generateEnglishStaticParams()).resolves.toEqual([
      { id: "recent-league-one" },
    ]);
    expect(matchMocks.listAllMatchIds).not.toHaveBeenCalled();
    expect(matchMocks.listMatchIdsWithContent).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "emits the correct SportsEvent startDate (TBD=%s)",
    async (kickoffTimeTbd) => {
      setCommonMocks({
        match: { kickoffAt: "2026-10-09T00:00:00.000Z", kickoffTimeTbd },
      });
      const element = await MatchDetailPage({
        params: Promise.resolve({ id: sampleMatchId }),
      });
      const { container } = render(element);
      const data = JSON.parse(
        container.querySelector('script[type="application/ld+json"]')
          ?.textContent ?? "{}",
      );
      const event = Array.isArray(data)
        ? data.find((entry) => entry["@type"] === "SportsEvent")
        : data;
      expect(event.startDate).toBe(
        kickoffTimeTbd ? "2026-10-09" : "2026-10-09T00:00:00.000Z",
      );
    },
  );

  it("removes venue footnotes from the SportsEvent JSON-LD location", async () => {
    setCommonMocks({
      match: { venue: "Twickenham Stadium, London[9]" },
    });

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });
    const { container } = render(element);
    const jsonLd = container.querySelector(
      'script[type="application/ld+json"]',
    );
    const payload = JSON.parse(jsonLd?.textContent ?? "{}") as Array<{
      "@type": string;
      location?: { name?: string };
    }>;
    const sportsEvent = payload.find(
      (entry) => entry["@type"] === "SportsEvent",
    );

    expect(sportsEvent?.location?.name).toBe("Twickenham Stadium, London");
  });

  it("server-renders the full sample recap without PremiumRecapSection", async () => {
    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    const { container } = render(element);

    expect(container.querySelector("main > div")).toHaveClass("max-w-6xl");
    expect(screen.queryByText("試合開始前に通知します")).toBeNull();

    expect(
      screen.getByText("サンプル全文だけに含まれる終盤分析。"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("これは無料サンプルのレビューです。"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("premium-recap-section")).toBeNull();
    expect(
      screen.queryByRole("complementary", { name: "試合の要点" }),
    ).toBeNull();
    const previewDetails = screen
      .getByText("試合前のプレビューを表示")
      .closest("details");
    expect(previewDetails).not.toHaveAttribute("open");
    expect(previewDetails).toHaveTextContent("プレビュー本文");
  });

  it("adds the disclosure to the recap trust strip but not the preview", async () => {
    setCommonMocks({
      match: {
        awayScore: 17,
        homeScore: 56,
      },
    });
    matchEventMocks.getMatchEventsForMatch.mockResolvedValue([
      {
        id: "event-1",
        isPenaltyTry: false,
        minute: 12,
        playerName: "Home Scorer",
        points: null,
        teamId: "home-team",
        type: "try",
      },
    ]);

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    render(element);

    expect(
      screen.getAllByText(
        "この記事の得点経過は現在の記録と一致していません。確認のうえ更新します。",
      ),
    ).toHaveLength(1);
  });

  it("does not disclose a recap when event totals match the final score", async () => {
    setCommonMocks({
      match: {
        awayScore: 0,
        homeScore: 5,
      },
    });
    matchEventMocks.getMatchEventsForMatch.mockResolvedValue([
      {
        id: "event-1",
        isPenaltyTry: false,
        minute: 12,
        playerName: "Home Scorer",
        points: null,
        teamId: "home-team",
        type: "try",
      },
    ]);

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    render(element);

    expect(
      screen.queryByText(
        "この記事の得点経過は現在の記録と一致していません。確認のうえ更新します。",
      ),
    ).toBeNull();
  });

  it.each([
    {
      events: [
        {
          id: "event-1",
          isPenaltyTry: false,
          minute: 12,
          playerName: "Home Scorer",
          points: null,
          teamId: "home-team",
          type: "try",
        },
      ],
      match: { awayScore: 17, homeScore: 56, status: "scheduled" as const },
      name: "the match is not finished",
    },
    {
      events: [
        {
          id: "event-1",
          isPenaltyTry: false,
          minute: 12,
          playerName: "Home Scorer",
          points: null,
          teamId: "home-team",
          type: "try",
        },
      ],
      match: { awayScore: 17, homeScore: null },
      name: "a final score is unavailable",
    },
    {
      events: [],
      match: { awayScore: 17, homeScore: 56 },
      name: "there are no events",
    },
  ])("does not disclose a recap when $name", async ({ events, match }) => {
    setCommonMocks({ match });
    matchEventMocks.getMatchEventsForMatch.mockResolvedValue(events);

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    render(element);

    expect(
      screen.queryByText(
        "この記事の得点経過は現在の記録と一致していません。確認のうえ更新します。",
      ),
    ).toBeNull();
  });

  it("keeps non-sample recaps on the existing premium gate", async () => {
    setCommonMocks({ id: nonSampleMatchId });

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: nonSampleMatchId }),
    });

    render(element);

    expect(screen.getByTestId("premium-recap-section")).toBeInTheDocument();
    expect(screen.getByTestId("premium-recap-has-locked")).toHaveTextContent(
      "true",
    );
    expect(screen.getByTestId("premium-recap-next-heading")).toHaveTextContent(
      "ターニングポイント",
    );
    expect(screen.getByTestId("premium-recap-content")).toHaveTextContent(
      "無料で見える冒頭。",
    );
    expect(screen.getByTestId("premium-recap-content")).toHaveTextContent(
      "全体像。",
    );
    expect(
      screen.queryByText("サンプル全文だけに含まれる終盤分析。"),
    ).toBeNull();
    expect(screen.getByTestId("premium-recap-content")).not.toHaveTextContent(
      "サンプル全文だけに含まれる終盤分析。",
    );
    expect(
      screen.getByRole("heading", { name: "次に見る" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "このチームを追う" }),
    ).toHaveLength(2);
    const previewDetails = screen
      .getByText("試合前のプレビューを表示")
      .closest("details");
    expect(previewDetails).toHaveTextContent("プレビュー本文");
  });

  it("uses client user state for favorite controls but not the browser spoiler setting", async () => {
    authClientMocks.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: ["sample-away"],
      isPremium: false,
      spoilerGuardEnabled: true,
      user: { id: "user-1" },
    });

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: nonSampleMatchId }),
    });

    render(element);

    await waitFor(() => {
      expect(screen.getByTestId("match-header")).toHaveAttribute(
        "data-spoiler-guard-enabled",
        "false",
      );
      expect(
        screen.getAllByRole("button", { name: "サンプルホームを追う" }),
      ).toHaveLength(2);
      expect(screen.getAllByRole("button", { name: "応援中" })).toHaveLength(2);
      expect(
        screen.queryByRole("link", { name: "このチームを追う" }),
      ).not.toBeInTheDocument();
    });
    expect(authServerMocks.getUser).not.toHaveBeenCalled();
    expect(authServerMocks.getUserProfile).not.toHaveBeenCalled();
  });

  it.each([
    { family: "six-nations", feed: "team-japan", home: "japan", status: "finished" },
    { family: "six-nations", feed: "six-nations-2027", home: "wales", status: "scheduled" },
    { family: "six-nations", feed: null, home: "wales", status: "finished" },
    { family: "urc", feed: null, home: "japan", status: "scheduled" },
  ] as const)(
    "offers the calendar feed $feed for $home in $family ($status)",
    async ({ family, feed, home, status }) => {
      setCommonMocks({
        match: {
          competition: {
            ...match.competition,
            family,
            slug: `${family}-2027`,
          },
          homeTeam: { ...match.homeTeam, slug: home },
          status,
        },
      });
      render(
        await MatchDetailPage({
          params: Promise.resolve({ id: nonSampleMatchId }),
        }),
      );
      const link = screen.queryByText("iPhone・Mac");
      expect(link?.getAttribute("href")?.split("/").at(-1) ?? null).toBe(
        feed && `${feed}.ics`,
      );
    },
  );

  it("renders next matches and related recaps before lineups and chat", async () => {
    matchMocks.getNextMatchesForTeams.mockResolvedValue([
      {
        match: {
          ...match,
          awayScore: null,
          awayTeam: {
            name: "次戦アウェイ",
            shortCode: "NXT",
            slug: "next-away",
          },
          homeScore: null,
          homeTeam: {
            name: "サンプルホーム",
            shortCode: "HME",
            slug: "sample-home",
          },
          id: "next-home-match",
          kickoffAt: "2026-06-06T10:00:00.000Z",
          kickoffTimeTbd: false,
          status: "scheduled",
        },
        teamId: "home-team",
      },
    ]);
    matchMocks.getRelatedPublishedRecapsForMatch.mockResolvedValue([
      {
        ...match,
        awayTeam: {
          name: "関連アウェイ",
          shortCode: "REL",
          slug: "related-away",
        },
        homeTeam: {
          name: "関連ホーム",
          shortCode: "REL",
          slug: "related-home",
        },
        id: "related-recap",
        recapExcerpt: "関連レビュー",
        recapGeneratedAt: "2026-05-31T10:00:00.000Z",
      },
    ]);

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: nonSampleMatchId }),
    });

    render(element);

    expect(matchMocks.getNextMatchesForTeams).toHaveBeenCalledWith({
      afterIso: match.kickoffAt,
      excludeMatchId: nonSampleMatchId,
      teamIds: ["home-team", "away-team"],
    });
    expect(matchMocks.getRelatedPublishedRecapsForMatch).toHaveBeenCalledWith({
      competitionSlug: "premiership-2025-26",
      excludeMatchId: nonSampleMatchId,
      round: 18,
    });
    expect(
      screen.getByRole("link", { name: "サンプルホーム 対 次戦アウェイ" }),
    ).toHaveAttribute("href", "/matches/next-home-match");
    expect(
      screen.getByRole("link", { name: /関連ホーム 対 関連アウェイ/ }),
    ).toHaveAttribute("href", "/matches/related-recap");
    expect(
      screen.getByRole("link", { name: "今週の全試合を見る" }),
    ).toHaveAttribute("href", "/calendar");
    const nextWatchHeading = screen.getByRole("heading", { name: "次に見る" });
    const mainContent = nextWatchHeading.closest("main");

    expect(mainContent).toBeInTheDocument();
    expect(
      mainContent?.querySelector('[data-testid="match-lineups"]'),
    ).not.toBeNull();
    expect(
      mainContent?.querySelector('[data-testid="premium-match-chat"]'),
    ).not.toBeNull();
    expect(
      nextWatchHeading.compareDocumentPosition(
        mainContent?.querySelector('[data-testid="match-lineups"]')!,
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      nextWatchHeading.compareDocumentPosition(
        mainContent?.querySelector('[data-testid="premium-match-chat"]')!,
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("server-renders English sample recaps when English content exists", async () => {
    setCommonMocks({
      englishContent: {
        preview: null,
        recap: {
          ...sampleRecap,
          contentMdJa:
            "# Core question\n\nOpening.\n\n# Match shape\n\nMiddle.\n\n# Turning point\n\nEnglish full sample section.\n\n# What next\n\nClose.",
        },
      },
    });

    const element = await MatchEnglishPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    render(element);

    expect(
      screen.getByText("English full sample section."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This full review is a free sample."),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("premium-recap-section")).toBeNull();
  });

  it("shows RWC 2027 pool teams for scheduled pool matches", async () => {
    setCommonMocks({
      match: {
        awayScore: null,
        awayTeam: {
          englishName: "Portugal",
          name: "ポルトガル",
          shortCode: "POR",
          slug: "portugal",
        },
        competition: {
          family: "rwc",
          name: "Rugby World Cup 2027",
          season: "2027",
          slug: "rwc-2027",
        },
        homeScore: null,
        homeTeam: {
          englishName: "Scotland",
          name: "スコットランド",
          shortCode: "SCO",
          slug: "scotland",
        },
        poolName: "Pool D",
        status: "scheduled",
      },
      publishedContent: {
        preview: null,
        recap: null,
      },
    });
    matchMocks.getPoolTeamsForMatch.mockResolvedValue([
      { name: "スコットランド", nameJa: "スコットランド", slug: "scotland" },
      { name: "アイルランド", nameJa: "アイルランド", slug: "ireland" },
      { name: "ウルグアイ", nameJa: "ウルグアイ", slug: "uruguay" },
      { name: "ポルトガル", nameJa: "ポルトガル", slug: "portugal" },
    ]);

    const element = await MatchDetailPage({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    render(element);

    expect(
      screen.getByRole("heading", { name: "Pool D 参加チーム" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "この試合の記事" }),
    ).toBeInTheDocument();
    for (const name of ["プレビュー", "レビュー"])
      expect(screen.queryByRole("heading", { name })).not.toBeInTheDocument();
    for (const teamName of [
      "スコットランド",
      "アイルランド",
      "ウルグアイ",
      "ポルトガル",
    ]) {
      expect(screen.getByRole("link", { name: teamName })).toBeInTheDocument();
    }
  });

  it("adds pool context to metadata description for empty scheduled RWC matches", async () => {
    setCommonMocks({
      match: {
        awayScore: null,
        awayTeam: {
          englishName: "Portugal",
          name: "ポルトガル",
          shortCode: "POR",
          slug: "portugal",
        },
        competition: {
          family: "rwc",
          name: "Rugby World Cup 2027",
          nameJa: "ラグビーワールドカップ",
          season: "2027",
          slug: "rwc-2027",
        },
        homeScore: null,
        homeTeam: {
          englishName: "Scotland",
          name: "スコットランド",
          shortCode: "SCO",
          slug: "scotland",
        },
        poolName: "Pool D",
        status: "scheduled",
      },
      publishedContent: {
        preview: null,
        recap: null,
      },
    });
    matchMocks.getPoolTeamsForMatch.mockResolvedValue([
      { name: "スコットランド", nameJa: "スコットランド", slug: "scotland" },
      { name: "アイルランド", nameJa: "アイルランド", slug: "ireland" },
      { name: "ウルグアイ", nameJa: "ウルグアイ", slug: "uruguay" },
      { name: "ポルトガル", nameJa: "ポルトガル", slug: "portugal" },
    ]);

    const metadata = await generateMetadata({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    expect(metadata.title).toBe(
      "スコットランド 対 ポルトガル — ラグビーワールドカップ 2027",
    );
    expect(metadata.description).toContain("Rugby World Cup 2027 Pool D");
    expect(metadata.description).toContain("スコットランド");
    expect(metadata.description).toContain("ポルトガル");
    expect(String(metadata.description)).not.toContain("vs");
  });

  it("uses the Japanese family name in metadata when name_ja is null", async () => {
    setCommonMocks({
      match: {
        competition: {
          family: "premiership",
          name: "Premiership Rugby",
          nameJa: null,
          season: "2025-26",
          slug: "premiership-2025-26",
        },
      },
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    expect(metadata.title).toBe(
      "サンプルホーム 対 サンプルアウェイ — プレミアシップ 2025-26",
    );
  });

  it("falls back to the English competition name when name_ja and the family map are absent", async () => {
    setCommonMocks({
      match: {
        competition: {
          family: "greatest-rivalry",
          name: "Greatest Rivalry 2026",
          nameJa: null,
          season: "2026",
          slug: "greatest-rivalry-2026",
        },
      },
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    expect(metadata.title).toBe(
      "サンプルホーム 対 サンプルアウェイ — Greatest Rivalry 2026",
    );
  });

  it("marks thin future match pages as noindex when content is missing", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-10T00:00:00.000Z"));
    setCommonMocks({
      match: {
        awayScore: null,
        homeScore: null,
        kickoffAt: "2027-10-01T10:00:00.000Z",
        kickoffTimeTbd: false,
        status: "scheduled",
      },
      publishedContent: {
        preview: null,
        recap: null,
      },
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ id: sampleMatchId }),
    });

    expect(metadata.robots).toEqual({ follow: true, index: false });
    vi.useRealTimers();
  });

  it("keeps near-term or content-backed match pages indexable", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-10T00:00:00.000Z"));
    setCommonMocks({
      match: {
        awayScore: null,
        homeScore: null,
        kickoffAt: "2026-07-12T10:00:00.000Z",
        kickoffTimeTbd: false,
        status: "scheduled",
      },
      publishedContent: {
        preview: null,
        recap: null,
      },
    });

    await expect(
      generateMetadata({
        params: Promise.resolve({ id: sampleMatchId }),
      }),
    ).resolves.not.toHaveProperty("robots");

    setCommonMocks({
      match: {
        awayScore: null,
        homeScore: null,
        kickoffAt: "2027-10-01T10:00:00.000Z",
        kickoffTimeTbd: false,
        status: "scheduled",
      },
      publishedContent: {
        preview,
        recap: null,
      },
    });

    await expect(
      generateMetadata({
        params: Promise.resolve({ id: sampleMatchId }),
      }),
    ).resolves.not.toHaveProperty("robots");
    vi.useRealTimers();
  });
});

describe.each([
  { name: "Japanese", page: MatchDetailPage, metadata: generateMetadata },
  {
    name: "English",
    page: MatchEnglishPage,
    metadata: generateEnglishMetadata,
  },
])("$name match ID validation", ({ page, metadata }) => {
  beforeEach(() => {
    vi.clearAllMocks();
    setCommonMocks({});
  });

  function expectNoQueries() {
    for (const mocks of [
      matchMocks,
      matchContentMocks,
      matchEventMocks,
      matchLineupMocks,
      standingsMocks,
      sourcedFactMocks,
      sampleMatchMocks,
      authServerMocks,
    ]) {
      for (const mock of Object.values(mocks))
        expect(mock).not.toHaveBeenCalled();
    }
  }

  it.each(["abc", "1e74662b-af45-4ef1-b267-156eb87329d"])(
    "rejects page ID %s before querying",
    async (id) => {
      await expect(page({ params: Promise.resolve({ id }) })).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
      expect(navigationMocks.notFound).toHaveBeenCalledOnce();
      expectNoQueries();
    },
  );

  it.each(["abc", "1e74662b-af45-4ef1-b267-156eb87329d"])(
    "rejects metadata ID %s before querying",
    async (id) => {
      expect(await metadata({ params: Promise.resolve({ id }) })).toEqual({
        title: "Match Not Found",
      });
      expectNoQueries();
    },
  );

  it("queries a valid missing UUID and preserves not found behavior", async () => {
    const id = "00000000-0000-4000-8000-000000000000";
    matchMocks.getMatchById.mockResolvedValue(null);
    expect(await metadata({ params: Promise.resolve({ id }) })).toEqual({
      title: "Match Not Found",
    });
    expect(matchMocks.getMatchById).toHaveBeenCalledWith(id);
    await expect(page({ params: Promise.resolve({ id }) })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(navigationMocks.notFound).toHaveBeenCalledOnce();
  });
});
