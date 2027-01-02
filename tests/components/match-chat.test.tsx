// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/paywall", () => ({
  Paywall: ({ children }: { children: React.ReactNode }) => <div data-testid="paywall">{children}</div>,
}));

import { MatchChat } from "@/components/match-chat";

describe("MatchChat", () => {
  afterEach(cleanup);
  it("explains the unchanged one-question limit without a paywall", () => {
    render(<MatchChat hasFreeQuestion={false} isLoggedIn isPremium={false} matchId="match-1" />);
    expect(screen.getByText("この試合で質問できるのは1問までです。")).toBeInTheDocument();
    expect(screen.queryByTestId("paywall")).toBeNull();
    expect(screen.getByRole("textbox")).toBeDisabled();
  });

  it("discloses that answers are generated from the available match sources", () => {
    render(
      <MatchChat
        hasFreeQuestion={false}
        isLoggedIn={false}
        isPremium={false}
        matchId="match-1"
      />,
    );

    expect(
      screen.getByText(
        "試合データと公開レビューをもとに、AIが答えます。記録にないことや試合外の情報は確認できません。",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "この試合について質問する" }),
    ).toBeInTheDocument();
  });

  it("fills the question box from a suggested question without sending it", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <MatchChat hasFreeQuestion isLoggedIn isPremium={false} matchId="match-1" />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "この試合の得点の流れを教えて" }),
    );
    expect(screen.getByRole("textbox")).toHaveValue(
      "この試合の得点の流れを教えて",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("does not suggest result questions before the match", () => {
    render(
      <MatchChat
        hasFreeQuestion
        isFinished={false}
        isLoggedIn={false}
        isPremium={false}
        matchId="match-1"
      />,
    );
    expect(
      screen.getByRole("link", { name: "この試合の見どころは？" }),
    ).toHaveAttribute("href", "/auth/login");
    expect(screen.queryByText(/得点の流れ/)).not.toBeInTheDocument();
  });
});
