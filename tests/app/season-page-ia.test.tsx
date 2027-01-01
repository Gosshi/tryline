// @vitest-environment jsdom

const sales = vi.hoisted(() => ({ enabled: undefined as boolean | undefined }));
vi.mock("@/lib/billing/paywall", async (original) => {
  const actual = await original<typeof import("@/lib/billing/paywall")>();
  return { get PREMIUM_SALES_ENABLED() { return sales.enabled ?? actual.PREMIUM_SALES_ENABLED; } };
});

import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SeasonPage, {
  generateMetadata,
  generateStaticParams,
} from "@/app/c/[competition]/[season]/page";
import * as analytics from "@/lib/analytics";
import { isSeasonNotStarted } from "@/lib/season-standings";

import { priorWatchMatches, rwcWatchMatches, watchBroadcasts, watchMatches } from "../fixtures/season-watch-guide";

import type { MatchContentStatus } from "@/lib/db/queries/match-content";
import type { MatchListItem } from "@/lib/db/queries/matches";
import type { PoolStanding, StandingRow } from "@/lib/db/queries/standings";
import type { ReactNode } from "react";

const competitionMocks = vi.hoisted(() => ({
  getCompetitionBySlug: vi.fn(),
  getCompetitionGuide: vi.fn(),
  listFamilies: vi.fn(),
  listSeasonsByFamily: vi.fn(),
}));

const contentMocks = vi.hoisted(() => ({
  getContentStatusForMatches: vi.fn(),
}));

const broadcastMocks = vi.hoisted(() => ({
  getMatchBroadcastPresenceForMatches: vi.fn(),
  getMatchBroadcastsForMatches: vi.fn(),
  getMatchBroadcastServicesForMatches: vi.fn(),
}));

const matchesMocks = vi.hoisted(() => ({
  countHeadToHeadMatches: vi.fn(),
  getNextMatchForTeamSlug: vi.fn(),
  listMatchesForCompetition: vi.fn(),
}));

const standingsMocks = vi.hoisted(() => ({
  getPoolStandingsForCompetition: vi.fn(),
  getStandingsForCompetition: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <div aria-label={alt} data-src={src} role="img" />
  ),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

vi.mock("@/components/competition-viewing-guide", () => ({
  CompetitionViewingGuide: ({
    broadcastServices = [],
    hideBroadcastServices,
    markdown,
  }: {
    broadcastServices?: Array<{ serviceName: string; url: string }>;
    hideBroadcastServices?: boolean;
    markdown: string | null;
  }) => (
    <article data-testid="competition-guide">
      {markdown}
      {!hideBroadcastServices && broadcastServices.map((service) => (
        <a href={service.url} key={service.serviceName}>
          {service.serviceName}
        </a>
      ))}
    </article>
  ),
}));

vi.mock("@/components/premium-upsell-banner", () => ({
  PremiumUpsellBanner: () => <section data-testid="premium-upsell" />,
}));

vi.mock("@/components/season-match-groups", () => ({
  SeasonMatchGroups: () => <section data-testid="season-match-groups" />,
}));

vi.mock("@/components/season-switcher", () => ({
  SeasonSwitcher: () => <nav data-testid="season-switcher" />,
}));

vi.mock("@/lib/db/queries/competitions", () => competitionMocks);
vi.mock("@/lib/db/queries/match-broadcasts", () => broadcastMocks);
vi.mock("@/lib/db/queries/match-content", () => contentMocks);
vi.mock("@/lib/db/queries/matches", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/db/queries/matches")
  >("@/lib/db/queries/matches");

  return {
    ...actual,
    countHeadToHeadMatches: matchesMocks.countHeadToHeadMatches,
    getNextMatchForTeamSlug: matchesMocks.getNextMatchForTeamSlug,
    listMatchesForCompetition: matchesMocks.listMatchesForCompetition,
  };
});
vi.mock("@/lib/db/queries/standings", () => standingsMocks);

const competition = {
  champion: null,
  endDate: "2026-05-30",
  family: "premiership",
  id: "premiership-2025-26",
  matchCount: 1,
  name: "Premiership Rugby",
  nameJa: null,
  publishedContentCount: 1,
  season: "2025-26",
  slug: "premiership-2025-26",
  startDate: "2025-09-20",
  totalRounds: null,
};

const standing = {
  bonusPointsLosing: 0,
  bonusPointsTry: 1,
  drawn: 0,
  lost: 1,
  played: 3,
  pointsAgainst: 54,
  pointsFor: 82,
  position: 1,
  teamName: "Bath",
  teamShortCode: "BAT",
  totalPoints: 13,
  triesFor: 10,
  won: 2,
};

const match: MatchListItem = {
  awayScore: null,
  awayTeam: {
    name: "Saracens",
    shortCode: "SAR",
    slug: "saracens",
  },
  homeScore: null,
  homeTeam: {
    name: "Bath",
    shortCode: "BAT",
    slug: "bath",
  },
  id: "match-1",
  kickoffAt: "2026-03-01T12:00:00.000Z",
  kickoffTimeTbd: false,
  poolName: null,
  round: 1,
  roundName: null,
  status: "scheduled",
  venue: "The Rec",
};

const japanMatch: MatchListItem = {
  ...match,
  awayTeam: {
    name: "Japan",
    shortCode: "JPN",
    slug: "japan",
  },
  homeTeam: {
    name: "Fiji",
    shortCode: "FIJ",
    slug: "fiji",
  },
  id: "japan-match-1",
  kickoffAt: "2026-02-28T09:00:00.000Z",
  kickoffTimeTbd: false,
};

function follows(left: Element, right: Element): boolean {
  return Boolean(
    left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function getJsonLdScripts(container: HTMLElement): Record<string, unknown>[] {
  return Array.from(
    container.querySelectorAll<HTMLScriptElement>(
      'script[type="application/ld+json"]',
    ),
  ).map((script) => JSON.parse(script.textContent ?? "{}"));
}

function getFaqJsonLd(container: HTMLElement) {
  return getJsonLdScripts(container).find(
    (script) => script["@type"] === "FAQPage",
  ) as
    | {
        mainEntity: Array<{
          acceptedAnswer: { text: string };
          name: string;
        }>;
      }
    | undefined;
}

function listStaticCompetitionPageRoutes(
  directory = join(process.cwd(), "app", "c"),
  segments: string[] = [],
): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isFile() && entry.name === "page.tsx") {
      return [`/c/${segments.join("/")}`];
    }

    if (!entry.isDirectory() || entry.name.startsWith("[")) {
      return [];
    }

    return listStaticCompetitionPageRoutes(join(directory, entry.name), [
      ...segments,
      entry.name,
    ]);
  });
}

