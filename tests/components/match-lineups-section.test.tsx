// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MatchLineupsSection } from "@/components/match-lineups-section";

import type { MatchLineupPlayer } from "@/lib/db/queries/match-lineups";

const player: MatchLineupPlayer = {
  isStarter: true,
  jerseyNumber: 10,
  playerName: "Starting Fly-half",
  playerSlug: null,
  position: "Fly-half",
  teamId: "home-team",
};

const home = { id: "home-team", name: "Ireland", shortCode: "IRL", slug: "ireland" };
const away = { id: "away-team", name: "France", shortCode: "FRA", slug: "france" };
const tryEvent = {
  id: "try",
  isPenaltyTry: false,
  minute: 12,
  playerName: "Starting Fly-half",
  points: null,
  teamId: "home-team",
  type: "try",
};

describe("MatchLineupsSection", () => {
  afterEach(cleanup);

  it("renders nothing when no lineup data is available", () => {
    const { container } = render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[]}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders starters with jersey numbers", () => {
    render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[player]}
      />,
    );

    expect(screen.getByText("出場選手")).toBeInTheDocument();
    expect(screen.queryByText("Team Sheets")).not.toBeInTheDocument();
    expect(screen.getAllByText("10")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Starting Fly-half")[0]).toBeInTheDocument();
  });

  it("uses the compact Japanese name display for lineups", () => {
    render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[{ ...player, playerName: "齋藤 直人" }]}
      />,
    );

    expect(screen.getAllByText("齋藤直人")[0]).toBeInTheDocument();
    expect(screen.queryByText("齋藤 直人")).not.toBeInTheDocument();
  });

  it("links lineup players when a player slug is available", () => {
    render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[{ ...player, playerSlug: "starting-fly-half" }]}
      />,
    );

    expect(
      screen.getAllByRole("link", { name: "Starting Fly-half" })[0],
    ).toHaveAttribute("href", "/players/starting-fly-half");
  });

  it("renders a bench divider when replacements are available", () => {
    render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[player, { ...player, isStarter: false, jerseyNumber: 21 }]}
      />,
    );

    expect(screen.getAllByText("控え")[0]).toBeInTheDocument();
  });

  it("puts both teams on the same row with the shirt number between them", () => {
    render(
      <MatchLineupsSection
        away={away}
        home={home}
        players={[
          { ...player, playerName: "Away Ten", teamId: "away-team" },
          player,
          { ...player, jerseyNumber: 9, playerName: "Away Nine", teamId: "away-team" },
        ]}
      />,
    );

    expect(
      screen.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual(["9Away Nine", "Starting Fly-half10Away Ten"]);
  });

  it("marks tries on the scorer and hides them with the score", () => {
    render(
      <MatchLineupsSection
        away={away}
        events={[tryEvent, { ...tryEvent, id: "try-2", minute: 30 }]}
        home={home}
        players={[player]}
      />,
    );

    expect(screen.getByText("トライ 2")).toHaveAttribute(
      "data-spoiler-content",
      "tries",
    );
  });

  it("does not guess the scorer when two players share the name", () => {
    render(
      <MatchLineupsSection
        away={away}
        events={[tryEvent]}
        home={home}
        players={[player, { ...player, jerseyNumber: 22 }]}
      />,
    );

    expect(screen.queryByText("トライ")).not.toBeInTheDocument();
  });
});