// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MatchHeader } from "@/components/match-header";
import { MatchSpoilerBoundary } from "@/components/match-spoiler-boundary";
import { TouchlineMotion } from "@/components/touchline-motion";
import { buildScoringFigure } from "@/lib/format/scoring-figure";
import { writeSpoilerGuard } from "@/lib/spoiler-guard";

import type { MatchDetail } from "@/lib/db/queries/matches";

const match: MatchDetail = {
  awayScore: null,
  awayTeam: {
    englishName: null,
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
    englishName: null,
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

afterEach(() => {
  cleanup();
});

describe("MatchHeader", () => {
  it("hides placeholder times in both JST and local labels", () => {
    const { container } = render(
      <MatchHeader
        match={{
          ...match,
          kickoffAt: "2026-10-09T00:00:00.000Z",
          kickoffTimeTbd: true,
          venue: "Twickenham Stadium, London",
        }}
      />,
    );
    expect(container).toHaveTextContent("10月9日(金)時刻未定");
    expect(container).not.toHaveTextContent("09:00");
    expect(container).not.toHaveTextContent("01:00");
  });

  it.each([
    null,
    "",
    "Nonexistent Stadium",
    "Prince Chichibu Memorial Rugby Ground (Tokyo)",
  ])(
    "omits local time for %s while preserving JST and the venue label",
    (venue) => {
      const { container } = render(<MatchHeader match={{ ...match, venue }} />);

      expect(screen.queryByText(/^現地 /)).not.toBeInTheDocument();
      expect(container.querySelector("time")).toHaveTextContent(
        "2月7日(日)00:00日本時間",
      );
      expect(container.querySelectorAll("time")).toHaveLength(1);
      if (venue) {
        expect(
          screen.getByText(
            venue.startsWith("Prince") ? "秩父宮ラグビー場" : venue,
          ),
        ).toBeInTheDocument();
      }
    },
  );

  it.each(["australia", "spain", "tonga", "chile", "georgia", "england"])(
    "uses Townsville local time for home team %s at a neutral venue",
    (slug) => {
      render(
        <MatchHeader
          match={{
            ...match,
            homeTeam: { ...match.homeTeam, slug },
            kickoffAt: "2026-08-15T05:00:00.000Z",
            kickoffTimeTbd: false,
            venue: "North Queensland Stadium, Townsville[17]",
          }}
        />,
      );

      expect(
        screen.getByText(/^現地 2026-08-15 \(Sat\) 15:00 (AEST|GMT\+10)$/),
      ).toBeInTheDocument();
      expect(screen.getByText("8月15日(土)").closest("time")).toHaveTextContent(
        "14:00日本時間",
      );
      expect(
        screen.getByText("North Queensland Stadium, Townsville"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/BST/)).not.toBeInTheDocument();
    },
  );

  it.each([
    ["2026-01-15T05:00:00.000Z", /^現地 2026-01-15 \(Thu\) 05:00 GMT$/],
    [
      "2026-08-15T05:00:00.000Z",
      /^現地 2026-08-15 \(Sat\) 06:00 (BST|GMT\+1)$/,
    ],
  ])("preserves London's seasonal offset at %s", (kickoffAt, localTime) => {
    render(
      <MatchHeader
        match={{ ...match, kickoffAt, venue: "Twickenham Stadium, London" }}
      />,
    );

    expect(screen.getByText(localTime)).toBeInTheDocument();
  });

  it("renders one screen-reader-only h1 for the match name", () => {
    const { container } = render(<MatchHeader match={match} />);

    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Ireland 対 France",
      }),
    ).toHaveClass("sr-only", "font-heading");
  });

  it("draws both team colors with the flags or shields", () => {
    const { container, rerender } = render(<MatchHeader match={match} />);
    const figure = container.querySelector("[data-pitch-figure=panorama]")!;
    expect(figure.innerHTML).toContain("#00804c");
    expect(figure.innerHTML).toContain("#1f3f93");
    expect(figure.querySelectorAll(":scope > .tl-pitch-mark > svg")).toHaveLength(2);

    rerender(
      <MatchHeader
        match={{
          ...match,
          homeTeam: { ...match.homeTeam, name: "知らないチーム", slug: "unknown" },
        }}
      />,
    );
    const unknown = container.querySelector("[data-pitch-figure=panorama]")!;
    expect(unknown.innerHTML).toContain("#475467");
    expect(unknown).toHaveTextContent("知らないチーム");
  });

  it.each([
    ["scheduled", true],
    ["in_progress", true],
    ["finished", false],
    ["postponed", false],
    ["cancelled", false],
  ] as const)("shows the ball for %s: %s", (status, visible) => {
    const { container } = render(<MatchHeader match={{ ...match, status }} />);
    expect(container.querySelector("ellipse") !== null).toBe(visible);
  });

  it.each([
    ["finished", "試合終了"],
    ["postponed", "延期"],
    ["cancelled", "中止"],
  ] as const)("labels a %s match without a score", (status, label) => {
    render(<MatchHeader match={{ ...match, status }} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText("2月7日(日) 00:00")).toBeInTheDocument();
  });

  it("shrinks long names so that they stay between the edge and the post", () => {
    const { container } = render(
      <MatchHeader
        match={{
          ...match,
          homeTeam: { ...match.homeTeam, name: "ニュージーランド" },
        }}
      />,
    );
    const name = container.querySelector(
      "[data-pitch-figure=narrow] > .tl-pitch-mark > text",
    )!;
    expect(name).toHaveTextContent("ニュージーランド");
    expect(Number(name.getAttribute("font-size")) * 8).toBeLessThanOrEqual(126);
  });

  it("does not restart the figure when the header renders again", () => {
    const { container, rerender } = render(<MatchHeader match={match} />);
    const ball = container.querySelector(".tl-kick-x");
    rerender(<MatchHeader match={{ ...match }} />);
    expect(ball).not.toBeNull();
    expect(container.querySelector(".tl-kick-x")).toBe(ball);
  });

  it("opens the calendar subscription only for scheduled matches", () => {
    const calendarSubscription = { feed: "six-nations-2027", subject: "大会" };
    const { rerender } = render(
      <MatchHeader
        calendarSubscription={calendarSubscription}
        countdownLabel="あと7日"
        match={match}
      />,
    );
    expect(screen.getByText("カレンダーに追加").closest("details")).not.toBeNull();
    expect(screen.getByText("iPhone・Mac")).toHaveAttribute(
      "href",
      expect.stringContaining("six-nations-2027.ics"),
    );
    expect(screen.getByText(/^あと\d+日 \d\d:\d\d:\d\d$|^キックオフ$/)).toBeInTheDocument();

    rerender(
      <MatchHeader
        calendarSubscription={calendarSubscription}
        match={{ ...match, awayScore: 1, homeScore: 2, status: "finished" }}
      />,
    );
    expect(screen.queryByText("カレンダーに追加")).not.toBeInTheDocument();
  });

  it("shows live scores for an in-progress match", () => {
    render(
      <MatchHeader
        match={{
          ...match,
          awayScore: 10,
          homeScore: 12,
          status: "in_progress",
        }}
      />,
    );

    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("LIVE")).toBeInTheDocument();
  });

  it("hides finished scores behind spoiler guard until clicked", () => {
    writeSpoilerGuard(true);
    render(
      <MatchHeader
        match={{
          ...match,
          awayScore: 18,
          homeScore: 24,
          status: "finished",
        }}
      />,
    );

    expect(screen.getByText("24")).not.toBeVisible();
    expect(screen.getByText("18")).not.toBeVisible();

    fireEvent.click(
      screen.getByRole("button", { name: "タップして結果を見る" }),
    );

    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("18")).toBeInTheDocument();
  });

  it("shows a YouTube highlight search link only for finished matches", () => {
    const { rerender } = render(<MatchHeader match={match} />);

    expect(
      screen.queryByRole("link", {
        name: "ハイライトを探す",
      }),
    ).not.toBeInTheDocument();

    rerender(
      <MatchHeader
        match={{
          ...match,
          awayScore: 28,
          homeScore: 31,
          status: "finished",
        }}
      />,
    );

    expect(
      screen.getByRole("link", {
        name: "ハイライトを探す",
      }),
    ).toHaveAttribute(
      "href",
      "https://www.youtube.com/results?search_query=Ireland%20vs%20France%202027%20highlights",
    );
  });

  it("renders an H2H link when a stored matchup URL is provided", () => {
    render(
      <MatchHeader headToHeadHref="/h2h/france-vs-ireland" match={match} />,
    );

    expect(
      screen.getByRole("link", { name: "対戦成績" }),
    ).toHaveAttribute("href", "/h2h/france-vs-ireland");
  });

  it("renders a broadcast section with service links when broadcasts are provided", () => {
    const { container } = render(
      <MatchHeader
        match={{
          ...match,
          broadcasts: [
            {
              displayOrder: 0,
              kind: "tv",
              scope: "match",
              serviceName: "WOWOW プライム",
              sourceUrl: "https://source.example.com",
              url: "https://example.com/wowow",
              verifiedAt: "2026-07-15T12:00:00.000Z",
            },
            {
              displayOrder: 1,
              kind: "streaming",
              scope: "match",
              serviceName: "J SPORTS オンデマンド",
              sourceUrl: null,
              url: "https://example.com/jsports",
              verifiedAt: "2026-07-16T12:00:00.000Z",
            },
          ],
        }}
      />,
    );

    const section = container.querySelector("#broadcasts");

    expect(section).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "視聴方法" }),
    ).toBeInTheDocument();
    expect(screen.getByText("放送")).toBeInTheDocument();
    expect(screen.getByText("配信")).toBeInTheDocument();
    expect(screen.getByText("確認日: 7/16")).toBeInTheDocument();
    expect(
      screen.queryByText("https://source.example.com"),
    ).not.toBeInTheDocument();

    const tvLink = screen.getByRole("link", { name: /WOWOW プライム/ });
    const streamingLink = screen.getByRole("link", {
      name: /J SPORTS オンデマンド/,
    });

    expect(tvLink).toHaveAttribute("href", "https://example.com/wowow");
    expect(tvLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(tvLink).toHaveAttribute("target", "_blank");
    expect(streamingLink).toHaveAttribute(
      "href",
      "https://example.com/jsports",
    );
    expect(streamingLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(streamingLink).toHaveAttribute("target", "_blank");
  });

  it("does not render a broadcast section or placeholder when broadcasts are empty", () => {
    const { container } = render(
      <MatchHeader
        match={{
          ...match,
          broadcastJpUrl: "https://example.com/legacy",
          broadcasts: [],
        }}
      />,
    );

    expect(container.querySelector("#broadcasts")).not.toBeInTheDocument();
    expect(screen.queryByText("視聴方法")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /視聴する/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("https://example.com/legacy"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("視聴情報なし")).not.toBeInTheDocument();
  });

  it("uses display name overrides for EN pages", () => {
    render(
      <MatchHeader
        awayDisplayName="Les Bleus"
        homeDisplayName="Irish Rugby"
        language="en"
        match={{
          ...match,
          awayScore: 28,
          homeScore: 31,
          status: "finished",
        }}
      />,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Irish Rugby vs Les Bleus",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Irish Rugby" })).toHaveAttribute(
      "href",
      "/teams/ireland",
    );
    expect(
      screen.getByRole("link", {
        name: "Find highlights",
      }),
    ).toHaveAttribute(
      "href",
      "https://www.youtube.com/results?search_query=Irish%20Rugby%20vs%20Les%20Bleus%202027%20highlights",
    );
  });

  it("formats round zero as a playoff qualifier in the subtitle", () => {
    render(
      <MatchHeader
        match={{
          ...match,
          round: 0,
        }}
      />,
    );

    expect(
      screen.getByText("プレーオフ予選"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Round 0/)).not.toBeInTheDocument();
  });

  it("formats standard rounds as Japanese round labels in the subtitle", () => {
    render(<MatchHeader match={match} />);

    expect(
      screen.getByRole("link", { name: "シックス・ネーションズ 2027" }),
    ).toHaveAttribute("href", "/c/six-nations/2027");
    expect(screen.getByText("第1節")).toBeInTheDocument();
    expect(screen.queryByText(/Round 1/)).not.toBeInTheDocument();
  });

  it("keeps the complete long team name outside the figure", () => {
    const name = "Northampton Saints RFC Extended Name";
    render(
      <MatchHeader
        match={{ ...match, awayTeam: { ...match.awayTeam, name } }}
      />,
    );
    expect(screen.getByRole("link", { name })).toHaveClass("break-words");
  });

  it("links both team names to the new team pages", () => {
    render(<MatchHeader match={match} />);

    expect(screen.getAllByRole("link", { name: "Ireland" })[0]).toHaveAttribute(
      "href",
      "/teams/ireland",
    );
    expect(screen.getAllByRole("link", { name: "France" })[0]).toHaveAttribute(
      "href",
      "/teams/france",
    );
  });
});

