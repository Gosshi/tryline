import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  getTeamColor,
  getTeamColorOrNull,
  getTeamFlag,
  getTeamFlagSvg,
  getTeamStripe,
  getTeamStripeColors,
} from "@/lib/format/team-identity";
import { getTeamKitOrNull } from "@/lib/format/team-kit";

// Production teams snapshot from specs/feat-team-colors-api.md (2026-10-05).
const productionTeamSlugs = [
  "argentina",
  "australia",
  "bath",
  "bayonne",
  "benetton",
  "blues",
  "bordeaux-begles",
  "bristol-bears",
  "brumbies",
  "bulls",
  "canada",
  "canon-eagles",
  "cardiff",
  "castres",
  "chiefs",
  "chile",
  "clermont",
  "connacht",
  "crusaders",
  "dragons",
  "edinburgh",
  "england",
  "exeter-chiefs",
  "fiji",
  "fijian-drua",
  "force",
  "france",
  "georgia",
  "glasgow-warriors",
  "gloucester",
  "grenoble",
  "harlequins",
  "highlanders",
  "honda-heat",
  "hong-kong-china",
  "hurricanes",
  "ireland",
  "italy",
  "japan",
  "kobelco-kobe-steelers",
  "kubota-spears",
  "la-rochelle",
  "leicester-tigers",
  "leinster",
  "lions",
  "lyon",
  "mitsubishi-dynaboars",
  "moana-pasifika",
  "montpellier",
  "munster",
  "namibia",
  "new-zealand",
  "newcastle-falcons",
  "northampton-saints",
  "ospreys",
  "pau",
  "perpignan",
  "portugal",
  "racing-92",
  "rebels",
  "reds",
  "ricoh-black-rams",
  "romania",
  "saitama-wild-knights",
  "sale-sharks",
  "samoa",
  "saracens",
  "scarlets",
  "scotland",
  "sharks",
  "shizuoka-blue-revs",
  "south-africa",
  "spain",
  "stade-francais",
  "stormers",
  "tokyo-suntory-sungoliath",
  "tonga",
  "toshiba-brave-lupus",
  "toulon",
  "toulouse",
  "toyota-verblitz",
  "ulster",
  "urayasu-d-rocks",
  "uruguay",
  "us-montauban",
  "usa",
  "vannes",
  "wales",
  "waratahs",
  "zebre",
  "zimbabwe",
];

