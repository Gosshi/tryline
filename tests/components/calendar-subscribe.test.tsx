// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CalendarSubscribe,
  CalendarSubscribePicker,
} from "@/components/calendar-subscribe";
import { trackCtaClick } from "@/lib/analytics";
import {
  getTeamSubscription,
  JAPAN_SUBSCRIPTION,
  LEAGUE_ONE_TEAM_SLUGS,
} from "@/lib/calendar/subscribe";
import { getTeamKitOrNull } from "@/lib/format/team-kit";

vi.mock("@/lib/analytics", () => ({ trackCtaClick: vi.fn() }));

const BASE = "www.trylinerugby.com/api/calendar";
const writeText = vi.fn();
const teams = LEAGUE_ONE_TEAM_SLUGS.map((slug) =>
  getTeamSubscription({ name: getTeamKitOrNull(slug)!.label, slug }),
);

function expectFeed(feed: string) {
  const google = new URL(
    screen.getByText("Google カレンダー").getAttribute("href")!,
  );
  expect(google.origin + google.pathname).toBe(
    "https://calendar.google.com/calendar/r",
  );
  expect(google.searchParams.get("cid")).toBe(`webcal://${BASE}/${feed}.ics`);
  expect(screen.getByText("iPhone・Mac")).toHaveAttribute(
    "href",
    `webcal://${BASE}/${feed}.ics`,
  );
}

describe("CalendarSubscribe", () => {
  beforeEach(() => {
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("tracks each method once", async () => {
    render(<CalendarSubscribe location="h2h" subscription={JAPAN_SUBSCRIPTION} />);
    expectFeed("team-japan");

    for (const [text, method] of [
      ["Google カレンダー", "google"],
      ["iPhone・Mac", "apple"],
      ["URL をコピー", "copy"],
    ]) {
      vi.mocked(trackCtaClick).mockClear();
      fireEvent.click(screen.getByText(text!));
      expect(trackCtaClick).toHaveBeenCalledTimes(1);
      expect(trackCtaClick).toHaveBeenCalledWith({
        cta_id: `calendar_subscribe_${method}`,
        cta_location: "h2h",
        destination: "calendar_subscription",
        label: "team-japan",
      });
    }
    expect(await screen.findByText("コピーしました")).toBeInTheDocument();
  });

  it("keeps navigation and copying when analytics throws", async () => {
    vi.mocked(trackCtaClick).mockImplementation(() => {
      throw new Error("gtag is unavailable");
    });
    render(
      <CalendarSubscribe location="team_page" subscription={JAPAN_SUBSCRIPTION} />,
    );
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByText("iPhone・Mac").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);

    fireEvent.click(screen.getByText("URL をコピー"));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`https://${BASE}/team-japan.ics`),
    );
  });

  it("shows a selectable URL when copying fails", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render(
      <CalendarSubscribe location="h2h" subscription={JAPAN_SUBSCRIPTION} />,
    );
    fireEvent.click(screen.getByText("URL をコピー"));
    expect(await screen.findByLabelText("カレンダーの URL")).toHaveValue(
      `https://${BASE}/team-japan.ics`,
    );
  });

  it("switches the heading and links between Japan, a club and all matches", () => {
    render(<CalendarSubscribePicker teams={teams} />);
    expect(screen.getAllByRole("option")).toHaveLength(13);
    expectFeed("team-japan");

    fireEvent.change(screen.getByLabelText("リーグワンのチーム"), {
      target: { value: "team-saitama-wild-knights" },
    });
    expect(screen.getByRole("heading")).toHaveTextContent(
      `${getTeamKitOrNull("saitama-wild-knights")!.label}の試合を`,
    );
    expectFeed("team-saitama-wild-knights");

    fireEvent.click(screen.getByRole("button", { name: "全大会" }));
    expect(screen.getByRole("heading")).toHaveTextContent("全大会の試合を");
    expectFeed("all");
  });

  it("includes the Japan link in the server HTML", () => {
    expect(renderToString(<CalendarSubscribePicker teams={teams} />)).toContain(
      `href="webcal://${BASE}/team-japan.ics"`,
    );
  });
});
