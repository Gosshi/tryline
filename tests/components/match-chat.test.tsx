// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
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
        "この回答は試合データと公開レビューをもとに AI が生成しています。記録にない事実や試合外の情報は確認できません。",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("MATCH Q&A")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "この試合について質問する" }),
    ).toBeInTheDocument();
  });
});