describe("MatchHeader competition broadcast explanation", () => {
  const explanation =
    "大会の全試合を中継するサービスです。チャンネル・配信ページは各サービスの番組表でご確認ください。";
  it.each([
    ["competition defaults", ["competition", "competition"], "ja", true],
    ["mixed scopes", ["competition", "match"], "ja", false],
    ["match rows", ["match"], "ja", false],
    ["English defaults", ["competition"], "en", false],
    ["empty rows", [], "ja", false],
  ] as const)("handles %s", (_label, scopes, language, visible) => {
    const broadcasts = scopes.map((scope, index) => ({
      displayOrder: index,
      kind: "streaming" as const,
      scope,
      serviceName: `Service ${index}`,
      sourceUrl: "https://example.test/announcement",
      url: `https://example.test/service-${index}`,
      verifiedAt: "2026-11-16T12:00:00Z",
    }));
    const { container } = render(
      <MatchHeader language={language} match={{ ...match, broadcasts }} />,
    );
    const text = screen.queryByText(explanation);
    if (visible) {
      expect(text).toBeInTheDocument();
      expect(text).toHaveClass("text-[var(--color-ink-muted)]");
    } else expect(text).not.toBeInTheDocument();
    if (broadcasts.length > 0) {
      const section = within(
        container.querySelector("#broadcasts") as HTMLElement,
      );
      expect(
        section.getByRole("heading", { name: "視聴方法" }),
      ).toBeInTheDocument();
      expect(section.getByText("確認日: 11/16")).toBeInTheDocument();
      expect(section.getAllByRole("link")).toHaveLength(broadcasts.length);
      for (const broadcast of broadcasts)
        expect(
          section.getByRole("link", {
            name: new RegExp(broadcast.serviceName),
          }),
        ).toHaveAttribute("href", broadcast.url);
    }
  });
});

