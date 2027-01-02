// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RoundHubPage, {
  generateMetadata,
  generateStaticParams,
} from "@/app/c/[competition]/[season]/round/[round]/page";
import { writeSpoilerGuard } from "@/lib/spoiler-guard";

const authMock = vi.hoisted(() => ({ getClientUserState: vi.fn() }));
vi.mock("@/lib/auth/client", () => authMock);

const competitionsMock = vi.hoisted(() => ({
  getCompetitionBySlug: vi.fn(),
}));

const contentStatusMock = vi.hoisted(() => ({
  getContentStatusForMatches: vi.fn(),
}));

const matchesMock = vi.hoisted(() => ({
  getRoundMatches: vi.fn(),
  listMatchesForCompetition: vi.fn(),
  listPrerenderRoundHubParams: vi.fn(),
}));

const navigationMock = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/db/queries/competitions", () => competitionsMock);
vi.mock("@/lib/db/queries/match-content", () => contentStatusMock);
vi.mock("@/lib/db/queries/match-events", () => ({
  getScoringEventsForMatches: vi.fn(async () => ({})),
}));
vi.mock("@/lib/db/queries/matches", () => matchesMock);
vi.mock("next/navigation", () => navigationMock);

const match = {
  awayScore: 21,
  awayTeam: { name: "France", shortCode: "FRA", slug: "france" },
  homeScore: 24,
  homeTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
  id: "match-1",
  kickoffAt: "2025-02-15T14:15:00.000Z",
  round: 3,
  roundName: null,
  status: "finished",
  venue: "Aviva Stadium",
};

describe("round hub page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: [],
      isPremium: false,
      spoilerGuardEnabled: false,
      user: null,
    });
  });

  afterEach(cleanup);

  it("hides scores without removing the server-rendered match link", async () => {
    writeSpoilerGuard(true);
    authMock.getClientUserState.mockResolvedValue({
      favoriteTeamSlugs: [],
      isPremium: false,
      spoilerGuardEnabled: true,
      user: null,
    });
    competitionsMock.getCompetitionBySlug.mockResolvedValue({
      family: "pnc",
      name: "Pacific Nations Cup",
      season: "2026",
    });
    matchesMock.listMatchesForCompetition.mockResolvedValue([
      { ...match, round: 101 },
    ]);
    contentStatusMock.getContentStatusForMatches.mockResolvedValue({
      "match-1": { hasPreview: true, hasRecap: true },
    });
    const element = await RoundHubPage({
      params: Promise.resolve({
        competition: "pnc",
        round: "101",
        season: "2026",
      }),
    });
    let container!: HTMLElement;
    await act(async () => {
      container = render(element).container;
    });
    expect(screen.getByRole("heading", { name: "準決勝" })).toBeInTheDocument();
    expect(container.querySelector("header")?.textContent).not.toContain("101");
    expect(screen.getByText("アイルランド 3点差で勝利")).not.toBeVisible();
    expect(container.querySelector('a[href="/matches/match-1"]')).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /結果/ }),
    );
    expect(screen.getByText("24")).toBeVisible();
  });

  it("generates static params from numeric round hubs", async () => {
    matchesMock.listPrerenderRoundHubParams.mockResolvedValue([
      { competition: "six-nations", round: 3, season: "2025" },
    ]);

    await expect(generateStaticParams()).resolves.toEqual([
      { competition: "six-nations", round: "3", season: "2025" },
    ]);
  });

  it("renders match links in the initial page tree", async () => {
    competitionsMock.getCompetitionBySlug.mockResolvedValue({
      family: "six-nations",
      name: "Six Nations",
      season: "2025",
    });
    matchesMock.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "match-0", round: 2 },
      match,
      { ...match, id: "match-2", round: 4 },
    ]);
    contentStatusMock.getContentStatusForMatches.mockResolvedValue({
      "match-1": { hasPreview: true, hasRecap: true },
    });

    const element = await RoundHubPage({
      params: Promise.resolve({
        competition: "six-nations",
        round: "3",
        season: "2025",
      }),
    });
    const { container } = render(element);

    expect(
      screen.getByRole("heading", {
        name: "第3節",
      }),
    ).toBeInTheDocument();
    expect(container.querySelector('a[href="/matches/match-1"]')).toBeTruthy();
    expect(screen.getByText("シックス・ネーションズ 2025")).toBeInTheDocument();
    expect(screen.getByText("アイルランド 3点差で勝利")).toBeInTheDocument();
    expect(screen.getByText("2月15日")).toBeInTheDocument();

    const current = container.querySelector('a[aria-current="page"]');
    expect(current).toHaveAttribute("href", "/c/six-nations/2025/round/3");
    expect(current?.parentElement?.querySelectorAll("a")).toHaveLength(3);
    // 終わった節の次を「次は」と書かず、終わった大会の予定は登録させない。
    expect(screen.queryByText(/^次は/)).not.toBeInTheDocument();
    expect(
      screen.queryByText("カレンダーに追加"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "第4節のページ" }),
    ).toHaveAttribute("href", "/c/six-nations/2025/round/4");
    expect(container.textContent?.includes('"@type":"BreadcrumbList"')).toBe(
      true,
    );
  });

  it("shows the next round and the calendar button while matches remain", async () => {
    competitionsMock.getCompetitionBySlug.mockResolvedValue({
      family: "six-nations",
      name: "Six Nations",
      season: "2099",
    });
    matchesMock.listMatchesForCompetition.mockResolvedValue([
      match,
      {
        ...match,
        awayScore: null,
        homeScore: null,
        id: "next-match",
        kickoffAt: "2099-02-22T14:15:00.000Z",
        round: 4,
        status: "scheduled",
      },
    ]);
    contentStatusMock.getContentStatusForMatches.mockResolvedValue({});

    const { container } = render(
      await RoundHubPage({
        params: Promise.resolve({
          competition: "six-nations",
          round: "3",
          season: "2099",
        }),
      }),
    );

    expect(
      screen.getByRole("heading", { name: "次は第4節" }),
    ).toBeInTheDocument();
    expect(
      container.querySelector('a[href="/matches/next-match"]'),
    ).toHaveAttribute("data-match-layout", "strip");
    expect(screen.getByText("カレンダーに追加")).toBeInTheDocument();
  });

  it("returns canonical metadata for the path URL", async () => {
    competitionsMock.getCompetitionBySlug.mockResolvedValue({
      family: "six-nations",
      name: "Six Nations",
      season: "2025",
    });
    matchesMock.getRoundMatches.mockResolvedValue([match]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "six-nations",
          round: "3",
          season: "2025",
        }),
      }),
    ).resolves.toMatchObject({
      alternates: {
        canonical: "https://www.trylinerugby.com/c/six-nations/2025/round/3",
      },
      openGraph: {
        locale: "ja_JP",
      },
    });
  });

  it("notFound for non-numeric round params", async () => {
    await expect(
      RoundHubPage({
        params: Promise.resolve({
          competition: "six-nations",
          round: "semi-final",
          season: "2025",
        }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("notFound when the requested round has no matches", async () => {
    competitionsMock.getCompetitionBySlug.mockResolvedValue({
      family: "six-nations",
      name: "Six Nations",
      season: "2025",
    });
    matchesMock.listMatchesForCompetition.mockResolvedValue([match]);

    await expect(
      RoundHubPage({
        params: Promise.resolve({
          competition: "six-nations",
          round: "4",
          season: "2025",
        }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
