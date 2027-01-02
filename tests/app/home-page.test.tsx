// @vitest-environment jsdom

const sales = vi.hoisted(() => ({ enabled: undefined as boolean | undefined }));
vi.mock("@/lib/billing/paywall", async (original) => {
  const actual = await original<typeof import("@/lib/billing/paywall")>();
  return { get PREMIUM_SALES_ENABLED() { return sales.enabled ?? actual.PREMIUM_SALES_ENABLED; } };
});

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
import { PRIMARY_SAMPLE_MATCH_ID } from "@/lib/sample-matches";
import { writeSpoilerGuard } from "@/lib/spoiler-guard";

const authMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserProfile: vi.fn(),
  isProfilePremium: vi.fn(),
}));

const authClientMocks = vi.hoisted(() => ({
  getClientUserState: vi.fn(),
}));

const competitionMocks = vi.hoisted(() => ({
  listFamilies: vi.fn(),
  listSeasonsByFamilies: vi.fn(),
  listSeasonsByFamily: vi.fn(),
  selectLatestSeasonWithMatches: vi.fn(),
  sortHomepageCompetitionLinks: vi.fn(),
}));

const standingMocks = vi.hoisted(() => ({
  getStandingPositionLookupForCompetitions: vi.fn(),
  getStandingsForCompetition: vi.fn(),
}));

const teamMocks = vi.hoisted(() => ({
  listAllTeams: vi.fn(),
}));

const focusMocks = vi.hoisted(() => ({
  selectCalendarFocusMatchId: vi.fn(),
}));

const featuredCompetitionMocks = vi.hoisted(() => ({
  getFeaturedCompetition: vi.fn(),
}));

const matchMocks = vi.hoisted(() => ({
  getFavoriteTeamMatches: vi.fn(),
  getMatchesInRange: vi.fn(),
  getNextMatchForCompetition: vi.fn(),
  getNextUpcomingMatch: vi.fn(),
  getRecentlyReviewedCompetitionGroups: vi.fn(),
  getRecentlyReviewedFamilies: vi.fn(),
  getRecentlyReviewedMatchById: vi.fn(),
  getUpcomingMatches: vi.fn(),
}));

const spoilerGuardMocks = vi.hoisted(() => ({
  getSpoilerGuardEnabledForUser: vi.fn(),
}));

const sampleMatchMocks = vi.hoisted(() => ({
  getPrimarySampleMatchId: vi.fn(),
}));

vi.mock("@/components/calendar/week-schedule", () => ({
  WeekSchedule: ({ emptyMessage }: { emptyMessage: string }) => (
    <div>{emptyMessage}</div>
  ),
}));

vi.mock("@/components/checkout-success-tracker", () => ({
  CheckoutSuccessTracker: () => null,
}));

vi.mock("@/components/favorite-teams-banner", () => ({
  FavoriteTeamsBanner: () => null,
}));

vi.mock("@/components/hero-texture", () => ({
  HeroTexture: () => null,
}));

vi.mock("@/components/match-card", () => ({
  MatchCard: () => <div>Match card</div>,
}));

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span>{alt}</span>,
}));

vi.mock("@/components/team-badge", () => ({
  TeamBadge: ({ shortCode }: { shortCode?: string | null }) => (
    <span>{shortCode}</span>
  ),
}));

vi.mock("@/lib/auth/server", () => ({
  getUser: authMocks.getUser,
  getUserProfile: authMocks.getUserProfile,
  isProfilePremium: authMocks.isProfilePremium,
}));

vi.mock("@/lib/auth/client", () => ({
  getClientUserState: authClientMocks.getClientUserState,
}));

vi.mock("@/lib/db/queries/competitions", () => ({
  listFamilies: competitionMocks.listFamilies,
  listSeasonsByFamilies: competitionMocks.listSeasonsByFamilies,
  listSeasonsByFamily: competitionMocks.listSeasonsByFamily,
  selectLatestSeasonWithMatches: competitionMocks.selectLatestSeasonWithMatches,
  sortHomepageCompetitionLinks: competitionMocks.sortHomepageCompetitionLinks,
}));

vi.mock("@/lib/db/queries/standings", () => ({
  getStandingPositionLookupForCompetitions:
    standingMocks.getStandingPositionLookupForCompetitions,
  getStandingsForCompetition: standingMocks.getStandingsForCompetition,
}));

vi.mock("@/lib/db/queries/teams", () => teamMocks);

vi.mock("@/lib/format/calendar-focus", () => ({
  selectCalendarFocusMatchId: focusMocks.selectCalendarFocusMatchId,
}));

vi.mock("@/lib/featured-competition", () => featuredCompetitionMocks);

vi.mock("@/lib/db/queries/matches", () => ({
  getFavoriteTeamMatches: matchMocks.getFavoriteTeamMatches,
  getMatchesInRange: matchMocks.getMatchesInRange,
  getNextMatchForCompetition: matchMocks.getNextMatchForCompetition,
  getNextUpcomingMatch: matchMocks.getNextUpcomingMatch,
  getRecentlyReviewedCompetitionGroups:
    matchMocks.getRecentlyReviewedCompetitionGroups,
  getRecentlyReviewedFamilies: matchMocks.getRecentlyReviewedFamilies,
  getRecentlyReviewedMatchById: matchMocks.getRecentlyReviewedMatchById,
  getUpcomingMatches: matchMocks.getUpcomingMatches,
}));

vi.mock("@/lib/db/queries/spoiler-guard", () => spoilerGuardMocks);