describe("season page information architecture", () => {
  it("hides the Premium banner while sales are closed", async () => {
    sales.enabled = undefined;
    render(await SeasonPage({ params: Promise.resolve({ competition: "top-14", season: "2026-27" }) }));
    expect(screen.queryByTestId("premium-upsell")).toBeNull();
  });

  it("does not generate params owned by static competition routes", async () => {
    competitionMocks.listFamilies.mockResolvedValue(["rwc", "urc"]);
    competitionMocks.listSeasonsByFamily.mockImplementation(
      async (family: string) =>
        family === "rwc"
          ? [{ season: "2027" }, { season: "2023" }]
          : [{ season: "2026-27" }],
    );

    const generatedParams = await generateStaticParams();
    const generatedRoutes = new Set(
      generatedParams.map(
        ({ competition, season }) => `/c/${competition}/${season}`,
      ),
    );
    const conflictingRoutes = listStaticCompetitionPageRoutes().filter(
      (route) => generatedRoutes.has(route),
    );

    expect(conflictingRoutes).toEqual([]);
    expect(generatedParams).toEqual([
      { competition: "rwc", season: "2023" },
      { competition: "urc", season: "2026-27" },
    ]);
  });

  it.each([
    ["top-14", "トップ14の記事更新は2026年11月で終了しました。これまでの試合結果と記事は引き続きご覧いただけます。"],
    ["premiership", "プレミアシップの更新は2027年1月で終了しました。以降の試合結果・順位・記事は追加されません。これまでの試合結果と記事は引き続きご覧いただけます。"],
    ["urc", "URCの更新は2027年1月で終了しました。以降の試合結果・順位・記事は追加されません。これまでの試合結果と記事は引き続きご覧いただけます。"],
    ["league-one", null],
  ])("shows the retirement notice only for a retired season: %s", async (family, notice) => {
    const comp = await competitionMocks.getCompetitionBySlug("urc-2026-27");
    competitionMocks.getCompetitionBySlug.mockResolvedValue({ ...comp, family, slug: `${family}-2026-27` });
    render(await SeasonPage({ params: Promise.resolve({ competition: family, season: "2026-27" }) }));
    if (notice) expect(screen.getByText(notice)).toBeInTheDocument();
    else expect(screen.queryByText(/終了しました/)).not.toBeInTheDocument();
  });

  it.each([
    {
      expected: true,
      label: "all matches are scheduled",
      matches: [{ ...match, status: "scheduled" }],
      poolStandings: [],
      standings: [{ ...standing, played: 0 }],
    },
    {
      expected: false,
      label: "a finished match has a played standing",
      matches: [{ ...match, status: "finished" }],
      poolStandings: [],
      standings: [standing],
    },
    {
      expected: true,
      label: "finished matches arrive before standings update",
      matches: [{ ...match, status: "finished" }],
      poolStandings: [],
      standings: [{ ...standing, played: 0 }],
    },
    {
      expected: true,
      label: "there are no standings rows",
      matches: [{ ...match, status: "finished" }],
      poolStandings: [],
      standings: [],
    },
    {
      expected: true,
      label: "every pool standing is unplayed",
      matches: [{ ...match, status: "scheduled" }],
      poolStandings: [
        {
          poolName: "Pool A",
          standings: [{ ...standing, played: 0 }],
        },
      ],
      standings: [],
    },
  ] as Array<{
    expected: boolean;
    label: string;
    matches: MatchListItem[];
    poolStandings: PoolStanding[];
    standings: StandingRow[];
  }>)(
    "recognizes a preseason when $label",
    ({ expected, matches, poolStandings, standings }) => {
      expect(isSeasonNotStarted(matches, standings, poolStandings)).toBe(
        expected,
      );
    },
  );

  it("uses a participant list instead of a zero-value standings table before the season", async () => {
    const preseasonCompetition = {
      ...competition,
      family: "urc",
      name: "United Rugby Championship",
      season: "2026-27",
      slug: "urc-2026-27",
    };
    const preseasonStandings = Array.from({ length: 16 }, (_, index) => ({
      ...standing,
      played: 0,
      position: index + 1,
      teamName: `Team ${index + 1}`,
      teamShortCode: `T${index + 1}`,
    }));

    competitionMocks.getCompetitionBySlug.mockResolvedValue(
      preseasonCompetition,
    );
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      preseasonCompetition,
    ]);
    matchesMocks.listMatchesForCompetition.mockResolvedValue(
      Array.from({ length: 18 }, (_, index) => ({
        ...match,
        id: `scheduled-${index + 1}`,
        kickoffAt: `2026-09-${String((index % 20) + 1).padStart(2, "0")}T12:00:00.000Z`,
        kickoffTimeTbd: false,
      })),
    );
    standingsMocks.getStandingsForCompetition.mockResolvedValue(
      preseasonStandings,
    );

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({ competition: "urc", season: "2026-27" }),
      }),
    );
    const standingsSection = container.querySelector("#standings");
    const faq = getFaqJsonLd(container);

    expect(screen.queryByText("首位")).not.toBeInTheDocument();
    const heroBand = screen.getByText("開幕戦").closest(".grid");
    expect(heroBand).not.toBeNull();
    expect(heroBand).not.toHaveClass("sm:grid-cols-2", "sm:grid-cols-3");
    expect(standingsSection).toHaveTextContent("参加チーム");
    expect(standingsSection).not.toHaveTextContent("順位表");
    expect(standingsSection).not.toHaveTextContent("勝点");
    expect(screen.getByRole("link", { name: "参加チーム" })).toHaveAttribute(
      "href",
      "#standings",
    );
    expect(
      screen.queryByRole("link", { name: "順位表をすべて見る →" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("参加チーム")).toHaveTextContent("Team 16");
    expect(faq?.mainEntity).toContainEqual(
      expect.objectContaining({
        acceptedAnswer: expect.objectContaining({
          text: "このシーズンの順位表はまだ確定していません。",
        }),
      }),
    );
  });

  beforeEach(() => {
    sales.enabled = true;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-01T00:00:00.000Z"));
    vi.clearAllMocks();
    competitionMocks.getCompetitionBySlug.mockResolvedValue(competition);
    competitionMocks.getCompetitionGuide.mockResolvedValue({
      guideJa: "観戦ガイド全文",
      sourceUrl: null,
      verifiedAt: null,
    });
    competitionMocks.listSeasonsByFamily.mockResolvedValue([competition]);
    matchesMocks.listMatchesForCompetition.mockResolvedValue([match]);
    matchesMocks.countHeadToHeadMatches.mockResolvedValue(0);
    matchesMocks.getNextMatchForTeamSlug.mockResolvedValue(null);
    broadcastMocks.getMatchBroadcastPresenceForMatches.mockResolvedValue(
      new Set(),
    );
    broadcastMocks.getMatchBroadcastServicesForMatches.mockResolvedValue([]);
    broadcastMocks.getMatchBroadcastsForMatches.mockResolvedValue(new Map());
    standingsMocks.getPoolStandingsForCompetition.mockResolvedValue([]);
    standingsMocks.getStandingsForCompetition.mockResolvedValue([standing]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({
      [match.id]: {
        hasPreview: true,
        hasRecap: false,
      } satisfies MatchContentStatus,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function setupWatchSeason() {
    const sixNations = {
      ...competition, family: "six-nations", season: "2027", slug: "six-nations-2027",
      name: "Six Nations", startDate: "2027-02-05", endDate: "2027-03-13", totalRounds: 5,
    };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(sixNations);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      sixNations, { ...sixNations, slug: "six-nations-2026", season: "2026" },
    ]);
    matchesMocks.listMatchesForCompetition.mockImplementation(async (slug) => {
      if (slug === "six-nations-2026") return priorWatchMatches;
      if (slug === "rwc-2027") return rwcWatchMatches;
      return watchMatches;
    });
    broadcastMocks.getMatchBroadcastsForMatches.mockResolvedValue(watchBroadcasts);
    standingsMocks.getStandingsForCompetition.mockResolvedValue([]);
    return { params: Promise.resolve({ competition: "six-nations", season: "2027" }) };
  }

  it("places the watch guide between the hero and calendar, with the same answer as the FAQ", async () => {
    const props = setupWatchSeason();
    const track = vi.spyOn(analytics, "trackCtaClick").mockImplementation(() => {});
    try {
      const { container } = render(await SeasonPage(props));
      const guide = screen.getByRole("region", { name: "日本での視聴方法" });
      const calendar = guide.nextElementSibling!;
      expect(calendar).toHaveTextContent("今週の全試合を見る");
      expect(guide.previousElementSibling?.tagName).toBe("HEADER");
      expect(calendar.compareDocumentPosition(screen.getByTestId("season-match-groups")) &
        Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getAllByRole("heading", { level: 2, name: "日本での視聴方法" })).toHaveLength(1);
      expect(container.querySelector("#guide a")).toBeNull();
      expect(screen.getByTestId("competition-guide")).toHaveTextContent("観戦ガイド全文");
      const answer = "このシーズンはLeminoで全試合を視聴できます（1月1日確認）。試合ごとのチャンネルや配信ページは各サービスの番組表でご確認ください。一部の試合はWOWOWプライム・WOWOWライブ・WOWOWオンデマンドでも視聴できます（1月1日確認）。";
      expect(within(guide).getByText(answer)).toBeInTheDocument();
      expect(getFaqJsonLd(container)?.mainEntity[1]?.acceptedAnswer.text).toBe(answer);
      expect(getFaqJsonLd(container)?.mainEntity[0]?.acceptedAnswer.text).toContain("2027年2月6日 〜 2027年3月14日");
      expect(within(container.querySelector("header")!).getByText("2027年2月6日 〜 2027年3月14日")).toBeInTheDocument();
      expect(within(container.querySelector("header")!).getByRole("link", { name: /アイルランド 対 イングランド.*05:10/ }))
        .toHaveAttribute("href", "/matches/six-nations-watch-1");
      expect(screen.queryByText("進行")).not.toBeInTheDocument();
      const links = within(guide).getAllByRole("link");
      expect(links).toHaveLength(4);
      for (const link of links) {
        expect(link).toHaveAttribute("href", link.textContent?.includes("Lemino")
          ? "https://lemino.docomo.ne.jp/" : "https://www.wowow.co.jp/sports/rugby/");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).toHaveClass("min-h-11");
        link.addEventListener("click", (event) => event.preventDefault());
        fireEvent.click(link);
      }
      expect(track.mock.calls.map(([params]) => params)).toEqual(
        ["WOWOWプライム", "WOWOWライブ", "WOWOWオンデマンド", "Lemino"].map((label) => ({
          label, cta_id: "hub_watch_service", cta_location: "hub_watch_guide",
          destination: "broadcast_service", competition_slug: "six-nations", season: "2027",
        })),
      );
      expect(matchesMocks.listMatchesForCompetition.mock.calls.flat()).toEqual([
        "six-nations-2027", "six-nations-2026", "rwc-2027",
      ]);
    } finally {
      track.mockRestore();
    }
  });

  it.each([false, true])("keeps the watch guide in its original position (finished=%s)", async (finished) => {
    const props = setupWatchSeason();
    if (finished) {
      matchesMocks.listMatchesForCompetition.mockResolvedValueOnce(
        watchMatches.map((match) => ({ ...match, status: "finished" })),
      );
    } else {
      broadcastMocks.getMatchBroadcastsForMatches.mockResolvedValue(new Map());
    }
    const { container } = render(await SeasonPage(props));
    expect(container.querySelector("#season-watch-guide-heading")).toBeNull();
    const guide = container.querySelector("#guide");
    expect(guide?.querySelector("#season-broadcast-guide-heading")).not.toBeNull();
    expect(guide).toHaveTextContent(finished ? "このシーズンはLeminoで全試合を視聴できます" : "このシーズンの放送・配信情報は確認中です。");
    if (finished) {
      expect(screen.getByText("進行")).toBeInTheDocument();
      expect(matchesMocks.listMatchesForCompetition).toHaveBeenCalledExactlyOnceWith("six-nations-2027");
    }
  });

  it("returns to the progress bar once a match has finished", async () => {
    const props = setupWatchSeason();
    matchesMocks.listMatchesForCompetition.mockResolvedValueOnce(
      watchMatches.map((entry, index) =>
        index === 0 ? { ...entry, status: "finished" as const, homeScore: 20, awayScore: 10 } : entry,
      ),
    );
    render(await SeasonPage(props));
    expect(screen.getByText("進行")).toBeInTheDocument();
    expect(screen.queryByText("開幕戦")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "日本での視聴方法" })).toBeInTheDocument();
  });

  it("does not read other seasons for competitions other than the Six Nations", async () => {
    const props = setupWatchSeason();
    const premiership = { ...competition, family: "premiership", slug: "premiership-2027" };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(premiership);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      premiership, { ...premiership, slug: "premiership-2026" },
    ]);
    render(await SeasonPage(props));
    expect(matchesMocks.listMatchesForCompetition).toHaveBeenCalledTimes(1);
  });

  it("renders when a watch-reason data read fails and logs once", async () => {
    const props = setupWatchSeason();
    matchesMocks.listMatchesForCompetition.mockImplementation(async (slug) => {
      if (slug === "six-nations-2026") throw new Error("unavailable");
      return slug === "rwc-2027" ? rwcWatchMatches : watchMatches;
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(await SeasonPage(props));
      expect(screen.getByRole("region", { name: "日本での視聴方法" })).toBeInTheDocument();
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      log.mockRestore();
    }
  });

  it("places schedule and standings before summary and iOS CTA while keeping the guide expanded", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "finished-match", status: "finished" },
      match,
    ]);

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    const standings = container.querySelector("#standings");
    const schedule = container.querySelector("#schedule");
    const matchGroups = screen.getByTestId("season-match-groups");
    const guide = screen.getByTestId("competition-guide");
    const guideFrame = guide.parentElement;
    const newsletterForm = screen
      .getByLabelText("メールアドレス")
      .closest("form");
    const summary = screen.getByLabelText("シーズン要約");

    expect(summary).toHaveTextContent("次戦");
    expect(screen.getAllByText("首位")).toHaveLength(1);
    expect(summary).not.toHaveTextContent("首位");
    expect(newsletterForm).not.toBeNull();
    expect(standings).not.toBeNull();
    expect(guide).not.toBeNull();
    expect(follows(standings!, newsletterForm!)).toBe(true);
    expect(follows(newsletterForm!, guide!)).toBe(true);
    expect(newsletterForm!.closest("header")).toBeNull();
    expect(screen.getByText("試合開始前に通知します")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "iOSアプリで通知を受け取る" }),
    ).toHaveAttribute(
      "href",
      "https://apps.apple.com/jp/app/id6791587357?ct=hub",
    );
    expect(screen.getByRole("link", { name: "日程・結果" })).toHaveAttribute(
      "href",
      "#schedule",
    );
    expect(screen.getByRole("link", { name: "順位" })).toHaveAttribute(
      "href",
      "#standings",
    );
    expect(
      screen.getByRole("link", { name: "順位表をすべて見る →" }),
    ).toHaveAttribute("href", "/c/premiership/2025-26/standings");
    expect(screen.getByRole("link", { name: "大会ガイド" })).toHaveAttribute(
      "href",
      "#guide",
    );
    expect(standings).not.toBeNull();
    expect(schedule).not.toBeNull();
    expect(guide.closest("details")).toBeNull();
    expect(screen.queryByText("大会ガイドを見る")).not.toBeInTheDocument();
    expect(guideFrame).toHaveClass(
      "rounded-[var(--radius-md)]",
      "bg-white",
      "shadow-[var(--shadow-soft)]",
    );
    expect(guide).toHaveTextContent("観戦ガイド全文");
    expect(follows(schedule!, standings!)).toBe(true);
    expect(follows(matchGroups, standings!)).toBe(true);
    expect(follows(standings!, guideFrame!)).toBe(true);
  });

  it.each([true, false])(
    "keeps schedule/standings in the proper layout and summary/app after data (hasStandings=%s)",
    async (hasStandings) => {
      standingsMocks.getStandingsForCompetition.mockResolvedValue(
        hasStandings ? [standing] : [],
      );
      const { container } = render(
        await SeasonPage({
          params: Promise.resolve({
            competition: "premiership",
            season: "2025-26",
          }),
        }),
      );
      const schedule = container.querySelector("#schedule")!;
      const standings = container.querySelector("#standings");
      const frame = schedule.parentElement!;
      if (hasStandings) {
        expect(standings?.parentElement).toBe(frame);
        expect(frame).toHaveClass(
          "grid",
          "grid-cols-1",
          "lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]",
        );
        expect(standings).toHaveClass(
          "lg:sticky",
          "lg:max-h-[calc(100vh-2rem)]",
          "lg:overflow-y-auto",
        );
      } else {
        expect(standings).toBeNull();
        expect(frame).not.toHaveClass("grid");
      }
      const summary = screen.getByLabelText("シーズン要約");
      const app = screen.getByRole("link", {
        name: "iOSアプリで通知を受け取る",
      });
      const lastData = standings ?? schedule;
      expect(follows(lastData, summary)).toBe(true);
      expect(follows(lastData, app)).toBe(true);
      expect(follows(summary, app)).toBe(true);
      expect(follows(app, screen.getByLabelText("メールアドレス"))).toBe(true);
    },
  );

  it("places Premium after all schedule groups and the calendar link", async () => {
    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({ competition: "top-14", season: "2026-27" }),
      }),
    );
    const groups = screen.getByTestId("season-match-groups");
    const calendar = screen.getByRole("link", {
      name: "他の大会も含めた今週の試合 →",
    });
    const premium = screen.getByTestId("premium-upsell");
    expect(
      groups.compareDocumentPosition(calendar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      calendar.compareDocumentPosition(premium) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelector("#schedule")).toContainElement(premium);
  });

  it("uses configured total rounds for progress and reports an incomplete schedule", async () => {
    const top14Competition = {
      ...competition,
      family: "top-14",
      name: "Top 14",
      season: "2026-27",
      slug: "top-14-2026-27",
      totalRounds: 26,
    };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(top14Competition);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([top14Competition]);
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "round-1", round: 1 },
      { ...match, id: "round-2", round: 2 },
    ]);

    render(
      await SeasonPage({
        params: Promise.resolve({ competition: "top-14", season: "2026-27" }),
      }),
    );

    expect(screen.getByText("開幕戦")).toBeInTheDocument();
    expect(screen.getByLabelText("日程掲載状況")).toHaveTextContent(
      "トップ14 2026-27",
    );
  });

  it("does not report a schedule gap when all configured rounds are present", async () => {
    const urcCompetition = {
      ...competition,
      family: "urc",
      name: "URC",
      season: "2026-27",
      slug: "urc-2026-27",
      totalRounds: 18,
    };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(urcCompetition);
    competitionMocks.listSeasonsByFamily.mockResolvedValue([urcCompetition]);
    matchesMocks.listMatchesForCompetition.mockResolvedValue(
      Array.from({ length: 18 }, (_, index) => ({
        ...match,
        id: `round-${index + 1}`,
        round: index + 1,
      })),
    );

    render(
      await SeasonPage({
        params: Promise.resolve({ competition: "urc", season: "2026-27" }),
      }),
    );

    expect(screen.getByText("開幕戦")).toBeInTheDocument();
    expect(screen.queryByLabelText("日程掲載状況")).not.toBeInTheDocument();
  });

  it("uses the family visual and derives the hero progress without another query", async () => {
    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    expect(screen.getByRole("img", { name: "プレミアシップ" })).toHaveAttribute(
      "data-src",
      "/visuals/premiership.jpg",
    );
    expect(screen.queryByText("進行")).not.toBeInTheDocument();
    expect(screen.getByText("開幕戦")).toBeInTheDocument();
    const scrimStyle = container
      .querySelector("header > div > .absolute.inset-0")
      ?.getAttribute("style");

    expect(scrimStyle).toContain("rgba(23, 25, 31, 0.92)");
    expect(scrimStyle).toContain("rgba(23, 25, 31, 0.78)");
    expect(scrimStyle).toContain("rgba(23, 25, 31, 0.45)");
    expect(scrimStyle).not.toContain("color-mix");
    expect(matchesMocks.listMatchesForCompetition).toHaveBeenCalledTimes(1);
  });

  it("omits progress when every match has a null round", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, round: null, status: "finished" },
    ]);

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    expect(screen.queryByText("進行")).not.toBeInTheDocument();
    expect(screen.getAllByText("首位")).toHaveLength(1);
    const heroBand = screen.getByText("首位").closest(".grid");
    expect(heroBand).not.toBeNull();
    expect(heroBand).not.toHaveClass("sm:grid-cols-2", "sm:grid-cols-3");
  });

  it("omits the hero band when both leader and progress are unavailable", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, round: null },
    ]);
    standingsMocks.getStandingsForCompetition.mockResolvedValue([]);
    standingsMocks.getPoolStandingsForCompetition.mockResolvedValue([]);

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    expect(screen.queryByText("首位")).not.toBeInTheDocument();
    expect(screen.queryByText("進行")).not.toBeInTheDocument();
    expect(container.querySelector("header > .grid.divide-y")).toBeNull();
  });

  it("links the sole next-match item to the next scheduled fixture", async () => {
    const overdueScheduledMatch = {
      ...match,
      id: "match-a",
      kickoffAt: "2026-01-31T12:00:00.000Z",
      kickoffTimeTbd: false,
      round: 1,
      status: "scheduled" as const,
    };
    const upcomingScheduledMatch = {
      ...match,
      id: "match-b",
      kickoffAt: "2026-02-02T12:00:00.000Z",
      kickoffTimeTbd: false,
      round: 2,
      status: "scheduled" as const,
    };
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      overdueScheduledMatch,
      upcomingScheduledMatch,
    ]);

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    expect(screen.queryByText(/次節/)).toBeNull();
    expect(screen.getByText("次戦").closest("a")).toHaveAttribute(
      "href",
      "/matches/match-b",
    );
  });

  it.each([
    { family: "six-nations", shown: true, status: "scheduled" as const },
    { family: "six-nations", shown: false, status: "finished" as const },
    { family: "premiership", shown: false, status: "scheduled" as const },
  ])(
    "offers the calendar subscription only while matches remain ($family, $status)",
    async ({ family, shown, status }) => {
      const target = { ...competition, family, slug: `${family}-2027` };
      competitionMocks.getCompetitionBySlug.mockResolvedValue(target);
      matchesMocks.listMatchesForCompetition.mockResolvedValue([
        { ...match, status },
      ]);

      render(
        await SeasonPage({
          params: Promise.resolve({ competition: family, season: "2027" }),
        }),
      );

      const link = screen.queryByText("iPhone・Mac");
      if (shown) {
        expect(link).toHaveAttribute(
          "href",
          "webcal://www.trylinerugby.com/api/calendar/six-nations-2027.ics",
        );
      } else {
        expect(link).toBeNull();
      }
    },
  );

  it("links to the weekly calendar", async () => {
    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    expect(
      screen.getByRole("link", { name: "今週の全試合を見る →" }),
    ).toHaveAttribute("href", "/calendar");
    expect(
      screen.getByRole("link", { name: "他の大会も含めた今週の試合 →" }),
    ).toHaveAttribute("href", "/calendar");
  });

  it("uses verified broadcast data for the visible guide and FAQ", async () => {
    const greatestRivalryCompetition = {
      ...competition,
      family: "greatest-rivalry",
      name: "Greatest Rivalry 2026",
      nameJa:
        "グレイテスト・ライバルリー・ツアー オールブラックス 南アフリカ遠征",
      season: "2026",
      slug: "greatest-rivalry-2026",
    };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(
      greatestRivalryCompetition,
    );
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      greatestRivalryCompetition,
    ]);
    broadcastMocks.getMatchBroadcastsForMatches.mockResolvedValue(
      new Map([
        [
          "match-1",
          [
            {
              displayOrder: 0,
              kind: "tv",
              scope: "match",
              serviceName: "J SPORTS 3",
              sourceUrl: "https://example.com/source",
              url: "https://example.com/j-sports-3",
              verifiedAt: "2026-09-05T00:00:00.000Z",
            },
          ],
        ],
      ]),
    );

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "greatest-rivalry",
          season: "2026",
        }),
      }),
    );

    expect(screen.getByRole("link", { name: "放送 J SPORTS 3" })).toHaveAttribute(
      "href",
      "https://example.com/j-sports-3",
    );
    expect(
      screen.getByText(/確認済みのサービス: J SPORTS 3（2026-09-05確認）。/),
    ).toBeInTheDocument();
    expect(getFaqJsonLd(container)?.mainEntity).toContainEqual(
      expect.objectContaining({
        acceptedAnswer: expect.objectContaining({
          text: "掲載中の一部試合に視聴情報があります。対象試合の案内をご確認ください。確認済みのサービス: J SPORTS 3（2026-09-05確認）。",
        }),
        name: "Greatest Rivalryはどこで見られますか？",
      }),
    );
    expect(broadcastMocks.getMatchBroadcastsForMatches).toHaveBeenCalledWith([
      "match-1",
    ]);
  });

  it("keeps standings and guide in the DOM when no matches are available", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    const standings = container.querySelector("#standings");
    const schedule = container.querySelector("#schedule");
    const emptyState = screen.getByText("試合データを確認中です");

    expect(standings).not.toBeNull();
    expect(schedule).not.toBeNull();
    expect(standings).toHaveTextContent("Bath");
    expect(follows(schedule!, standings!)).toBe(true);
    expect(follows(emptyState, standings!)).toBe(true);
    expect(screen.queryByTestId("season-match-groups")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("シーズン要約")).not.toBeInTheDocument();
  });

  it("explains a not-held season and links to its configured replacement", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      seasonStatus: "not_held",
      replacementCompetition: {
        family: "nations-championship",
        name: "Nations Championship",
        nameJa: "ネーションズ・チャンピオンシップ",
        season: "2026",
        slug: "nations-championship-2026",
      },
    });

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );
    expect(
      screen.getByText("この年度の大会は開催されません"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("この年度は開催されないため、試合情報はありません。"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("このシーズンの試合情報は確認できていません。"),
    ).toBeNull();
    expect(
      screen.queryByText("このシーズンの試合情報はまもなく公開予定です。"),
    ).toBeNull();
    expect(
      screen.getByRole("link", {
        name: "ネーションズ・チャンピオンシップ を見る",
      }),
    ).toHaveAttribute("href", "/c/nations-championship/2026");
  });

  it("keeps the existing fallback links when a replacement is not configured", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      seasonStatus: "not_held",
      replacementCompetition: null,
    });

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );
    expect(
      screen.getByRole("link", { name: "他のシーズンを見る" }),
    ).toHaveAttribute("href", "/c/premiership");
    expect(screen.getByRole("link", { name: "トップへ戻る" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("does not infer not-held from a configured replacement", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      seasonStatus: "unknown",
      replacementCompetition: {
        family: "nations-championship",
        name: "Nations Championship",
        nameJa: null,
        season: "2026",
        slug: "nations-championship-2026",
      },
    });

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );
    expect(screen.getByText("試合データを確認中です")).toBeInTheDocument();
    expect(screen.queryByText("この年度の大会は開催されません")).toBeNull();
  });

  it("renders pool standings when the season has pool assignments", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "finished-match", status: "finished" },
      match,
    ]);
    standingsMocks.getPoolStandingsForCompetition.mockResolvedValue([
      {
        poolName: "Northern Hemisphere",
        standings: [standing],
      },
      {
        poolName: "Southern Hemisphere",
        standings: [
          {
            ...standing,
            position: 1,
            teamName: "New Zealand",
            teamShortCode: "NZL",
          },
        ],
      },
    ]);

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    );

    expect(screen.getByRole("heading", { name: "北半球" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "南半球" })).toBeInTheDocument();
    expect(
      screen.getAllByText("北半球: Bath / 南半球: New Zealand"),
    ).toHaveLength(1);
  });

  it("renders the four Lipovitan Challenge Cup fixtures without standings", async () => {
    const lipovitanCompetition = {
      ...competition,
      family: "lipovitan-challenge-cup",
      matchCount: 4,
      name: "Lipovitan-D Challenge Cup 2026",
      nameJa: "リポビタンDチャレンジカップ2026",
      season: "2026",
      slug: "lipovitan-challenge-cup-2026",
    };
    const lipovitanMatches = [
      match,
      { ...match, id: "match-2", kickoffAt: "2026-08-15T05:00:00.000Z" },
      { ...match, id: "match-3", kickoffAt: "2026-09-05T05:50:00.000Z" },
      { ...match, id: "match-4", kickoffAt: "2026-10-24T05:50:00.000Z" },
    ];
    competitionMocks.getCompetitionBySlug.mockResolvedValue(
      lipovitanCompetition,
    );
    competitionMocks.listSeasonsByFamily.mockResolvedValue([
      lipovitanCompetition,
    ]);
    matchesMocks.listMatchesForCompetition.mockResolvedValue(lipovitanMatches);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});
    standingsMocks.getStandingsForCompetition.mockResolvedValue([]);
    standingsMocks.getPoolStandingsForCompetition.mockResolvedValue([]);

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "lipovitan-challenge-cup",
          season: "2026",
        }),
      }),
    );

    expect(screen.getByText("リポビタンDチャレンジカップ")).toBeInTheDocument();
    expect(screen.getByTestId("season-match-groups")).toBeInTheDocument();
    const schedule = container.querySelector("#schedule");
    const guide = container.querySelector("#guide");
    const newsletterForm = screen
      .getByLabelText("メールアドレス")
      .closest("form");

    expect(container.querySelector("#standings")).toBeNull();
    expect(schedule).not.toBeNull();
    expect(guide).not.toBeNull();
    expect(newsletterForm).not.toBeNull();
    expect(follows(schedule!, newsletterForm!)).toBe(true);
    expect(follows(newsletterForm!, guide!)).toBe(true);
    expect(newsletterForm!.closest("header")).toBeNull();
    expect(
      screen.queryByRole("link", { name: "順位" }),
    ).not.toBeInTheDocument();
  });

  it("shows a standings excerpt while keeping the full table in collapsed markup", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "finished-match", status: "finished" },
      match,
      japanMatch,
    ]);
    standingsMocks.getStandingsForCompetition.mockResolvedValue([
      { ...standing, position: 1, teamName: "Bath", teamShortCode: "BAT" },
      {
        ...standing,
        position: 2,
        teamName: "Saracens",
        teamShortCode: "SAR",
      },
      {
        ...standing,
        position: 3,
        teamName: "Leicester",
        teamShortCode: "LEI",
      },
      { ...standing, position: 4, teamName: "Exeter", teamShortCode: "EXE" },
      { ...standing, position: 5, teamName: "Japan", teamShortCode: "JPN" },
    ]);
    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "pnc",
          season: "2026",
        }),
      }),
    );

    const details = screen.getByText("全順位表を見る").closest("details");

    expect(details).not.toHaveAttribute("open");
    expect(screen.getAllByText("Japan")).toHaveLength(2);
    expect(screen.getByText("Exeter")).toBeInTheDocument();
  });

  it("outputs season FAQ JSON-LD without changing breadcrumb JSON-LD", async () => {
    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    );

    const scripts = getJsonLdScripts(container);
    const breadcrumb = scripts.find(
      (script) => script["@type"] === "BreadcrumbList",
    ) as { itemListElement: Array<{ name: string; position: number }> };
    const faq = getFaqJsonLd(container);

    expect(breadcrumb.itemListElement).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Tryline", position: 1 }),
        expect.objectContaining({ name: "プレミアシップ", position: 2 }),
        expect.objectContaining({
          name: "プレミアシップ 2025-26",
          position: 3,
        }),
      ]),
    );
    expect(faq).toBeDefined();
    expect(faq?.mainEntity).toHaveLength(4);
    const broadcastFaq = faq?.mainEntity.find((entry) =>
      entry.name.endsWith("はどこで見られますか？"),
    );
    expect(broadcastFaq?.acceptedAnswer.text).not.toMatch(
      /DAZN|J SPORTS|WOWOW|NHK/,
    );
    expect(broadcastFaq?.acceptedAnswer.text).toBe(
      "このシーズンの放送・配信情報は確認中です。最新情報は大会公式サイトをご確認ください。",
    );
    expect(faq?.mainEntity).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          acceptedAnswer: expect.objectContaining({
            text: "次の試合は2026-03-01 (日) 21:00 JST（日本時間）です。",
          }),
          name: "プレミアシップの次の試合はいつですか（日本時間）？",
        }),
      ]),
    );
  });

  it("shows the next Japan match in the summary when a scheduled Japan match exists", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      match,
      japanMatch,
    ]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({
      [match.id]: {
        hasPreview: true,
        hasRecap: false,
      } satisfies MatchContentStatus,
      [japanMatch.id]: {
        hasPreview: false,
        hasRecap: false,
      } satisfies MatchContentStatus,
    });

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "pnc",
          season: "2026",
        }),
      }),
    );

    const standings = container.querySelector("#standings");
    const schedule = container.querySelector("#schedule");
    const japanNextMatch = screen.getByText("日本代表の次戦");
    const link = japanNextMatch.closest("a");

    expect(standings).not.toBeNull();
    expect(schedule).not.toBeNull();
    expect(link).toHaveAttribute("href", "/matches/japan-match-1");
    expect(link).toHaveTextContent("Fiji 対 Japan");
    expect(link).toHaveTextContent("2026-02-28 (土) 18:00 JST");
    expect(follows(schedule!, link!)).toBe(true);
    expect(follows(screen.getByTestId("season-match-groups"), standings!)).toBe(
      true,
    );
  });

  it("adds the newest published recap and chooses an earlier cross-competition Japan match", async () => {
    const olderReview = {
      ...japanMatch,
      id: "older-review",
      kickoffAt: "2026-01-15T09:00:00.000Z",
      kickoffTimeTbd: false,
      status: "finished",
    };
    const latestReview = {
      ...japanMatch,
      id: "latest-review",
      kickoffAt: "2026-01-22T09:00:00.000Z",
      kickoffTimeTbd: false,
      status: "finished",
    };
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      japanMatch,
      olderReview,
      latestReview,
    ]);
    matchesMocks.getNextMatchForTeamSlug.mockResolvedValue({
      ...japanMatch,
      competition: {
        family: "lipovitan-challenge-cup",
        name: "Lipovitan Challenge Cup",
        season: "2026",
        slug: "lipovitan-challenge-cup-2026",
      },
      id: "japan-australia",
      kickoffAt: "2026-02-10T09:00:00.000Z",
      kickoffTimeTbd: false,
    });
    contentMocks.getContentStatusForMatches.mockResolvedValue({
      [olderReview.id]: { hasPreview: false, hasRecap: true },
      [latestReview.id]: { hasPreview: false, hasRecap: true },
    });

    render(
      await SeasonPage({
        params: Promise.resolve({ competition: "pnc", season: "2026" }),
      }),
    );

    expect(screen.getByText("最新レビュー").closest("a")).toHaveAttribute(
      "href",
      "/matches/latest-review",
    );
    const japanNext = screen.getByText("日本代表の次戦").closest("a");

    expect(japanNext).toHaveAttribute("href", "/matches/japan-australia");
    expect(japanNext).toHaveTextContent("Lipovitan Challenge Cup 2026");
    expect(matchesMocks.getNextMatchForTeamSlug).toHaveBeenCalledWith(
      "japan",
      "2026-02-01T00:00:00.000Z",
    );
    expect(screen.getByLabelText("シーズン要約")).toHaveClass("lg:grid-cols-3");
    expect(screen.getByLabelText("シーズン要約")).not.toHaveClass(
      "lg:grid-cols-4",
    );
  });

  it("places Japan matches after navigation and before schedule, summary and iOS CTA", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      match,
      japanMatch,
    ]);

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({ competition: "pnc", season: "2026" }),
      }),
    );

    const summary = screen.getByLabelText("シーズン要約");
    const japanBlock = screen
      .getByRole("heading", { name: "日本代表の試合" })
      .closest("section");
    const iosCta = screen.getByRole("link", {
      name: "iOSアプリで通知を受け取る",
    });
    const pageNavigation = screen.getByRole("navigation", {
      name: "シーズンページ内ナビ",
    });

    expect(japanBlock).not.toBeNull();
    expect(follows(pageNavigation, japanBlock!)).toBe(true);
    expect(follows(japanBlock!, container.querySelector("#schedule")!)).toBe(
      true,
    );
    expect(follows(container.querySelector("#standings")!, summary)).toBe(true);
    expect(follows(summary, iosCta)).toBe(true);
    expect(container.querySelectorAll("#japan-matches-heading")).toHaveLength(
      1,
    );
  });

  it("shows only Japan fixtures and links opponents with at least two H2H matches", async () => {
    const walesOne = {
      ...japanMatch,
      awayTeam: { name: "Japan", shortCode: "JPN", slug: "japan" },
      homeTeam: { name: "Wales", shortCode: "WAL", slug: "wales" },
      id: "japan-wales-1",
      kickoffAt: "2026-11-07T16:40:00.000Z",
      kickoffTimeTbd: false,
    };
    const walesTwo = {
      ...walesOne,
      id: "japan-wales-2",
      kickoffAt: "2026-11-14T16:40:00.000Z",
      kickoffTimeTbd: false,
    };
    const ireland = {
      ...japanMatch,
      awayTeam: { name: "Japan", shortCode: "JPN", slug: "japan" },
      homeTeam: { name: "Ireland", shortCode: "IRE", slug: "ireland" },
      id: "japan-ireland",
      kickoffAt: "2026-11-21T16:40:00.000Z",
      kickoffTimeTbd: false,
    };
    const cancelled = {
      ...walesOne,
      id: "cancelled-japan",
      status: "cancelled" as const,
    };
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      ireland,
      { ...match, id: "non-japan" },
      cancelled,
      walesTwo,
      walesOne,
    ]);
    matchesMocks.countHeadToHeadMatches.mockImplementation(
      async (_japanSlug: string, opponentSlug: string) =>
        opponentSlug === "wales" ? 2 : 1,
    );

    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    );

    const block = screen
      .getByRole("heading", { name: "日本代表の試合" })
      .closest("section")!;
    const matchLinks = Array.from(
      block.querySelectorAll<HTMLAnchorElement>('a[href^="/matches/"]'),
    );

    expect(matchLinks.map((link) => link.getAttribute("href"))).toEqual([
      "/matches/japan-wales-1",
      "/matches/japan-wales-2",
      "/matches/japan-ireland",
    ]);
    const firstMatchLink = matchLinks.at(0);
    if (!firstMatchLink) {
      throw new Error("Expected at least one Japan match link");
    }
    expect(firstMatchLink).toHaveTextContent("Wales 対 Japan");
    expect(firstMatchLink).toHaveTextContent("2026");
    expect(firstMatchLink).not.toHaveClass("contents");
    expect(firstMatchLink.querySelector("span")).toHaveClass(
      "whitespace-nowrap",
    );

    const headToHeadLinks = screen.getAllByRole("link", {
      name: "過去の対戦成績 →",
    });
    expect(headToHeadLinks).toHaveLength(2);
    const firstHeadToHeadLink = headToHeadLinks.at(0);
    if (!firstHeadToHeadLink) {
      throw new Error("Expected at least one head-to-head link");
    }
    expect(firstMatchLink.parentElement).toBe(
      firstHeadToHeadLink.parentElement,
    );
    expect(firstMatchLink.parentElement).toHaveClass("sm:gap-x-3");
    expect(
      screen
        .getAllByRole("link", { name: "過去の対戦成績 →" })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/h2h/japan-vs-wales", "/h2h/japan-vs-wales"]);
    expect(matchesMocks.countHeadToHeadMatches).toHaveBeenCalledTimes(2);
    expect(matchesMocks.countHeadToHeadMatches).toHaveBeenCalledWith(
      "japan",
      "wales",
    );
    expect(matchesMocks.countHeadToHeadMatches).toHaveBeenCalledWith(
      "japan",
      "ireland",
    );
  });

  it("shows and then removes the Nations Championship finals note when a Japan finals match is added", async () => {
    const nationsCompetition = {
      ...competition,
      family: "nations-championship",
      season: "2026",
      slug: "nations-championship-2026",
    };
    const novemberJapanMatch = {
      ...japanMatch,
      kickoffAt: "2026-11-21T14:10:00.000Z",
      kickoffTimeTbd: false,
      id: "japan-scotland",
    };
    competitionMocks.getCompetitionBySlug.mockResolvedValue(nationsCompetition);
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      novemberJapanMatch,
    ]);

    const note =
      "11月27〜29日のファイナルズ週末（ロンドン・トゥイッケナム）で、日本は最終順位に応じた順位決定戦をもう1試合戦います。対戦相手と日時は第6節（11月21日）の後に決まります。";
    const firstRender = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    );
    expect(screen.getByText(note)).toBeInTheDocument();
    firstRender.unmount();

    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      novemberJapanMatch,
      {
        ...novemberJapanMatch,
        id: "japan-finals",
        kickoffAt: "2026-11-28T16:40:00.000Z",
        kickoffTimeTbd: false,
      },
    ]);
    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    );
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it("does not show the finals note for another competition and handles H2H lookup errors", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    matchesMocks.listMatchesForCompetition.mockResolvedValue([japanMatch]);
    matchesMocks.countHeadToHeadMatches.mockRejectedValue(
      new Error("lookup failed"),
    );

    render(
      await SeasonPage({
        params: Promise.resolve({ competition: "pnc", season: "2026" }),
      }),
    );

    expect(screen.queryByText(/ファイナルズ週末/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "日本代表の試合" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "過去の対戦成績 →" }),
    ).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to count Japan head-to-head matches",
      expect.objectContaining({ opponentSlug: "fiji" }),
    );
    consoleError.mockRestore();
  });

  it("does not show the Japan matches block when the only Japan fixture is cancelled", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...japanMatch, id: "cancelled-japan", status: "cancelled" },
    ]);

    render(
      await SeasonPage({
        params: Promise.resolve({ competition: "six-nations", season: "2026" }),
      }),
    );

    expect(
      screen.queryByRole("heading", { name: "日本代表の試合" }),
    ).not.toBeInTheDocument();
    expect(matchesMocks.countHeadToHeadMatches).not.toHaveBeenCalled();
  });

  it("does not render the Japan match block when no scheduled Japan match exists", async () => {
    render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "six-nations",
          season: "2026",
        }),
      }),
    );

    expect(screen.queryByText("日本代表の次戦")).not.toBeInTheDocument();
  });

  it("keeps FAQ JSON-LD when the season has no matches", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});

    const { container } = render(
      await SeasonPage({
        params: Promise.resolve({
          competition: "pnc",
          season: "2027",
        }),
      }),
    );

    const faq = getFaqJsonLd(container);

    expect(screen.queryByText("日本代表の次戦")).not.toBeInTheDocument();
    expect(faq).toBeDefined();
    expect(faq?.mainEntity).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          acceptedAnswer: expect.objectContaining({
            text: "現在予定されている試合はありません。",
          }),
        }),
      ]),
    );
  });

  it("uses the information title when there are no matches and team names when cancelled fixtures identify two teams", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({});

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 大会情報・見どころ",
    });

    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, status: "cancelled" },
    ]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 大会情報・見どころ Bath・Saracens",
    });
  });

  it("uses the pre-tournament title without broadcast metadata", async () => {
    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 日程・見どころ Bath・Saracens",
    });
  });

  it("treats scheduled and cancelled matches as pre-tournament", async () => {
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      match,
      { ...match, id: "cancelled-match", status: "cancelled" },
    ]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 日程・見どころ Bath・Saracens",
    });
  });

  it("includes standings only for an active competition with standings", async () => {
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      family: "nations-championship",
      name: "Nations Championship",
      season: "2026",
      slug: "nations-championship-2026",
    });
    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      { ...match, id: "finished-match", status: "finished" },
      match,
    ]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    ).resolves.toMatchObject({
      title: "ネーションズチャンピオンシップ 2026 順位・最新結果・次戦・日程 Bath・Saracens",
    });

    standingsMocks.getStandingsForCompetition.mockResolvedValue([]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "nations-championship",
          season: "2026",
        }),
      }),
    ).resolves.toMatchObject({
      title: "ネーションズチャンピオンシップ 2026 最新結果・次戦・日程 Bath・Saracens",
    });
  });

  it("does not include standings for the pre-tournament Lipovitan Challenge Cup", async () => {
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      family: "lipovitan-challenge-cup",
      name: "Lipovitan-D Challenge Cup",
      nameJa: "リポビタンDチャレンジカップ",
      season: "2026",
      slug: "lipovitan-challenge-cup-2026",
    });
    standingsMocks.getStandingsForCompetition.mockResolvedValue([]);

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "lipovitan-challenge-cup",
          season: "2026",
        }),
      }),
    ).resolves.toMatchObject({
      title: "リポビタンDチャレンジカップ 2026 日程・見どころ Bath・Saracens",
    });
  });

  it("treats finished and cancelled matches as post-tournament and only includes recaps when present", async () => {
    const finishedMatch = {
      ...match,
      id: "finished-match",
      status: "finished",
    };

    matchesMocks.listMatchesForCompetition.mockResolvedValue([
      finishedMatch,
      { ...match, id: "cancelled-match", status: "cancelled" },
    ]);
    contentMocks.getContentStatusForMatches.mockResolvedValue({
      [finishedMatch.id]: { hasPreview: false, hasRecap: true },
    });

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 全試合結果・日本語レビュー Bath・Saracens",
    });

    contentMocks.getContentStatusForMatches.mockResolvedValue({});

    await expect(
      generateMetadata({
        params: Promise.resolve({
          competition: "premiership",
          season: "2025-26",
        }),
      }),
    ).resolves.toMatchObject({
      title: "プレミアシップ 2025-26 全試合結果 Bath・Saracens",
    });
  });

  it("keeps the Six Nations label in the description", async () => {
    competitionMocks.getCompetitionBySlug.mockResolvedValue({
      ...competition,
      family: "six-nations",
      name: "Six Nations",
      season: "2026",
      slug: "six-nations-2026",
    });

    await expect(
      generateMetadata({
        params: Promise.resolve({ competition: "six-nations", season: "2026" }),
      }),
    ).resolves.toMatchObject({
      description: expect.stringContaining("6カ国対抗"),
    });
  });
});