describe("scoring figure in the match header", () => {
  const finished: MatchDetail = {
    ...match, status: "finished", homeScore: 5, awayScore: 0,
    broadcasts: [{ kind: "tv", serviceName: "J SPORTS", sourceUrl: null,
      scope: "match", url: "https://example.test", displayOrder: 0, verifiedAt: "2027-01-01T00:00:00Z" }],
  };
  const events = [{ id: "try", type: "try", minute: 20, teamId: match.homeTeamId,
    playerName: "Fixture", isPenaltyTry: false, points: null }];
  const scoring = buildScoringFigure({ ...finished, events });

  it.each([false, true])("uses a visible focus ring (figure=%s)", (hasFigure) => {
    render(<MatchHeader match={finished} scoring={hasFigure ? scoring : null} headToHeadHref="/h2h/france-vs-ireland" />);
    for (const name of [/ハイライト/, /対戦成績/]) {
      expect(screen.getByRole("link", { name })).toHaveClass("focus-visible:ring-[var(--color-accent)]");
    }
  });

  it("shows the resolved club badges in the hidden score band", () => {
    writeSpoilerGuard(true);
    const current = {
      ...finished,
      homeTeam: { englishName: null, slug: "honda-heat", name: "三重ホンダヒート", shortCode: "HND" },
      awayTeam: { englishName: null, slug: "ricoh-black-rams", name: "リコーブラックラムズ東京", shortCode: "RBR" },
    };
    const { container } = render(
      <MatchSpoilerBoundary finished>
        <MatchHeader match={current} scoring={scoring} />
      </MatchSpoilerBoundary>,
    );
    const fallback = container.querySelector<HTMLElement>("[data-spoiler-fallback]")!;
    expect(fallback).toBeVisible();
    for (const text of ["TH", "BR", "BR東京"]) {
      expect(within(fallback).getAllByText(text)).toHaveLength(2);
    }
    expect(fallback.querySelector("ellipse")).toBeNull();
    for (const shield of container.querySelectorAll("[data-scoring-badge]")) {
      expect(shield).not.toBeVisible();
    }
    expect(container.querySelectorAll("[data-scoring-badge]")).toHaveLength(4);
  });

  it("shows only the hidden score band until revealing the figure, then restores it when the guard is toggled", () => {
    writeSpoilerGuard(true);
    const { container } = render(
      <TouchlineMotion page="match">
        <MatchSpoilerBoundary finished>
          <MatchHeader match={finished} scoring={scoring} />
        </MatchSpoilerBoundary>
      </TouchlineMotion>,
    );
    const figure = container.querySelector("[data-scoring-layout=narrow]")!;
    const headline = container.querySelector("[data-scoring-headline]")!;
    const guide = screen.getByText(/ポールの間が/);
    const fallback = container.querySelector("[data-spoiler-fallback]")!;
    expect(figure).not.toBeVisible();
    expect(headline).not.toBeVisible();
    expect(guide).not.toBeVisible();
    expect(fallback).toBeVisible();
    expect(fallback.querySelector('[data-tl-motion="count"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "スコアを表示" }));
    expect(figure).toBeVisible();
    expect(headline).toBeVisible();
    expect(guide).toBeVisible();
    expect(fallback).not.toBeVisible();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.querySelectorAll("#broadcasts")).toHaveLength(0);
    for (const name of ["Ireland", "France"]) {
      expect(screen.getAllByRole("link", { name })).toHaveLength(1);
    }
    fireEvent.click(screen.getByRole("button", { name: "スコアを隠す オン" }));
    expect(figure).toBeVisible();
    expect(fallback).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "スコアを隠す オフ" }));
    expect(figure).not.toBeVisible();
    expect(fallback).toBeVisible();
    writeSpoilerGuard(false);
  });

  it.each(["scheduled", "in_progress", "cancelled"] as const)(
    "uses the match poster instead of the scoring figure for %s matches",
    (status) => {
      const current = { ...finished, status };
      const { container } = render(<MatchHeader match={current}
        scoring={buildScoringFigure({ ...current, events })} />);
      expect(container.querySelector("[data-pitch-figure]")).not.toBeNull();
      expect(container.querySelector("[data-scoring-layout]")).toBeNull();
      expect(container.querySelector("[data-spoiler-fallback]")).toBeNull();
      if (status === "in_progress") expect(screen.getByText("5")).toBeInTheDocument();
      else expect(screen.queryByText("5")).not.toBeInTheDocument();
    },
  );
});
