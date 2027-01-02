// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KickoffCountdown } from "@/components/kickoff-countdown";
import { ScoringReplay } from "@/components/scoring-replay";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("KickoffCountdown", () => {
  const countdown = (kickoffTimeTbd = false) => (
    <KickoffCountdown
      initialLabel="あと2日"
      kickoffAt="2027-01-04T01:00:02Z"
      kickoffTimeTbd={kickoffTimeTbd}
    />
  );

  it("keeps the day label on the server and ticks in the browser", () => {
    expect(renderToString(countdown())).toContain("あと2日");
    vi.useFakeTimers();
    vi.setSystemTime("2027-01-02T00:00:00Z");
    const { container } = render(countdown());
    expect(container).toHaveTextContent("あと2日 01:00:02");
    act(() => vi.advanceTimersByTime(1000));
    expect(container).toHaveTextContent("あと2日 01:00:01");
  });

  it("drops the days on the last day and stops at kickoff", () => {
    vi.useFakeTimers();
    vi.setSystemTime("2027-01-04T01:00:00Z");
    const { container } = render(countdown());
    expect(container).toHaveTextContent("あと 00:00:02");
    act(() => vi.advanceTimersByTime(3000));
    expect(container).toHaveTextContent("キックオフ");
  });

  it("does not invent a time for an undecided kickoff", () => {
    const { container } = render(countdown(true));
    expect(container).toHaveTextContent(/^あと2日$/);
  });
});

describe("ScoringReplay", () => {
  it("replays and then skips to the result", () => {
    const { container } = render(
      <ScoringReplay language="ja">図</ScoringReplay>,
    );
    const root = container.firstElementChild;
    fireEvent.click(screen.getByRole("button", { name: "もう一度見る" }));
    expect(root).toHaveAttribute("data-scoring-motion", "on");
    fireEvent.click(screen.getByRole("button", { name: "結果だけ見る" }));
    expect(root).toHaveAttribute("data-scoring-motion", "off");
  });
});
