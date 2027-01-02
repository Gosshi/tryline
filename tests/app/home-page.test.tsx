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
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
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
}));

const teamMocks = vi.hoisted(() => ({
  listAllTeams: vi.fn(),
}));

const focusMocks = vi.hoisted(() => ({
  selectCalendarFocusMatchId: vi.fn(),
}));

const matchMocks = vi.hoisted(() => ({
  getFavoriteTeamMatches: vi.fn(),
  getMatchesInRange: vi.fn(),
  getNextMatchForCompetition: vi.fn(),
  getNextMatchForTeamSlug: vi.fn(),
  getNextUpcomingMatch: vi.fn(),
  getRecentlyReviewedCompetitionGroups: vi.fn(),
  getUpcomingMatches: vi.fn(),
}));

const spoilerGuardMocks = vi.hoisted(() => ({
  getSpoilerGuardEnabledForUser: vi.fn(),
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
}));

vi.mock("@/lib/db/queries/teams", () => teamMocks);

vi.mock("@/lib/format/calendar-focus", () => ({
  selectCalendarFocusMatchId: focusMocks.selectCalendarFocusMatchId,
}));

vi.mock("@/lib/db/queries/match-events", () => ({
  getScoringEventsForMatches: vi.fn(async () => ({})),
}));
vi.mock("@/lib/db/queries/matches", () => ({
  getFavoriteTeamMatches: matchMocks.getFavoriteTeamMatches,
  getMatchesInRange: matchMocks.getMatchesInRange,
  getNextMatchForCompetition: matchMocks.getNextMatchForCompetition,
  getNextMatchForTeamSlug: matchMocks.getNextMatchForTeamSlug,
  getNextUpcomingMatch: matchMocks.getNextUpcomingMatch,
  getRecentlyReviewedCompetitionGroups:
    matchMocks.getRecentlyReviewedCompetitionGroups,
  getUpcomingMatches: matchMocks.getUpcomingMatches,
}));