vi.mock("@/lib/sample-matches", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  getPrimarySampleMatchId: sampleMatchMocks.getPrimarySampleMatchId,
}));

function createCalendarMatch(overrides: Record<string, unknown> = {}) {
  return {
    awayScore: null,
    awayTeam: {
      id: "away-id",
      name: "Away Team",
      shortCode: "AWY",
      slug: "away-team",
      worldRanking: 8,
    },
    competition: {
      family: "six-nations",
      id: "six-nations-id",
      name: "Six Nations",
      season: "2026",
      slug: "six-nations-2026",
    },
    hasPreview: false,
    hasRecap: false,
    homeScore: null,
    homeTeam: {
      id: "home-id",
      name: "Home Team",
      shortCode: "HOM",
      slug: "home-team",
      worldRanking: 3,
    },
    id: "calendar-match",
    kickoffAt: "2026-07-18T09:00:00.000Z",
    poolName: null,
    round: null,
    roundName: null,
    status: "scheduled",
    venue: null,
    ...overrides,
  };
}

function createStanding(
  position: number,
  teamName: string,
  teamShortCode: string,
) {
  return {
    bonusPointsLosing: 0,
    bonusPointsTry: 0,
    drawn: 0,
    lost: position === 1 ? 0 : 1,
    played: 5,
    pointsAgainst: 80,
    pointsFor: 100,
    position,
    teamName,
    teamShortCode,
    totalPoints: 20 - position,
    triesFor: 12,
    won: position === 1 ? 5 : 4,
  };
}

