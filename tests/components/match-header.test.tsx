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
    expect(container).toHaveTextContent("2026-10-09 (金) 時刻未定");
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
      expect(screen.getByText("2027-02-07 (日) 00:00 JST")).toBeInTheDocument();
      expect(container.querySelectorAll("time")).toHaveLength(1);
      if (venue) {
        expect(screen.getByText(venue)).toBeInTheDocument();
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
      expect(screen.getByText("2026-08-15 (土) 14:00 JST")).toBeInTheDocument();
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

  it("uses both team colors in the score hero background", () => {
    const { container } = render(<MatchHeader match={match} />);
    const hero = container.querySelector("section");

    expect(hero).toHaveStyle("--team-home: #00804c");
    expect(hero).toHaveStyle("--team-away: #1f3f93");
    expect(hero?.getAttribute("style")).toContain("#00804c");
    expect(hero?.getAttribute("style")).toContain("#1f3f93");
  });

  it("renders separate team faces and the ink score box for unknown teams", () => {
    const { container } = render(
      <MatchHeader
        match={{
          ...match,
          homeTeam: { ...match.homeTeam, slug: "unknown-home" },
          awayTeam: { ...match.awayTeam, slug: "unknown-away" },
          homeScore: 24,
          awayScore: 18,
          status: "finished",
        }}
      />,
    );
    expect(container.querySelector("section")).toHaveStyle(
      "--team-home: #475467",
    );
    expect(container.querySelector("section")).toHaveStyle(
      "--team-away: #ffffff",
    );
    const panels = container.querySelector("section > [aria-hidden]")!;
    expect(panels.children[0]).toHaveStyle("background-color: #475467");
    expect(panels.children[1]).toHaveStyle("background-color: #ffffff");
    expect(screen.getByText("24").closest("div")).toHaveClass(
      "bg-[var(--color-ink-strong)]",
    );
  });

  it.each([
    ["australia", "#ffb81c"],
    ["france", "#1f3f93"],
    ["south-africa", "#00553b"],
    ["toulouse", "#000000"],
    ["unknown-team", "#475467"],
  ])(
    "keeps %s team text above 4.5:1 on its actual team face",
    (slug, background) => {
      const { container } = render(
        <MatchHeader
          match={{ ...match, homeTeam: { ...match.homeTeam, slug } }}
        />,
      );
      const team = container.querySelector(
        `a[href="/teams/${slug}"]`,
      )!.parentElement!;
      const color = team.style.color;
      expect(color).not.toBe("");
      const luminance = (rgb: number[]) =>
        rgb.reduce((sum, channel, index) => {
          const s = channel / 255;
          return (
            sum +
            (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) *
              [0.2126, 0.7152, 0.0722][index]!
          );
        }, 0);
      const bg = luminance(
        background
          .slice(1)
          .match(/../g)!
          .map((hex) => parseInt(hex, 16)),
      );
      const fg = luminance((color.match(/\d+/g) ?? []).map(Number));
      expect(
        (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        container.querySelector("section > [aria-hidden]")?.children,
      ).toHaveLength(2);
      if (slug === "australia") expect(color).toBe("rgb(0, 67, 47)");
      expect(team).not.toHaveClass("opacity-95");
    },
  );

  it("renders SVG flags with the team short codes", () => {
    const { container } = render(<MatchHeader match={match} />);
    const header = within(container);
    const homeCode = header.getByText("IRL");
    const awayCode = header.getByText("FRA");

    expect(homeCode).toHaveClass("font-number");
    expect(awayCode).toHaveClass("font-number");
    expect(container.querySelectorAll("svg")).toHaveLength(2);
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

  it("shows a WIN badge beside the finished-match winner", () => {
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

    expect(screen.getByText("WIN")).toBeInTheDocument();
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
        name: "YouTube でハイライトを検索",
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
        name: "YouTube でハイライトを検索",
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
      screen.getByRole("link", { name: "両者の対戦成績" }),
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
        name: "YouTube でハイライトを検索",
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
      screen.getByText(/シックスネイションズ 2027 · プレーオフ予選/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Round 0/)).not.toBeInTheDocument();
  });

  it("formats standard rounds as Japanese round labels in the subtitle", () => {
    render(<MatchHeader match={match} />);

    expect(
      screen.getAllByText(/シックスネイションズ 2027 · 第1節/).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Round 1/)).not.toBeInTheDocument();
  });

  it("keeps the complete long team name wrapping at every viewport", () => {
    render(
      <MatchHeader
        match={{
          ...match,
          awayTeam: {
            ...match.awayTeam,
            name: "Northampton Saints RFC Extended Name",
          },
        }}
      />,
    );

    expect(
      screen.getByText("Northampton Saints RFC Extended Name"),
    ).toHaveClass("max-w-full", "whitespace-normal", "break-words");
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
      expect(text).toHaveClass("text-[11px]", "text-white/80");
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

  it.each([false, true])("uses a focus ring that contrasts with the header (figure=%s)", (hasFigure) => {
    render(<MatchHeader match={finished} scoring={hasFigure ? scoring : null} headToHeadHref="/h2h/france-vs-ireland" />);
    const expected = hasFigure ? "focus-visible:ring-[var(--color-accent)]" : "focus-visible:ring-white";
    const opposite = hasFigure ? "focus-visible:ring-white" : "focus-visible:ring-[var(--color-accent)]";
    for (const name of [/J SPORTS/, /YouTube/, /両者の対戦成績/]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveClass(expected);
      expect(link).not.toHaveClass(opposite);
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
    const homeBadge = within(fallback).getByRole("img", { name: "TH" });
    const awayBadge = within(fallback).getByRole("img", { name: "BR" });
    expect(homeBadge).toBeVisible();
    expect(awayBadge).toBeVisible();
    expect(awayBadge).toHaveAttribute("width", "36");
    expect([...awayBadge.querySelectorAll("path")].map((path) => path.getAttribute("fill"))).toEqual(["#000000", "#ffffff"]);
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
    expect(container.querySelectorAll("#broadcasts")).toHaveLength(1);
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
    "preserves the previous header for %s matches",
    (status) => {
      const current = { ...finished, status };
      const { container } = render(<MatchHeader match={current}
        scoring={buildScoringFigure({ ...current, events })} />);
      expect(container.querySelector(".tl-score-box")).toBeVisible();
      expect(container.querySelector("[data-scoring-layout]")).toBeNull();
      expect(container.querySelector("[data-spoiler-fallback]")).toBeNull();
      expect(container.querySelector(".tl-score-box")).toHaveTextContent(status === "in_progress" ? "5" : "VS");
    },
  );
});