vi.mock("@/lib/db/queries/spoiler-guard", () => spoilerGuardMocks);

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
                  (await competitionMocks.listSeasonsByFamily(family)).map(
                    (season: object) => ({ family, ...season }),
                  ),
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
    teamMocks.listAllTeams.mockResolvedValue([]);
    focusMocks.selectCalendarFocusMatchId.mockReturnValue(null);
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
          id: "recent-review",
          kickoffAt: "2026-07-05T09:00:00.000Z",
          kickoffTimeTbd: false,
          poolName: null,
          recapGeneratedAt: "2026-07-06T06:30:00.000Z",
          round: 1,
          roundName: null,
          status: "finished",
          venue: null,
          recapExcerpt:
            "この試合の核心 最近の一文です。次の一文です。",
        },
        latestReviewAt: "2026-07-06T06:30:00.000Z",
        poolName: null,
        round: 1,
        roundName: null,
      },
    ]);
    matchMocks.getMatchesInRange.mockResolvedValue([]);
    matchMocks.getNextMatchForCompetition.mockResolvedValue(null);
    matchMocks.getNextMatchForTeamSlug.mockResolvedValue(null);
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

  it("keeps the RWC 2023 and 2027 destinations and folds finished competitions", async () => {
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

    const finished = screen.getByText("終わった大会を見る").closest("details")!;
    expect(
      within(finished)
        .getAllByRole("link", { hidden: true })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/c/rwc/2023", "/c/six-nations/2026", "/c/urc/2025-26"]);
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
  it("excludes retired families from homepage competition links", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["top-14", "premiership", "urc", "league-one"]);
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

  it("keeps all competition destinations, including reviews not shown as cards, and deduplicates the bottom list", async () => {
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
    const groups = ["urc", "league-one", "premiership", "super-rugby-pacific", "pnc"].map(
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
      .getAllByRole("link", { hidden: true })
      .map((link) => link.getAttribute("href"));
    expect(new Set(links)).toEqual(
      new Set([
        "/c/urc/2025-26",
        "/c/rwc/2023",
        "/c/rwc/2027",
        "/c/league-one/2025-26",
        "/c/premiership/2025-26",
        "/c/super-rugby-pacific/2025-26",
        "/c/pnc/2025-26",
      ]),
    );
    expect(links).toHaveLength(new Set(links).size);
    expect(
      container.querySelector('a[href="/matches/review-pnc"]'),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll('a[href^="/matches/review-"]')).toHaveLength(4);
  });

  it("shows the focus match once and the next four matches as bands", async () => {
    const week = createCalendarMatch({ id: "week" });
    matchMocks.getMatchesInRange.mockResolvedValue([week]);
    matchMocks.getUpcomingMatches.mockResolvedValue([
      week,
      ...[1, 2, 3, 4, 5].map((index) =>
        createCalendarMatch({
          id: `upcoming-${index}`,
          kickoffAt: `2026-07-${20 + index}T09:00:00.000Z`,
        }),
      ),
    ]);
    const { container } = render(await HomePage());
    const hero = container.querySelector<HTMLElement>("section.tl-home-hero")!;
    expect(
      within(hero).getByRole("link", { name: /の試合ページ$/ }),
    ).toHaveAttribute("href", "/matches/week");
    expect(
      within(hero).getByRole("link", { name: "カレンダーに追加" }),
    ).toHaveAttribute("href", "/calendar#subscribe");

    const next = screen
      .getByRole("heading", { name: "このあとの試合" })
      .closest("section")!;
    expect(
      within(next)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/matches/upcoming-1",
      "/matches/upcoming-2",
      "/matches/upcoming-3",
      "/matches/upcoming-4",
      "/calendar",
    ]);
    expect(
      [...container.querySelectorAll("h2")].map((node) => node.textContent),
    ).toEqual([
      "このあとの試合",
      "最近のレビュー",
      "週に1回、まとめて届く",
      "大会から探す",
    ]);
    expect(matchMocks.getNextUpcomingMatch).not.toHaveBeenCalled();
  });

  it("links to the round when every following match belongs to it", async () => {
    matchMocks.getUpcomingMatches.mockResolvedValue(
      [1, 2, 3].map((index) =>
        createCalendarMatch({
          id: `round-${index}`,
          kickoffAt: `2026-07-${20 + index}T09:00:00.000Z`,
          round: 4,
        }),
      ),
    );
    render(await HomePage());
    expect(
      screen.getByRole("link", { name: "第4節の全試合を見る" }),
    ).toHaveAttribute("href", "/c/six-nations/2026/round/4");
  });

  it("falls back to the single next match when nothing is scheduled this week", async () => {
    matchMocks.getNextUpcomingMatch.mockResolvedValue(
      createCalendarMatch({
        id: "next-match",
        kickoffAt: "2026-07-20T10:30:00.000Z",
      }),
    );
    render(await HomePage());
    expect(
      screen.getByRole("link", { name: "Home Team 対 Away Team の試合ページ" }),
    ).toHaveAttribute("href", "/matches/next-match");
    expect(screen.getByText("次の試合まであと3日 07:30:00")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "このあとの試合" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "通知設定を開く" }),
    ).toHaveAttribute("href", "/?notifications=open");
  });

  it("captions each review with the result and hides it with the score", async () => {
    writeSpoilerGuard(true);
    render(await HomePage());
    const reviews = screen
      .getByRole("heading", { name: "最近のレビュー" })
      .closest("section")!;
    expect(
      reviews.querySelector('a[href="/matches/recent-review"]'),
    ).toBeInTheDocument();
    const caption = within(reviews).getByText(/3点差で勝利/);
    expect(caption).toHaveAttribute("data-spoiler-outcome");
    expect(caption).not.toBeVisible();
    act(() => {
      writeSpoilerGuard(false);
    });
    expect(caption).toBeVisible();
  });

  it("omits the review section when there are no reviews", async () => {
    matchMocks.getRecentlyReviewedCompetitionGroups.mockResolvedValue([]);
    render(await HomePage());
    expect(
      screen.queryByRole("heading", { name: "最近のレビュー" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the pricing link only while sales are open", async () => {
    const { rerender } = render(await HomePage());
    expect(
      screen.getByRole("link", { name: "他のレビューも 7 日間無料で読む" }),
    ).toHaveAttribute("href", "/pricing");
    sales.enabled = undefined;
    rerender(await HomePage());
    expect(document.querySelector('a[href="/pricing"]')).toBeNull();
  });

  it("counts down to the next two competitions, using Japan's first match when it is theirs", async () => {
    const season = (family: string, name: string, startDate: string) => ({
      endDate: null,
      family,
      matchCount: 10,
      name,
      season: "2027",
      slug: `${family}-2027`,
      startDate,
    });
    competitionMocks.listFamilies.mockResolvedValue([
      "rwc",
      "six-nations",
      "pnc",
      "league-one",
    ]);
    competitionMocks.listSeasonsByFamily.mockImplementation(
      async (family: string) => [
        {
          "league-one": season("league-one", "League One", "2026-05-01"),
          pnc: season("pnc", "Pacific Nations Cup", "2027-11-20"),
          rwc: season("rwc", "Rugby World Cup", "2026-10-01"),
          "six-nations": season("six-nations", "Six Nations", "2026-08-01"),
        }[family],
      ],
    );
    competitionMocks.selectLatestSeasonWithMatches.mockImplementation(
      (seasons) => seasons[0] ?? null,
    );
    matchMocks.getNextMatchForTeamSlug.mockResolvedValue(
      createCalendarMatch({
        competition: { family: "rwc", slug: "rwc-2027" },
        id: "japan-first",
        kickoffAt: "2026-10-03T01:15:00.000Z",
      }),
    );
    matchMocks.getNextMatchForCompetition.mockResolvedValue(
      createCalendarMatch({ id: "opener", kickoffAt: "2026-08-01T09:00:00.000Z" }),
    );
    render(await HomePage());
    const cards = within(
      screen.getByRole("heading", { name: "開幕を待つ大会" }).closest("section")!,
    ).getAllByRole("link");
    expect(cards.map((card) => card.getAttribute("href"))).toEqual([
      "/c/six-nations/2027",
      "/c/rwc/2027",
    ]);
    expect(cards[0]).toHaveTextContent("15日後に開幕");
    expect(cards[1]).toHaveTextContent("78日後に日本の初戦");
    expect(matchMocks.getNextMatchForCompetition).toHaveBeenCalledTimes(1);
  });
});
