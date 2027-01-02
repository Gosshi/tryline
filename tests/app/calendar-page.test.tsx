// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CalendarMatch } from "@/lib/db/queries/matches";

const matchQueryMock = vi.hoisted(() => ({
  getMatchesInRange: vi.fn(),
  getNextUpcomingMatch: vi.fn(),
}));
const standingsQueryMock = vi.hoisted(() => ({
  getStandingPositionLookupForCompetitions: vi.fn(),
}));
const competitionQueryMock = vi.hoisted(() => ({
  listCompetitionScheduleCoverage: vi.fn(),
}));
const broadcastMock = vi.hoisted(() => ({
  getMatchBroadcastsForMatches: vi.fn(),
}));
const authMock = vi.hoisted(() => ({
  getUser: vi.fn(),
}));
const spoilerGuardMock = vi.hoisted(() => ({
  getSpoilerGuardEnabledForUser: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => authMock);
vi.mock("@/lib/db/queries/competitions", () => competitionQueryMock);
vi.mock("@/lib/db/queries/match-broadcasts", () => broadcastMock);
vi.mock("@/lib/db/queries/matches", () => matchQueryMock);
vi.mock("@/lib/db/queries/spoiler-guard", () => spoilerGuardMock);
vi.mock("@/lib/db/queries/standings", () => standingsQueryMock);
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function createCalendarMatch(
  overrides: Partial<CalendarMatch> = {},
): CalendarMatch {
  return {
    awayScore: null,
    awayTeam: {
      id: "away-id",
      name: "France",
      nameJa: "フランス",
      shortCode: "FRA",
      slug: "france",
      worldRanking: 4,
    },
    competition: {
      family: "nations-championship",
      id: "competition-id",
      name: "Nations Championship",
      nameJa: null,
      season: "2026",
      slug: "nations-championship-2026",
    },
    hasBroadcasts: false,
    hasPreview: true,
    hasRecap: false,
    homeScore: null,
    homeTeam: {
      id: "home-id",
      name: "Japan",
      nameJa: "日本",
      shortCode: "JPN",
      slug: "japan",
      worldRanking: 12,
    },
    id: "match-1",
    kickoffAt: "2026-07-18T10:00:00.000Z",
    kickoffTimeTbd: false,
    poolName: null,
    round: 1,
    roundName: "Round 1",
    status: "scheduled",
    venue: "National Stadium",
    ...overrides,
  };
}

describe("/calendar page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-08T03:00:00.000Z"));
    matchQueryMock.getMatchesInRange.mockResolvedValue([]);
    matchQueryMock.getNextUpcomingMatch.mockResolvedValue(null);
    broadcastMock.getMatchBroadcastsForMatches.mockResolvedValue(new Map());
    authMock.getUser.mockResolvedValue(null);
    spoilerGuardMock.getSpoilerGuardEnabledForUser.mockResolvedValue(false);
    standingsQueryMock.getStandingPositionLookupForCompetitions.mockResolvedValue(
      new Map(),
    );
    competitionQueryMock.listCompetitionScheduleCoverage.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("has canonical metadata and noindex for week query pages", async () => {
    const { generateMetadata } = await import("@/app/calendar/page");

    await expect(generateMetadata({})).resolves.toMatchObject({
      alternates: { canonical: "https://www.trylinerugby.com/calendar" },
      openGraph: {
        images: [
          {
            height: 630,
            url: "/api/og?type=calendar&week_label=7%E6%9C%886%E6%97%A5+-+12%E6%97%A5+JST&match_count=0&competition_count=0",
            width: 1200,
          },
        ],
      },
      title:
        "今週のラグビー日程・放送予定｜日本代表・リーグワン・海外（日本時間）",
    });
    await expect(
      generateMetadata({
        searchParams: Promise.resolve({ week: "2026-07-13" }),
      }),
    ).resolves.toMatchObject({
      alternates: { canonical: "https://www.trylinerugby.com/calendar" },
      openGraph: {
        images: [
          {
            url: "/api/og?type=calendar&week_label=7%E6%9C%8813%E6%97%A5+-+19%E6%97%A5+JST&match_count=0&competition_count=0",
          },
        ],
      },
      robots: { follow: true, index: false },
    });
  });

  it("adds match and competition counts plus focus match to calendar metadata", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValueOnce([
      createCalendarMatch(),
      createCalendarMatch({
        competition: {
          family: "six-nations",
          id: "six-nations-id",
          name: "Six Nations",
          nameJa: null,
          season: "2027",
          slug: "six-nations-2027",
        },
        homeTeam: {
          id: "ireland-id",
          name: "Ireland",
          nameJa: "アイルランド",
          shortCode: "IRE",
          slug: "ireland",
          worldRanking: 2,
        },
        id: "match-2",
      }),
    ]);
    const { generateMetadata } = await import("@/app/calendar/page");

    await expect(
      generateMetadata({
        searchParams: Promise.resolve({ week: "2026-07-13" }),
      }),
    ).resolves.toMatchObject({
      openGraph: {
        images: [
          {
            url: "/api/og?type=calendar&week_label=7%E6%9C%8813%E6%97%A5+-+19%E6%97%A5+JST&match_count=2&competition_count=2&focus_home=Japan&focus_away=France&focus_competition=%E3%83%8D%E3%83%BC%E3%82%B7%E3%83%A7%E3%83%B3%E3%82%BA%E3%83%81%E3%83%A3%E3%83%B3%E3%83%94%E3%82%AA%E3%83%B3%E3%82%B7%E3%83%83%E3%83%97+2026&focus_kickoff=2026-07-18T10%3A00%3A00.000Z",
          },
        ],
      },
    });
    expect(
      standingsQueryMock.getStandingPositionLookupForCompetitions,
    ).toHaveBeenCalledWith(["competition-id", "six-nations-id"]);
  });

  it("renders the current weekly schedule empty state", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(
      screen.getByRole("heading", { level: 1, name: "今週の試合" }),
    ).toBeInTheDocument();
    expect(screen.getByText("7/6 – 7/12")).toBeInTheDocument();
    expect(matchQueryMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-07-05T15:00:00.000Z",
      "2026-07-12T15:00:00.000Z",
    );
    expect(screen.getByRole("link", { name: "← 前の週" })).toHaveAttribute(
      "href",
      "/calendar?week=2026-06-29",
    );
    expect(
      screen.queryByRole("link", { name: "今週へ" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "iPhone・Mac" })).toHaveAttribute(
      "href",
      "webcal://www.trylinerugby.com/api/calendar/team-japan.ics",
    );
    expect(
      screen.getByRole("link", { name: "カレンダーに追加" }),
    ).toHaveAttribute("href", "#subscribe");
    expect(document.getElementById("subscribe")).not.toBeNull();
    expect(
      screen.getByText("今週の海外ラグビーを、見逃さず追う"),
    ).toBeInTheDocument();
    expect(screen.getByText("試合開始前に通知します")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "iOSアプリで通知を受け取る" }),
    ).toHaveAttribute(
      "href",
      "https://apps.apple.com/jp/app/id6791587357?ct=calendar",
    );
    expect(
      screen.getByRole("button", { name: "無料で今週のまとめを受け取る" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("大会別に見る")).not.toBeInTheDocument();
    expect(screen.getByText(/今週は試合がありません/)).toBeInTheDocument();
  });

  it("keeps the current message on an empty week without an upcoming match", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(
      screen.getByText(/大会ページから過去シーズンの試合を確認できます/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/次の試合/)).not.toBeInTheDocument();
  });

  it("points an empty week to the next match and its week", async () => {
    matchQueryMock.getNextUpcomingMatch.mockResolvedValue(
      createCalendarMatch({ id: "next-match" }),
    );
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(screen.getByText("今週は試合がありません。")).toBeInTheDocument();
    expect(screen.getByText("次は7月18日(土)です。")).toBeInTheDocument();
    expect(screen.getByText("19:00")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "日本 対 フランス の試合ページ" }),
    ).toHaveAttribute("href", "/matches/next-match");
    expect(
      screen.getByRole("link", { name: "来週の試合を見る →" }),
    ).toHaveAttribute("href", "/calendar?week=2026-07-13");
  });

  it("does not present a provisional kickoff time on an empty week", async () => {
    matchQueryMock.getNextUpcomingMatch.mockResolvedValue(
      createCalendarMatch({ kickoffTimeTbd: true }),
    );
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(screen.getByText("時刻未定")).toBeInTheDocument();
    expect(screen.queryByText(/19:00/)).not.toBeInTheDocument();
  });

  it.each([
    { kickoffAt: "2026-09-05T10:00:00.000Z", linked: true },
    { kickoffAt: "2026-09-12T10:00:00.000Z", linked: false },
  ])(
    "links the week of the next match only within the calendar range ($kickoffAt)",
    async ({ kickoffAt, linked }) => {
      matchQueryMock.getNextUpcomingMatch.mockResolvedValue(
        createCalendarMatch({ kickoffAt }),
      );
      const { default: CalendarPage } = await import("@/app/calendar/page");

      render(await CalendarPage({}));

      expect(
        screen.getByRole("link", { name: "日本 対 フランス の試合ページ" }),
      ).toBeInTheDocument();
      expect(
        screen.queryAllByRole("link", { name: /の試合を見る →$/ }),
      ).toHaveLength(linked ? 1 : 0);
    },
  );

  it("does not query the next match when the week has matches", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([createCalendarMatch()]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(matchQueryMock.getNextUpcomingMatch).not.toHaveBeenCalled();
    expect(screen.queryByText(/次の試合/)).not.toBeInTheDocument();
  });

  it("places the calendar subscription after the weekly schedule", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    const schedule = screen.getByText(/今週は試合がありません/);
    const calendarSubscription = screen.getByRole("heading", {
      name: "試合を自分のカレンダーに入れる",
    });

    expect(
      schedule.compareDocumentPosition(calendarSubscription) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("keeps scores in SSR independently of notification settings with one match link", async () => {
    authMock.getUser.mockResolvedValue({ id: "signed-in-user" });
    spoilerGuardMock.getSpoilerGuardEnabledForUser.mockResolvedValue(true);
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        kickoffAt: "2026-07-07T10:00:00.000Z",
        id: "finished-match",
        homeScore: 24,
        awayScore: 19,
        status: "finished",
      }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");
    const html = renderToStaticMarkup(await CalendarPage({}));
    expect(
      spoilerGuardMock.getSpoilerGuardEnabledForUser,
    ).not.toHaveBeenCalled();
    expect(html).toContain("日本 24 - 19 フランス");
    expect(html.match(/href="\/matches\/finished-match"/g)).toHaveLength(1);
    expect(html).toContain("data-spoiler-reveal");
    expect(html).toContain("National Stadium");
  });

  it("uses a valid monday week query", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(
      await CalendarPage({
        searchParams: Promise.resolve({ week: "2026-07-13" }),
      }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "来週の試合" }),
    ).toBeInTheDocument();
    expect(matchQueryMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-07-12T15:00:00.000Z",
      "2026-07-19T15:00:00.000Z",
    );
  });

  it("lists only the competitions that have matches in the selected week", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch(),
      createCalendarMatch({ id: "match-duplicate" }),
      createCalendarMatch({
        competition: {
          family: "six-nations",
          id: "six-nations-id",
          name: "Six Nations",
          nameJa: null,
          season: "2027",
          slug: "six-nations-2027",
        },
        id: "match-2",
      }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    const competitionList = screen.getByText("大会別に見る").parentElement;

    expect(competitionList).toBeInTheDocument();
    expect(
      within(competitionList!).getAllByRole("link", {
        name: "ネーションズチャンピオンシップ 2026",
      }),
    ).toHaveLength(1);
    expect(
      within(competitionList!).getByRole("link", {
        name: "シックスネイションズ 2027",
      }),
    ).toHaveAttribute("href", "/c/six-nations/2027");
  });

  it("shows an incomplete competition only when it has no fixture in the selected week", async () => {
    competitionQueryMock.listCompetitionScheduleCoverage.mockResolvedValue([
      {
        family: "league-one",
        ingestedRoundCount: 2,
        missingFixtures: null,
        missingRounds: 24,
        name: "League One",
        nameJa: null,
        season: "2026-27",
        slug: "league-one-2026-27",
        totalRounds: 26,
      },
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(screen.getByLabelText("日程掲載状況")).toHaveTextContent(
      "ジャパンラグビー リーグワン 2026-27",
    );
  });

  it("does not show an incomplete competition when it has a fixture in the selected week", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        competition: {
          family: "league-one",
          id: "league-one-id",
          name: "League One",
          nameJa: null,
          season: "2026-27",
          slug: "league-one-2026-27",
        },
      }),
    ]);
    competitionQueryMock.listCompetitionScheduleCoverage.mockResolvedValue([
      {
        family: "league-one",
        ingestedRoundCount: 2,
        missingFixtures: null,
        missingRounds: 24,
        name: "League One",
        nameJa: null,
        season: "2026-27",
        slug: "league-one-2026-27",
        totalRounds: 26,
      },
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(screen.queryByLabelText("日程掲載状況")).not.toBeInTheDocument();
  });

  it("falls back to current week for invalid week queries", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(
      await CalendarPage({
        searchParams: Promise.resolve({ week: "2026-07-14" }),
      }),
    );

    expect(screen.getByText("7/6 – 7/12")).toBeInTheDocument();
    expect(matchQueryMock.getMatchesInRange).toHaveBeenCalledWith(
      "2026-07-05T15:00:00.000Z",
      "2026-07-12T15:00:00.000Z",
    );
  });

  const sixNations = {
    family: "six-nations",
    id: "six-nations-id",
    name: "Six Nations",
    nameJa: null,
    season: "2026",
    slug: "six-nations-2026",
  };

  function service(serviceName: string) {
    return { displayOrder: 0, serviceName };
  }

  it("marks match days on the strip and features the focus match once", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ kickoffAt: "2026-07-11T10:00:00.000Z" }),
      createCalendarMatch({
        awayTeam: { name: "Wales", shortCode: "WAL", slug: "wales" },
        homeTeam: { name: "Italy", shortCode: "ITA", slug: "italy" },
        id: "late",
        kickoffAt: "2026-07-11T16:40:00.000Z",
      }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    const strip = screen.getByRole("list", { name: "1週間の試合" });
    expect(within(strip).getAllByRole("listitem")).toHaveLength(7);
    expect(
      within(strip).getByRole("link", { name: "7/11 土曜日 1試合" }),
    ).toHaveAttribute("href", "#day-2026-07-11");
    expect(document.getElementById("day-2026-07-11")).not.toBeNull();
    expect(screen.getAllByText("注目の試合")).toHaveLength(1);
    // 日曜 01:40 の試合
    expect(screen.getByText("01:40").parentElement).toHaveTextContent(
      "土曜の深夜",
    );
    expect(screen.getByText("ウェールズ")).toBeInTheDocument();
  });

  it("does not feature a focus match that already kicked off", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ kickoffAt: "2026-07-07T10:00:00.000Z" }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(screen.queryByText("注目の試合")).not.toBeInTheDocument();
  });

  it("features the next match once the focus match has been played", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({
        awayScore: 19,
        homeScore: 24,
        kickoffAt: "2026-07-07T10:00:00.000Z",
        status: "finished",
      }),
      createCalendarMatch({
        awayTeam: { name: "Wales", shortCode: "WAL", slug: "wales" },
        homeTeam: { name: "Italy", shortCode: "ITA", slug: "italy" },
        id: "upcoming",
        kickoffAt: "2026-07-11T10:00:00.000Z",
      }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(
      screen.getByRole("link", { name: "イタリア 対 ウェールズ の試合ページ" }),
    ).toHaveAttribute("href", "/matches/upcoming");
  });

  it("filters the strip and the list when competitions overlap", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ kickoffAt: "2026-07-10T10:00:00.000Z" }),
      createCalendarMatch({
        competition: sixNations,
        id: "six",
        kickoffAt: "2026-07-11T10:00:00.000Z",
      }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));
    fireEvent.click(
      screen.getByRole("button", { name: "シックスネイションズ" }),
    );

    expect(document.querySelector('a[href="/matches/six"]')).not.toBeNull();
    expect(document.querySelector('a[href="/matches/match-1"]')).toBeNull();
    expect(screen.queryByRole("link", { name: /7\/10/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "すべて" }));
    expect(document.querySelector('a[href="/matches/match-1"]')).not.toBeNull();
  });

  it("sums up shared broadcasters and names them per match when they differ", async () => {
    matchQueryMock.getMatchesInRange.mockResolvedValue([
      createCalendarMatch({ id: "a" }),
      createCalendarMatch({ id: "b" }),
    ]);
    const { default: CalendarPage } = await import("@/app/calendar/page");

    broadcastMock.getMatchBroadcastsForMatches.mockResolvedValue(
      new Map([
        ["a", [service("DAZN")]],
        ["b", [service("DAZN")]],
      ]),
    );
    const week = { searchParams: Promise.resolve({ week: "2026-07-13" }) };
    render(await CalendarPage(week));
    expect(
      screen.getByText("放送・配信はどの試合も DAZN です。"),
    ).toBeInTheDocument();
    cleanup();

    broadcastMock.getMatchBroadcastsForMatches.mockResolvedValue(
      new Map([["b", [service("WOWOW")]]]),
    );
    render(await CalendarPage(week));
    expect(screen.queryByText(/放送・配信は/)).not.toBeInTheDocument();
    expect(screen.getByText("WOWOW")).toBeInTheDocument();
  });

  it("keeps the schedule when broadcasters cannot be loaded", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    matchQueryMock.getMatchesInRange.mockResolvedValue([createCalendarMatch()]);
    broadcastMock.getMatchBroadcastsForMatches.mockRejectedValue(
      new Error("db"),
    );
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(await CalendarPage({}));

    expect(error).toHaveBeenCalled();
    expect(screen.getByText("1試合")).toBeInTheDocument();
    error.mockRestore();
  });

  it("stops the week links at the edge of the calendar range", async () => {
    const { default: CalendarPage } = await import("@/app/calendar/page");

    render(
      await CalendarPage({
        searchParams: Promise.resolve({ week: "2026-08-31" }),
      }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "8月31日の週の試合" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "次の週 →" })).toBeNull();
    expect(screen.getByRole("link", { name: "今週へ" })).toHaveAttribute(
      "href",
      "/calendar",
    );
  });
});