describe("HomePage", () => {
  beforeEach(() => {
    sales.enabled = true;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T03:00:00.000Z"));
    authMocks.getUser.mockResolvedValue(null);
    authMocks.getUserProfile.mockResolvedValue(null);
    authMocks.isProfilePremium.mockImplementation(
      (profile: { premium_until?: string | null } | null) =>
        profile?.premium_until != null &&
        new Date(profile.premium_until).getTime() > Date.now(),
    );
    authClientMocks.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: [],
      isPremium: false,
      spoilerGuardEnabled: false,
      user: null,
    });
    competitionMocks.listFamilies.mockResolvedValue([]);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([]);
    competitionMocks.listSeasonsByFamilies.mockImplementation(
      async (families: string[]) =>
        new Map(
          await Promise.all(
            families.map(
              async (family) =>
                [
                  family,
                  await competitionMocks.listSeasonsByFamily(family),
                ] as const,
            ),
          ),
        ),
    );
    competitionMocks.selectLatestSeasonWithMatches.mockReturnValue(null);
    competitionMocks.sortHomepageCompetitionLinks.mockImplementation(
      (links) => links,
    );
    standingMocks.getStandingPositionLookupForCompetitions.mockResolvedValue(
      new Map(),
    );
    standingMocks.getStandingsForCompetition.mockResolvedValue([]);
    teamMocks.listAllTeams.mockResolvedValue([]);
    focusMocks.selectCalendarFocusMatchId.mockReturnValue(null);
    sampleMatchMocks.getPrimarySampleMatchId.mockResolvedValue(
      PRIMARY_SAMPLE_MATCH_ID,
    );
    featuredCompetitionMocks.getFeaturedCompetition.mockResolvedValue({
      description:
        "7月・11月の代表戦を、日程・順位・結果・日本語レビューまでひとつのページで。",
      family: "nations-championship",
      headline: "ネーションズチャンピオンシップ 2026 を追う",
      season: "2026",
    });
    matchMocks.getRecentlyReviewedFamilies.mockResolvedValue([]);
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue([
      {
        compact: [],
        competition: {
          family: "urc",
          name: "URC",
          season: "2025-26",
          slug: "urc-2025-26",
        },
        hero: {
          awayScore: 21,
          awayTeam: {
            name: "Recent Away",
            shortCode: "RA",
            slug: "recent-away",
          },
          competition: {
            family: "urc",
            name: "URC",
            season: "2025-26",
            slug: "urc-2025-26",
          },
          homeScore: 24,
          homeTeam: {
            name: "Recent Home",
            shortCode: "RH",
            slug: "recent-home",
          },
          id: "recent-review-not-sample",
          recapGeneratedAt: "2026-07-06T06:30:00.000Z",
          recapExcerpt:
            "この試合の核心 This recent review is not the free sample. 次の一文です。",
        },
        latestReviewAt: "2026-07-06T06:30:00.000Z",
        poolName: null,
        round: 1,
        roundName: null,
      },
    ]);
    matchMocks.getRecentlyReviewedMatchById.mockResolvedValue({
      awayScore: 26,
      awayTeam: {
        name: "Gloucester",
        shortCode: "GLO",
        slug: "gloucester",
      },
      competition: { name: "Premiership", season: "2025-26" },
      homeScore: 33,
      homeTeam: {
        name: "Northampton",
        shortCode: "NOR",
        slug: "northampton",
      },
      id: PRIMARY_SAMPLE_MATCH_ID,
      recapGeneratedAt: "2026-07-06T06:30:00.000Z",
      recapExcerpt: "これは無料で読めるレビュー本文です。",
    });
    matchMocks.getMatchesInRange.mockResolvedValue([]);
    matchMocks.getNextMatchForCompetition.mockResolvedValue(null);
    matchMocks.getNextUpcomingMatch.mockResolvedValue(null);
    matchMocks.getUpcomingMatches.mockResolvedValue([]);
    matchMocks.getFavoriteTeamMatches.mockResolvedValue([]);
    spoilerGuardMocks.getSpoilerGuardEnabledForUser.mockResolvedValue(false);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([false, true])("hides pricing without an empty divider (sample=%s)", async (hasSample) => {
    sales.enabled = undefined;
    if (!hasSample) matchMocks.getRecentlyReviewedMatchById.mockResolvedValue(null);
    render(await HomePage());
    expect(document.querySelector('a[href="/pricing"]')).toBeNull();
    if (!hasSample) {
      const section = screen.getByRole("heading", { name: "最近のレビュー" }).closest("section");
      expect(section?.querySelector(".gap-x-6.border-t")).toBeNull();
    }
  });

  it("uses the configured free sample match for homepage sample links", async () => {
    const { container } = render(await HomePage());

    expect(
      screen.getByText("今週の海外ラグビーを、見逃さず追う"),
    ).toBeInTheDocument();

    expect(authMocks.getUser).not.toHaveBeenCalled();
    expect(authMocks.getUserProfile).not.toHaveBeenCalled();

    const heading = container.querySelector("h1");
    expect(heading).toHaveTextContent("次の海外ラグビーを、日本時間で待つ。");
    expect(heading?.querySelectorAll("wbr")).toHaveLength(0);
    expect(heading?.querySelector("br")).not.toBeInTheDocument();
    expect(
      Array.from(container.querySelectorAll("div")).filter((element) =>
        element.classList.contains("max-w-[1536px]"),
      ),
    ).toHaveLength(2);

    const recentReviewHeading = screen.getByRole("heading", {
      name: "最近のレビュー",
    });
    expect(recentReviewHeading.parentElement?.querySelector("div")).toHaveClass(
      "grid-cols-1",
    );

    expect(matchMocks.getRecentlyReviewedMatchById).toHaveBeenCalledWith(
      PRIMARY_SAMPLE_MATCH_ID,
      "ja",
    );
    expect(
      matchMocks.getRecentlyReviewedCompetitionGroups,
    ).toHaveBeenCalledWith("ja");
    expect(
      matchMocks.getRecentlyReviewedCompetitionGroups,
    ).toHaveBeenCalledTimes(1);

    for (const link of screen.getAllByRole("link", {
      name: /無料サンプルを読む/,
    })) {
      expect(link).toHaveAttribute(
        "href",
        `/matches/${PRIMARY_SAMPLE_MATCH_ID}`,
      );
    }
    expect(
      screen.queryByText("Northampton 対 Gloucester"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("これは無料で読めるレビュー本文です。"),
    ).not.toBeInTheDocument();
    expect(
      container
        .querySelector('a[href="/matches/recent-review-not-sample"]')
        ?.closest('[data-review-size="lead"]'),
    ).toHaveAttribute("data-review-size", "lead");
    expect(
      screen.getByText("This recent review is not the free sample."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/この試合の核心|次の一文です/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("これからの試合の一覧"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("home_hero_sample_recap"),
    ).not.toBeInTheDocument();
    const heroLinks = screen.getAllByRole("link").slice(0, 3);
    expect(heroLinks[0]).toHaveTextContent("カレンダーに追加");
    expect(heroLinks[0]).toHaveAttribute("href", "/calendar#subscribe");
    expect(heroLinks[1]).toHaveTextContent("試合カレンダーを見る");
    expect(heroLinks[1]).toHaveAttribute("href", "/calendar");
    expect(heroLinks[2]).toHaveTextContent("Premium無料体験");
    expect(heroLinks[2]).toHaveAttribute("href", "/pricing");
  });

  it("renders the matchday board from current week matches", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["nations-championship"]);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      {
        endDate: "2026-11-29",
        matchCount: 36,
        name: "Nations Championship 2026",
        publishedContentCount: 12,
        publishedRecapCount: 2,
        season: "2026",
      },
    ]);
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation(
      (seasons) => seasons[0] ?? null,
    );
    focusMocks.selectCalendarFocusMatchId.mockReturnValue("japan-match");
    matchMocks.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        awayTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
        competition: {
          family: "nations-championship",
          id: "nations-championship-2026-id",
          name: "Nations Championship",
          season: "2026",
          slug: "nations-championship-2026",
        },
        hasPreview: true,
        homeTeam: { name: "Japan", shortCode: "JPN", slug: "japan" },
        id: "japan-match",
        kickoffAt: "2026-07-18T07:30:00.000Z",
      }),
      createCalendarMatch({ id: "quick-1" }),
      createCalendarMatch({ id: "quick-2" }),
      createCalendarMatch({ id: "quick-3" }),
      createCalendarMatch({ id: "quick-4" }),
    ]);
    matchMocks.getNextMatchForCompetition.mockResolvedValue(
      createCalendarMatch({
        awayTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
        competition: {
          family: "nations-championship",
          id: "nations-championship-2026-id",
          name: "Nations Championship",
          season: "2026",
          slug: "nations-championship-2026",
        },
        homeTeam: { name: "Japan", shortCode: "JPN", slug: "japan" },
        id: "nations-championship-next-match",
        kickoffAt: "2026-07-18T10:30:00.000Z",
      }),
    );

    render(await HomePage());

    expect(focusMocks.selectCalendarFocusMatchId).toHaveBeenCalled();
    expect(screen.getByLabelText("これからの試合の一覧")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("これからの試合の一覧")).getByRole("link", {
        name: /Japan[\s\S]*Ireland/,
      }),
    ).toHaveAttribute("href", "/matches/japan-match");
    expect(
      screen.getByRole("heading", { name: "これからの試合" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+月第\d+週/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "注目大会" }),
    ).toBeInTheDocument();
    expect(screen.getByText("プレビュー公開")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("これからの試合の一覧")).getAllByRole(
        "link",
      ),
    ).toHaveLength(4);
    expect(
      screen.getByLabelText("これからの試合の一覧").querySelector("ul"),
    ).toHaveClass("md:grid-cols-2");
    expect(
      document.querySelector('a[href="/c/nations-championship/2026"]'),
    ).toHaveTextContent("大会ページを見る →");
    expect(matchMocks.getNextMatchForCompetition).toHaveBeenCalledWith({
      family: "nations-championship",
      season: "2026",
    });
    expect(matchMocks.getNextUpcomingMatch).not.toHaveBeenCalled();
    const featuredCompetition = screen
      .getByText("ネーションズチャンピオンシップ 2026 を追う")
      .closest("aside");

    expect(featuredCompetition).toBeInTheDocument();
    if (!featuredCompetition) {
      throw new Error("Featured competition card was not rendered");
    }

    expect(
      within(featuredCompetition).getByText(
        "ネーションズチャンピオンシップ 2026 を追う",
      ),
    ).toBeInTheDocument();
    expect(
      within(featuredCompetition).getByText("2026-07-18 (土) 19:30 JST"),
    ).toBeInTheDocument();
    expect(
      within(featuredCompetition).getByText("Japan 対 Ireland"),
    ).toBeInTheDocument();
    expect(within(featuredCompetition).getByText("2本")).toBeInTheDocument();
    expect(within(featuredCompetition).getByText("1試合")).toBeInTheDocument();
    expect(
      screen.queryByText(/GSC|クリック|平均順位|表示回数/),
    ).not.toBeInTheDocument();
  });

  it("uses the automatically selected competition for the featured card and stats", async () => {
    featuredCompetitionMocks.getFeaturedCompetition.mockResolvedValue({
      description:
        "次戦はJapan 対 Australia（2026-08-08）。日程・結果・日本語レビューまでひとつのページで追えます。",
      family: "lipovitan-challenge-cup",
      headline: "リポビタンDチャレンジカップ 2026を追う",
      season: "2026",
    });
    competitionMocks.listFamilies.mockResolvedValue([
      "lipovitan-challenge-cup",
    ]);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      {
        endDate: "2026-08-08",
        matchCount: 1,
        name: "Lipovitan Challenge Cup",
        publishedContentCount: 0,
        season: "2026",
      },
    ]);
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation(
      (seasons) => seasons[0] ?? null,
    );
    matchMocks.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        competition: {
          family: "lipovitan-challenge-cup",
          id: "lipovitan-challenge-cup-2026-id",
          name: "Lipovitan Challenge Cup",
          season: "2026",
          slug: "lipovitan-challenge-cup-2026",
        },
        id: "japan-australia",
        kickoffAt: "2026-07-18T10:30:00.000Z",
      }),
    ]);

    render(await HomePage());

    expect(featuredCompetitionMocks.getFeaturedCompetition).toHaveBeenCalled();
    expect(matchMocks.getNextMatchForCompetition).toHaveBeenCalledWith({
      family: "lipovitan-challenge-cup",
      season: "2026",
    });
    expect(
      screen.getByRole("link", { name: "大会ページを見る →" }),
    ).toHaveAttribute("href", "/c/lipovitan-challenge-cup/2026");
    expect(
      screen.getByRole("heading", {
        name: "リポビタンDチャレンジカップ 2026を追う",
      }),
    ).toBeInTheDocument();
  });

  it("shows the fallback board with next-match heading and keeps alternate hero copy when the week is empty", async () => {
    matchMocks.getNextUpcomingMatch.mockResolvedValue(
      createCalendarMatch({
        awayTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
        competition: {
          family: "nations-championship",
          id: "nations-championship-2026-id",
          name: "Nations Championship",
          season: "2026",
          slug: "nations-championship-2026",
        },
        homeTeam: { name: "Japan", shortCode: "JPN", slug: "japan" },
        id: "next-match",
        kickoffAt: "2026-07-20T10:30:00.000Z",
      }),
    );

    render(await HomePage());

    expect(
      screen.getByRole("heading", {
        name: "次の海外ラグビーを、日本時間で待つ。",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "これからの試合" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("これからの試合の一覧")).getByRole("link"),
    ).toHaveAttribute("href", "/matches/next-match");
    expect(screen.queryByText("7月第3週")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("試合と結果")).not.toBeInTheDocument();
    expect(screen.getByText("次の試合まであと3日 07:30:00")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Japan 対 Ireland の試合ページ" }),
    ).toHaveAttribute("href", "/matches/next-match");
    expect(
      screen.getByRole("link", { name: "通知設定を開く" }),
    ).toHaveAttribute("href", "/?notifications=open");
    expect(matchMocks.getNextUpcomingMatch).toHaveBeenCalledTimes(1);
  });

  it("leads the hero with the focus match and the calendar subscription", async () => {
    matchMocks.getUpcomingMatches.mockResolvedValue([
      createCalendarMatch({ id: "first", kickoffAt: "2026-07-20T09:00:00.000Z" }),
      createCalendarMatch({ id: "second", kickoffAt: "2026-07-21T09:00:00.000Z" }),
    ]);
    const { container } = render(await HomePage());
    const hero = container.querySelector<HTMLElement>("section.tl-home-hero")!;

    expect(
      within(hero).getByRole("link", { name: /の試合ページ$/ }),
    ).toHaveAttribute("href", "/matches/first");
    expect(
      within(hero).getByRole("link", { name: /^ほかの試合/ }),
    ).toHaveAttribute("href", "/matches/second");
    expect(
      within(hero).getByRole("link", { name: "カレンダーに追加" }),
    ).toHaveAttribute("href", "/calendar#subscribe");
    expect(container.innerHTML).not.toContain("home-hero.jpg");
  });

  it("keeps the hero copy and buttons when no match is scheduled", async () => {
    const { container } = render(await HomePage());
    const hero = container.querySelector<HTMLElement>("section.tl-home-hero")!;

    expect(hero.querySelector("svg")).not.toBeInTheDocument();
    expect(
      within(hero).getByRole("link", { name: "カレンダーに追加" }),
    ).toBeInTheDocument();
    expect(
      within(hero).queryByRole("link", { name: "通知設定を開く" }),
    ).not.toBeInTheDocument();
  });

  it("reserves the introduction film with a 16:9 poster", async () => {
    render(await HomePage());
    const poster = screen.getByLabelText("Tryline の紹介動画");
    expect(poster.firstElementChild).toHaveClass("aspect-video");
    expect(poster.querySelector("video")).toHaveAttribute(
      "poster",
      "/videos/tryline-promo-poster.jpg",
    );
    expect(poster).toHaveTextContent("INTRODUCTION FILM");
    expect(poster).toHaveTextContent("サイトとアプリの紹介（音なし）");
  });

  it("uses weekly results in the ticker and excludes the duplicate group from accessibility and keyboard navigation", async () => {
    matchMocks.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        homeScore: 40,
        awayScore: 18,
        status: "finished",
        kickoffAt: "2026-07-16T09:00:00.000Z",
      }),
    ]);
    render(await HomePage());
    const ticker = screen.getByLabelText("試合と結果");
    expect(within(ticker).getByRole("link")).toHaveTextContent(
      "Home Team40–18タップして結果を見るAway Team",
    );
    const duplicate = ticker.querySelector('[aria-hidden="true"]')!;
    expect(duplicate).toHaveAttribute("inert");
    expect(duplicate.querySelector("a")).toHaveAttribute("tabindex", "-1");
    expect(duplicate).toHaveTextContent("40–18");
    expect(
      ticker.querySelectorAll('a[href="/matches/calendar-match"]'),
    ).toHaveLength(2);
  });

  it("renders only eight weekly ticker matches even when twenty are returned", async () => {
    const matches = Array.from({ length: 20 }, (_, index) =>
      createCalendarMatch({
        id: `ticker-${index}`,
        status: index < 10 ? "finished" : "scheduled",
        homeScore: index < 10 ? 40 : null,
        awayScore: index < 10 ? 18 : null,
        kickoffAt: new Date(Date.now() + (index - 9.5) * 3600000).toISOString(),
      }),
    );
    matchMocks.getMatchesInRange.mockResolvedValue(matches);
    render(await HomePage());
    const ticker = screen.getByLabelText("試合と結果");
    expect(
      within(ticker)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/matches/ticker-9",
      "/matches/ticker-8",
      "/matches/ticker-7",
      "/matches/ticker-6",
      "/matches/ticker-10",
      "/matches/ticker-11",
      "/matches/ticker-12",
      "/matches/ticker-13",
    ]);
    expect(ticker.querySelectorAll(".tl-duplicate a")).toHaveLength(8);
  });

  it("hides ticker and lead review scores for a user with spoiler guard enabled", async () => {
    writeSpoilerGuard(true);
    authClientMocks.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: [],
      isPremium: false,
      spoilerGuardEnabled: true,
      user: { id: "user-id" },
    });
    matchMocks.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        homeScore: 40,
        awayScore: 18,
        status: "finished",
        kickoffAt: "2026-07-16T09:00:00.000Z",
      }),
    ]);
    await act(async () => {
      render(await HomePage());
    });
    expect(within(screen.getByLabelText("試合と結果")).getAllByText("40–18")[0]).not.toBeVisible();
    expect(within(screen.getByLabelText("最新レビューのスコア")).getByText("24–21")).not.toBeVisible();
    expect(screen.getByLabelText("最新レビューのスコア")).toHaveTextContent(
      "タップして結果を見る",
    );
    fireEvent.click(
      within(screen.getByLabelText("試合と結果")).getByRole("button", {
        name: "タップして結果を見る",
      }),
    );
    expect(screen.getByLabelText("試合と結果")).toHaveTextContent("40–18");
    expect(within(screen.getByLabelText("最新レビューのスコア")).getByText("24–21")).not.toBeVisible();
  });

  it.each([0, 1, 2, 3, 5])(
    "renders %s recent review groups with one lead and smaller remaining reviews",
    async (count) => {
      const groups = Array.from({ length: count }, (_, index) => ({
        compact: [],
        competition: {
          family: "league-one",
          name: "League One",
          season: "2026-27",
          slug: `league-one-${index}`,
        },
        hero: {
          ...createCalendarMatch({
            id: `review-${index}`,
            homeScore: 40,
            awayScore: 18,
          }),
          recapGeneratedAt: "2026-07-06T06:30:00.000Z",
          recapExcerpt: "公開済みのレビュー",
        },
        latestReviewAt: "2026-07-06T06:30:00.000Z",
        poolName: null,
        round: 1,
        roundName: null,
      }));
      matchMocks.getRecentlyReviewedMatchById.mockResolvedValue(null);
      matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue(groups);
      const { container } = render(await HomePage());
      expect(
        container.querySelectorAll('[data-review-size="lead"]'),
      ).toHaveLength(count ? 1 : 0);
      expect(
        container.querySelectorAll('[data-review-size="minor"]'),
      ).toHaveLength(Math.max(0, Math.min(3, count) - 1));
      expect(
        screen.queryByRole("heading", { name: "最近のレビュー" }) !== null,
      ).toBe(count > 0);
      for (let index = 0; index < Math.min(3, count); index++) {
        expect(
          container.querySelector(`a[href="/matches/review-${index}"]`),
        ).toHaveTextContent("レビューを読む");
      }
    },
  );

  it("merges multiple competition groups into the lead and two small review cards", async () => {
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue([
      {
        compact: [
          {
            awayScore: 18,
            awayTeam: { name: "France", shortCode: "FRA", slug: "france" },
            competition: {
              family: "nations-championship",
              name: "Nations Championship",
              season: "2026",
              slug: "nations-championship-2026",
            },
            homeScore: 26,
            homeTeam: {
              name: "New Zealand",
              shortCode: "NZL",
              slug: "new-zealand",
            },
            id: "nz-france-compact",
            recapGeneratedAt: "2026-07-06T06:30:00.000Z",
            recapExcerpt: "compact",
          },
        ],
        competition: {
          family: "nations-championship",
          name: "Nations Championship",
          season: "2026",
          slug: "nations-championship-2026",
        },
        hero: {
          awayScore: 17,
          awayTeam: { name: "England", shortCode: "ENG", slug: "england" },
          competition: {
            family: "nations-championship",
            name: "Nations Championship",
            season: "2026",
            slug: "nations-championship-2026",
          },
          homeScore: 24,
          homeTeam: {
            name: "South Africa",
            shortCode: "RSA",
            slug: "south-africa",
          },
          id: "sa-england-hero",
          recapGeneratedAt: "2026-07-06T06:30:00.000Z",
          recapExcerpt: "hero",
        },
        latestReviewAt: "2026-07-06T06:30:00.000Z",
        poolName: null,
        round: 1,
        roundName: null,
      },
      {
        compact: [],
        competition: {
          family: "super-rugby-pacific",
          name: "Super Rugby Pacific",
          season: "2026",
          slug: "super-rugby-pacific-2026",
        },
        hero: {
          awayScore: 21,
          awayTeam: { name: "Chiefs", shortCode: "CHI", slug: "chiefs" },
          competition: {
            family: "super-rugby-pacific",
            name: "Super Rugby Pacific",
            season: "2026",
            slug: "super-rugby-pacific-2026",
          },
          homeScore: 31,
          homeTeam: {
            name: "Hurricanes",
            shortCode: "HUR",
            slug: "hurricanes",
          },
          id: "srp-hero",
          recapGeneratedAt: "2026-07-06T06:30:00.000Z",
          recapExcerpt: "srp",
        },
        latestReviewAt: "2026-07-05T06:30:00.000Z",
        poolName: null,
        round: 12,
        roundName: null,
      },
    ]);

    render(await HomePage());

    expect(
      screen.getByRole("link", { name: /South Africa[\s\S]*England/ }),
    ).toHaveAttribute("href", "/matches/sa-england-hero");
    expect(
      screen.getByRole("link", { name: /Hurricanes[\s\S]*Chiefs/ }),
    ).toHaveAttribute("href", "/matches/srp-hero");
    expect(
      screen.getByRole("link", { name: /New Zealand[\s\S]*France/ }),
    ).toHaveAttribute("href", "/matches/nz-france-compact");
    expect(
      screen.getByRole("link", { name: /South Africa[\s\S]*England/ })
        .parentElement,
    ).not.toHaveClass("xl:col-span-2");
    expect(
      screen.getByRole("link", { name: /Hurricanes[\s\S]*Chiefs/ })
        .parentElement,
    ).not.toHaveClass("xl:col-span-2");
    expect(standingMocks.getStandingsForCompetition).not.toHaveBeenCalled();
    expect(matchMocks.getNextMatchForCompetition).toHaveBeenCalledTimes(1);
  });

  it("shows a competition status pane with highlighted standings and the next match for one review group", async () => {
    standingMocks.getStandingsForCompetition.mockResolvedValue([
      createStanding(1, "Recent Home", "RH"),
      createStanding(2, "Table Team 2", "TT2"),
      createStanding(3, "Table Team 3", "TT3"),
      createStanding(4, "Table Team 4", "TT4"),
      createStanding(5, "Table Team 5", "TT5"),
      createStanding(6, "Recent Away", "RA"),
    ]);
    matchMocks.getNextMatchForCompetition.mockImplementation(
      ({ family }: { family: string }) =>
        Promise.resolve(
          family === "urc"
            ? createCalendarMatch({
                awayTeam: {
                  name: "Next Away",
                  shortCode: "NAW",
                  slug: "next-away",
                },
                homeTeam: {
                  name: "Next Home",
                  shortCode: "NHO",
                  slug: "next-home",
                },
                id: "urc-next-match",
              })
            : null,
        ),
    );

    render(await HomePage());

    const statusHeading = screen.getByRole("heading", {
      name: "大会の現在地",
    });
    const statusPane = statusHeading.closest("aside");

    expect(statusPane).toBeInTheDocument();
    if (!statusPane) {
      throw new Error("Competition status pane was not rendered");
    }

    expect(statusPane?.parentElement).toHaveClass("space-y-4");
    expect(
      within(statusPane).getByRole("heading", { name: "現在の順位" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByText("Recent Home")
        .find((element) => element.closest("tr"))
        ?.closest("tr"),
    ).toHaveClass("bg-[var(--color-accent-subtle)]");
    expect(
      screen
        .getAllByText("Recent Away")
        .find((element) => element.closest("tr"))
        ?.closest("tr"),
    ).toHaveClass("bg-[var(--color-accent-subtle)]");
    expect(
      within(statusPane).getByRole("link", {
        name: /Next Home[\s\S]*Next Away/,
      }),
    ).toHaveAttribute("href", "/matches/urc-next-match");
    expect(
      within(statusPane).getByRole("link", { name: "大会ページを見る →" }),
    ).toHaveAttribute("href", "/c/urc/2025-26");
    expect(standingMocks.getStandingsForCompetition).toHaveBeenCalledWith(
      "urc-2025-26",
    );
    expect(matchMocks.getNextMatchForCompetition).toHaveBeenCalledWith({
      family: "urc",
      season: "2025-26",
    });
  });

  it("keeps standings visible when the recent review competition has no next match", async () => {
    standingMocks.getStandingsForCompetition.mockResolvedValue([
      createStanding(1, "Recent Home", "RH"),
    ]);

    render(await HomePage());

    const statusHeading = screen.getByRole("heading", {
      name: "大会の現在地",
    });
    const statusPane = statusHeading.closest("aside");

    expect(statusPane).toBeInTheDocument();
    if (!statusPane) {
      throw new Error("Competition status pane was not rendered");
    }

    expect(
      within(statusPane).getByRole("heading", { name: "現在の順位" }),
    ).toBeInTheDocument();
    expect(within(statusPane).queryByText("次戦")).not.toBeInTheDocument();
  });

  it("falls back to the full-width review card when competition status data is unavailable", async () => {
    const { container } = render(await HomePage());

    expect(
      screen.queryByRole("heading", { name: "大会の現在地" }),
    ).not.toBeInTheDocument();
    expect(
      container
        .querySelector('a[href="/matches/recent-review-not-sample"]')
        ?.closest('[data-review-size="lead"]'),
    ).toHaveAttribute("data-review-size", "lead");
  });

  it("omits the review block when there are no recent reviews even if a sample exists", async () => {
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue([]);
    const { container } = render(await HomePage());
    expect(
      screen.queryByRole("heading", { name: "最近のレビュー" }),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector("[data-review-size]"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /無料サンプルを読む/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("今週の海外ラグビーを、見逃さず追う"),
    ).toBeInTheDocument();
  });

  it("keeps the RWC 2023 and 2027 destinations in the compact competition links", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["rwc", "six-nations"]);
    competitionMocks.listSeasonsByFamily.mockImplementation(
      (family: string) => {
        if (family === "rwc") {
          return Promise.resolve([
            {
              endDate: "2023-10-28",
              matchCount: 48,
              name: "Rugby World Cup 2023",
              season: "2023",
            },
          ]);
        }

        return Promise.resolve([
          {
            endDate: "2026-03-14",
            matchCount: 15,
            name: "Six Nations 2026",
            season: "2026",
          },
        ]);
      },
    );
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation(
      (seasons) => seasons[0] ?? null,
    );

    render(await HomePage());

    expect(
      screen.getByRole("link", {
        name: /ラグビーワールドカップ 2023 最新シーズン/,
      }),
    ).toHaveAttribute("href", "/c/rwc/2023");
    expect(
      document.querySelector('a[href="/c/rwc/2023"]')?.closest("ul"),
    ).toHaveClass("md:grid-cols-4");
    expect(
      document.querySelector('a[href="/c/six-nations/2026"]')?.closest("li"),
    ).toHaveClass("min-w-0");
    expect(
      screen.getByRole("link", {
        name: "ラグビーワールドカップ 2027",
      }),
    ).toHaveAttribute("href", "/c/rwc/2027");
    expect(
      screen.getAllByRole("link", {
        name: "ラグビーワールドカップ 2027",
      }),
    ).toHaveLength(1);
  });
  it("fills one weekly future fixture from upcoming data and puts the six sections in order", async () => {
    const weekly = createCalendarMatch({ id: "weekly-first" });
    matchMocks.getMatchesInRange.mockResolvedValue([weekly]);
    matchMocks.getUpcomingMatches.mockResolvedValue([
      weekly,
      ...[1, 2, 3, 4].map((index) =>
        createCalendarMatch({
          id: `upcoming-${index}`,
          kickoffAt: `2026-07-${20 + index}T09:00:00.000Z`,
        }),
      ),
    ]);
    const { container } = render(await HomePage());
    expect(container.querySelector("section.tl-home-hero")).toHaveClass(
      "overflow-clip",
    );
    expect(container.querySelector("section.tl-home-hero")).not.toHaveClass(
      "overflow-hidden",
    );
    const board = screen.getByLabelText("これからの試合の一覧");
    expect(
      within(board)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/matches/weekly-first",
      "/matches/upcoming-1",
      "/matches/upcoming-2",
      "/matches/upcoming-3",
    ]);
    expect(
      screen.queryByRole("heading", { name: "今後の試合" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "今週の全試合を見る →" }),
    ).toHaveAttribute("href", "/calendar");
    expect(matchMocks.getNextUpcomingMatch).not.toHaveBeenCalled();
    const sections = [
      ...container.querySelectorAll("h2, #newsletter-signup"),
    ].map((node) =>
      node.id === "newsletter-signup" ? "ニュースレター" : node.textContent,
    );
    expect(sections).toEqual([
      "これからの試合",
      "注目大会",
      "最近のレビュー",
      "ニュースレター",
      "大会から探す",
    ]);
    expect(screen.queryByText("試合後に聞けること")).not.toBeInTheDocument();
  });

  it("uses the same board heading without a week label when only upcoming fixtures are available", async () => {
    matchMocks.getUpcomingMatches.mockResolvedValue([
      createCalendarMatch({
        id: "upcoming-only",
        kickoffAt: "2026-07-21T09:00:00.000Z",
      }),
    ]);
    render(await HomePage());
    expect(
      screen.getByRole("heading", { name: "これからの試合" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("7月第3週")).not.toBeInTheDocument();
    expect(
      within(screen.getByLabelText("これからの試合の一覧")).getByRole("link"),
    ).toHaveAttribute("href", "/matches/upcoming-only");
    expect(matchMocks.getNextUpcomingMatch).not.toHaveBeenCalled();
  });

  it("fills the board with finished results without fetching the fallback and hides results independently", async () => {
    writeSpoilerGuard(true);
    authClientMocks.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: [],
      isPremium: false,
      spoilerGuardEnabled: true,
      user: { id: "user-id" },
    });
    matchMocks.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        id: "finished-board",
        status: "finished",
        kickoffAt: "2026-07-16T09:00:00.000Z",
        homeScore: 40,
        awayScore: 18,
        hasRecap: true,
      }),
    ]);
    await act(async () => {
      render(await HomePage());
    });
    const board = screen.getByLabelText("これからの試合の一覧");
    expect(within(board).getByText("40–18")).not.toBeVisible();
    expect(
      screen.getByRole("heading", { name: "これからの試合" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+月第\d+週/)).not.toBeInTheDocument();
    expect(within(screen.getByLabelText("最新レビューのスコア")).getByText("24–21")).not.toBeVisible();
    fireEvent.click(
      within(board).getByRole("button", { name: "タップして結果を見る" }),
    );
    expect(board).toHaveTextContent("40–18");
    expect(within(screen.getByLabelText("最新レビューのスコア")).getByText("24–21")).not.toBeVisible();
    expect(matchMocks.getNextUpcomingMatch).not.toHaveBeenCalled();
  });

  it("omits the board when the fallback is also unavailable", async () => {
    render(await HomePage());
    expect(
      screen.queryByRole("heading", { name: "これからの試合" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("これからの試合の一覧"),
    ).not.toBeInTheDocument();
    expect(matchMocks.getNextUpcomingMatch).toHaveBeenCalledTimes(1);
  });

  it("omits only the sample link when the sample is unavailable", async () => {
    matchMocks.getRecentlyReviewedMatchById.mockResolvedValue(null);
    render(await HomePage());
    expect(
      screen.getByRole("heading", { name: "最近のレビュー" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "無料サンプルを読む →" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "他のレビューも 7 日間無料で読む" }),
    ).toHaveAttribute("href", "/pricing");
  });

  it("excludes retired families from homepage competition links", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["top-14", "premiership", "urc", "league-one"]);
    matchMocks.getRecentlyReviewedFamilies.mockResolvedValue([]);
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue([]);
    competitionMocks.listSeasonsByFamily.mockImplementation(async (family: string) => [
      { name: family, season: "2026-27", matchCount: 10 },
    ]);
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation((seasons) => seasons[0] ?? null);
    const { container } = render(await HomePage());
    for (const family of ["top-14", "premiership", "urc"]) {
      expect(container.querySelector(`a[href^="/c/${family}"]`)).not.toBeInTheDocument();
    }
    expect(container.querySelector('a[href^="/c/league-one"]')).toBeInTheDocument();
  });

  it("keeps all competition destinations, including reviews excluded from the three cards, and deduplicates the bottom list", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["urc", "rwc"]);
    competitionMocks.listSeasonsByFamily.mockImplementation((family: string) =>
      Promise.resolve([
        {
          name: family,
          season: family === "rwc" ? "2023" : "2025-26",
          matchCount: 10,
        },
      ]),
    );
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation(
      (seasons) => seasons[0] ?? null,
    );
    matchMocks.getRecentlyReviewedFamilies.mockResolvedValue([
      { family: "urc", competitionSeason: "2025-26" },
      { family: "pnc", competitionSeason: "2026" },
    ]);
    const groups = ["urc", "league-one", "premiership", "super-rugby-pacific"].map(
      (family, index) => ({
        compact: [],
        competition: {
          family,
          name: family,
          season: "2025-26",
          slug: `${family}-2025-26`,
        },
        hero: {
          ...createCalendarMatch({ id: `review-${family}` }),
          recapGeneratedAt: `2026-07-${16 - index}T09:00:00.000Z`,
          recapExcerpt: "短い第一文。第二文。",
        },
        latestReviewAt: `2026-07-${16 - index}T09:00:00.000Z`,
        poolName: null,
        round: 1,
        roundName: null,
      }),
    );
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue(groups);
    const { container } = render(await HomePage());
    const list = screen
      .getByRole("heading", { name: "大会から探す" })
      .closest("section")!;
    const links = within(list)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(new Set(links)).toEqual(
      new Set([
        "/c/urc/2025-26",
        "/c/rwc/2023",
        "/c/rwc/2027",
        "/c/pnc/2026",
        "/c/league-one/2025-26",
        "/c/premiership/2025-26",
        "/c/super-rugby-pacific/2025-26",
      ]),
    );
    expect(links).toHaveLength(new Set(links).size);
    expect(
      container.querySelector('a[href="/matches/review-super-rugby-pacific"]'),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("[data-review-size]")).toHaveLength(3);
    expect(
      screen.queryByRole("heading", { name: "最近レビューのある大会" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "大会アーカイブ" }),
    ).not.toBeInTheDocument();
  });
});