describe("team identity formatter", () => {
  it("returns subdivision flags instead of a bare black flag", () => {
    expect(getTeamFlag("england")).not.toBe("🏴");
    expect(getTeamFlag("scotland")).not.toBe("🏴");
    expect(getTeamFlag("wales")).not.toBe("🏴");
  });

  it("returns the rugby fallback for unknown teams", () => {
    expect(getTeamFlag("unknown")).toBe("🏉");
  });

  it("returns country-code emoji flags for international teams", () => {
    expect(getTeamFlag("new-zealand")).toBe("🇳🇿");
    expect(getTeamFlag("south-africa")).toBe("🇿🇦");
    expect(getTeamFlag("japan")).toBe("🇯🇵");
  });

  it("returns rugby icons for club teams without SVG flags", () => {
    expect(getTeamFlag("bath")).toBe("🏉");
    expect(getTeamFlag("saracens")).toBe("🏉");
    expect(getTeamFlag("toulouse")).toBe("🏉");
    expect(getTeamFlag("leinster")).toBe("🏉");
    expect(getTeamFlag("crusaders")).toBe("🏉");
    expect(getTeamFlag("saitama-wild-knights")).toBe("🏉");
  });

  const addedFlags = [
    "canada", "chile", "georgia", "hong-kong-china", "namibia", "portugal",
    "romania", "samoa", "spain", "tonga", "uruguay", "usa", "zimbabwe",
  ];

  it.each(addedFlags)("uses the supplied SVG for %s unchanged", (slug) => {
    const svg = readFileSync(
      `docs/notes/match-figure-badges-2027-01-01/flags/${slug}.svg`,
      "utf8",
    );
    expect(getTeamFlagSvg(slug)).toMatch(/^<svg/);
    expect(getTeamFlagSvg(slug).trim()).toBe(svg.trim());
  });

  it("returns SVG flags for all 25 national teams", () => {
    for (const slug of [
      ...addedFlags,
      "argentina", "australia", "england", "fiji", "france", "ireland",
      "italy", "japan", "new-zealand", "scotland", "south-africa", "wales",
    ]) {
      expect(getTeamFlagSvg(slug)).toMatch(/^<svg/);
    }
    expect(getTeamFlagSvg("japan")).toContain('circle cx="256.5"');
    expect(getTeamFlag("canada")).toBe("🇨🇦");
  });

  it("keeps the empty SVG fallback for club and unknown teams", () => {
    expect(getTeamFlagSvg("bath")).toBe("");
    expect(getTeamFlagSvg("unknown")).toBe("");
  });

  it("returns team colors and a slate fallback for unknown teams", () => {
    expect(getTeamColor("ireland")).toBe("#009A44");
    expect(getTeamColor("new-zealand")).toBe("#000000");
    expect(getTeamColor("south-africa")).toBe("#007A4D");
    expect(getTeamColor("australia")).toBe("#FFD700");
    expect(getTeamColor("argentina")).toBe("#74ACDF");
    expect(getTeamColor("bath")).toBe("#002F6C");
    expect(getTeamColor("leicester-tigers")).toBe("#006B3F");
    expect(getTeamColor("toulouse")).toBe("#E30613");
    expect(getTeamColor("bordeaux-begles")).toBe("#5B1A7A");
    expect(getTeamColor("leinster")).toBe("#0032A0");
    expect(getTeamColor("bulls")).toBe("#00A3E0");
    expect(getTeamColor("crusaders")).toBe("#D71920");
    expect(getTeamColor("moana-pasifika")).toBe("#2E1A47");
    expect(getTeamColor("saitama-wild-knights")).toBe("#153E8A");
    expect(getTeamColor("kubota-spears")).toBe("#F28C00");
    expect(getTeamColor("shizuoka-blue-revs")).toBe("#1E88E5");
    expect(getTeamColor("unknown")).toBe("#94a3b8");
  });

  it("returns a nullable API color without changing the Web fallback", () => {
    expect(getTeamColorOrNull("japan")).toBe("#BC002D");
    expect(getTeamColorOrNull("unknown")).toBeNull();
    expect(getTeamColor("unknown")).toBe("#94a3b8");
  });

  it("covers all 91 production teams except the approved colorless Montauban", () => {
    expect(productionTeamSlugs).toHaveLength(91);
    expect(
      productionTeamSlugs.filter((slug) => getTeamColorOrNull(slug) === null),
    ).toEqual(["us-montauban"]);
  });

  it("keeps every TEAM_IDENTITY color in uppercase six-digit hex format", () => {
    const source = readFileSync("lib/format/team-identity.ts", "utf8");
    const identity = source
      .split("const TEAM_IDENTITY:")[1]
      ?.split("const TEAM_STRIPES:")[0];
    const colors = [...(identity ?? "").matchAll(/color: "([^"]+)"/g)];
    expect(colors.length).toBeGreaterThan(0);
    for (const [, color] of colors) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it.each([
    ["hong-kong-china", "#C8102E", "🇭🇰"],
    ["zimbabwe", "#006B3F", "🇿🇼"],
    ["honda-heat", "#E60012", "🏉"],
  ])(
    "adds the approved identity for %s without changing stripes",
    (slug, color, flag) => {
      expect(getTeamColorOrNull(slug)).toBe(color);
      expect(getTeamColor(slug)).toBe(color);
      expect(getTeamFlag(slug)).toBe(flag);
      expect(getTeamStripe(slug)).toBe("#94a3b8");
    },
  );

  it("returns team flag stripes and a slate fallback for unknown teams", () => {
    expect(getTeamStripe("england")).toBe(
      "linear-gradient(to bottom, #CC0000 0%, #CC0000 50%, #FFFFFF 50%, #FFFFFF 100%)",
    );
    expect(getTeamStripe("france")).toBe(
      "linear-gradient(to bottom, #002395 0%, #002395 33%, #FFFFFF 33%, #FFFFFF 67%, #ED2939 67%, #ED2939 100%)",
    );
    expect(getTeamStripe("scotland", "horizontal")).toBe(
      "linear-gradient(to right, #003F87 0%, #003F87 50%, #FFFFFF 50%, #FFFFFF 100%)",
    );
    expect(getTeamStripe("wales", "horizontal")).toBe(
      "linear-gradient(to right, #C8102E 0%, #C8102E 33%, #FFFFFF 33%, #FFFFFF 67%, #00712D 67%, #00712D 100%)",
    );
    expect(getTeamStripe("japan", "horizontal")).toBe(
      "linear-gradient(to right, #BC002D 0%, #BC002D 50%, #FFFFFF 50%, #FFFFFF 100%)",
    );
    expect(getTeamStripe("south-africa")).toBe(
      "linear-gradient(to bottom, #007A4D 0%, #007A4D 33%, #FFB612 33%, #FFB612 67%, #000000 67%, #000000 100%)",
    );
    expect(getTeamStripe("saracens")).toBe(
      "linear-gradient(to bottom, #000000 0%, #000000 50%, #EF3340 50%, #EF3340 100%)",
    );
    expect(getTeamStripe("toulouse")).toBe(
      "linear-gradient(to bottom, #E30613 0%, #E30613 100%)",
    );
    expect(getTeamStripe("leinster")).toBe(
      "linear-gradient(to bottom, #0032A0 0%, #0032A0 50%, #009A44 50%, #009A44 100%)",
    );
    expect(getTeamStripe("crusaders")).toBe(
      "linear-gradient(to bottom, #D71920 0%, #D71920 100%)",
    );
    expect(getTeamStripe("saitama-wild-knights")).toBe(
      "linear-gradient(to bottom, #153E8A 0%, #153E8A 100%)",
    );
    expect(getTeamStripe("unknown")).toBe("#94a3b8");
  });

  it("returns raw team stripe colors for generated badges", () => {
    expect(getTeamStripeColors("ireland")).toEqual([
      "#169B62",
      "#FFFFFF",
      "#F77F00",
    ]);
    expect(getTeamStripeColors("bath")).toEqual(["#002F6C", "#F7C600"]);
    expect(getTeamStripeColors("harlequins")).toEqual([
      "#1E7F3B",
      "#003087",
      "#FFD100",
      "#E91E8F",
    ]);
    expect(getTeamStripeColors("saracens")).toEqual(["#000000", "#EF3340"]);
    expect(getTeamStripeColors("unknown")).toEqual(["#94a3b8"]);
  });
});

it("has match-page kits for every production team slug", () => {
  expect(productionTeamSlugs.filter((slug) => !getTeamKitOrNull(slug))).toEqual([]);
});
