import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/og/match/[id]/route";

import type { ReactElement } from "react";

const mocks = vi.hoisted(() => ({
  getMatchById: vi.fn(),
  getMatchEventsForMatch: vi.fn(),
  image: vi.fn(),
}));

vi.mock("next/og", () => ({
  ImageResponse: vi.fn(
    (element: unknown, init: { headers: Record<string, string> }) => {
      mocks.image(element);
      return new Response("image", { headers: init.headers });
    },
  ),
}));
vi.mock("@/lib/db/queries/matches", () => ({
  getMatchById: mocks.getMatchById,
}));
vi.mock("@/lib/db/queries/match-events", () => ({
  getMatchEventsForMatch: mocks.getMatchEventsForMatch,
}));
vi.mock("@/lib/seo/google-font", () => ({
  loadGoogleFont: vi.fn(async () => null),
}));

const ID = "00000000-0000-4000-8000-000000000001";
const match = {
  awayScore: null as number | null,
  awayTeam: {
    englishName: "South Africa",
    name: "南アフリカ",
    shortCode: "RSA",
    slug: "south-africa",
  },
  awayTeamId: "away",
  competition: {
    family: "rwc",
    name: "Rugby World Cup",
    nameJa: null,
    season: "2027",
    slug: "rwc-2027",
  },
  homeScore: null as number | null,
  homeTeam: {
    englishName: "New Zealand",
    name: "ニュージーランド",
    shortCode: "NZL",
    slug: "new-zealand",
  },
  homeTeamId: "home",
  id: ID,
  kickoffAt: "2027-02-05T20:10:00.000Z",
  kickoffTimeTbd: false,
  status: "scheduled",
};
const event = (teamId: string, type: string, minute: number) => ({
  id: `${teamId}-${type}-${minute}`,
  isPenaltyTry: false,
  minute,
  playerName: "—",
  points: null,
  teamId,
  type,
});

async function request(id = ID, query = "") {
  const response = await GET(
    new Request(`https://tryline.test/api/og/match/${id}${query}`),
    { params: Promise.resolve({ id }) },
  );
  const element = mocks.image.mock.calls.at(-1)?.[0] as
    | ReactElement
    | undefined;
  const markup = element ? renderToStaticMarkup(element) : "";

  return { response, text: markup.replace(/<[^>]+>/g, "|") };
}

describe("/api/og/match/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMatchById.mockResolvedValue(match);
    mocks.getMatchEventsForMatch.mockResolvedValue([]);
  });

  it("draws the kickoff in Japanese time before the match", async () => {
    const { response, text } = await request();

    expect(text).toContain("2月6日(土)");
    expect(text).toContain("05:10");
    expect(text).toContain("日本時間");
    expect(text).toContain("南アフリカ");
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");
  });

  it("does not invent a time when the kickoff is undecided", async () => {
    mocks.getMatchById.mockResolvedValue({ ...match, kickoffTimeTbd: true });
    const { text } = await request();

    expect(text).toContain("時刻未定");
    expect(text).not.toContain("05:10");
  });

  it("does not show a score while the match is being played", async () => {
    mocks.getMatchById.mockResolvedValue({
      ...match,
      awayScore: 23,
      homeScore: 41,
      status: "in_progress",
    });
    const { text } = await request();

    expect(text).toContain("試合中");
    expect(text).not.toMatch(/41|23/);
  });

  it("shows the score and every scoring minute after the match", async () => {
    mocks.getMatchById.mockResolvedValue({
      ...match,
      awayScore: 3,
      homeScore: 10,
      status: "finished",
    });
    mocks.getMatchEventsForMatch.mockResolvedValue([
      event("home", "penalty_goal", 17),
      event("home", "try", 58),
      event("home", "conversion", 59),
      event("away", "drop_goal", 64),
    ]);
    const { response, text } = await request();

    for (const part of ["10 - 3", "17", "58", "+2", "64", "DG"])
      expect(text).toContain(part);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");
  });

  it("keeps only the score, briefly cached, when events do not add up", async () => {
    mocks.getMatchById.mockResolvedValue({
      ...match,
      awayScore: 3,
      homeScore: 10,
      status: "finished",
    });
    mocks.getMatchEventsForMatch.mockResolvedValue([event("home", "try", 58)]);
    const { response, text } = await request();

    expect(text).toContain("10 - 3");
    expect(text).not.toContain("58");
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=600");
  });

  it.each([
    ["finished", "試合終了"],
    ["postponed", "延期"],
    ["cancelled", "中止"],
  ])("labels a %s match without a score", async (status, label) => {
    mocks.getMatchById.mockResolvedValue({ ...match, status });
    expect((await request()).text).toContain(label);
  });

  it("uses English names and labels for the English page", async () => {
    const { text } = await request(ID, "?lang=en");

    expect(text).toContain("South Africa");
    expect(text).toContain("Sat 6 Feb");
    expect(text).toContain("JST");
    expect(text).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });

  it.each(["bad-id", "missing", "error"])(
    "falls back to the site image for %s",
    async (reason) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      if (reason === "missing") mocks.getMatchById.mockResolvedValue(null);
      if (reason === "error")
        mocks.getMatchById.mockRejectedValue(new Error("db"));
      const { response } = await request(reason === "bad-id" ? "x" : ID);

      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        "https://tryline.test/og-image.png",
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(mocks.image).not.toHaveBeenCalled();
    },
  );
});
