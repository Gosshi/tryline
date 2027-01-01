import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { getTeamBadgeText, getTeamKitOrNull, resolveMatchKits } from "@/lib/format/team-kit";

const spec = readFileSync("specs/feat-match-scoring-figure.md", "utf8");
const rows = [
  ...spec.matchAll(
    /^\| `([a-z0-9-]+)` \| ([^|]+?) \| `(#[\da-f]{6})` \| `(#[\da-f]{6})` \|$/gm,
  ),
];

function referenceOklab(hex: string): number[] {
  const rgb = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const multiply = (matrix: number[][], vector: number[]) =>
    matrix.map((row) =>
      row.reduce((sum, value, i) => sum + value * vector[i]!, 0),
    );
  const lms = multiply(
    [
      [0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005],
    ],
    rgb,
  );
  return multiply(
    [
      [0.2104542553, 0.793617785, -0.0040720468],
      [1.9779984951, -2.428592205, 0.4505937099],
      [0.0259040371, 0.7827717662, -0.808675766],
    ],
    lms.map(Math.cbrt),
  );
}

describe("team kits", () => {
  it("gives all 12 League One clubs distinct badge text and keeps other short codes", () => {
    const expected = {
      "saitama-wild-knights": "WK", "kubota-spears": "SP", "toyota-verblitz": "TV",
      "tokyo-suntory-sungoliath": "SG", "kobelco-kobe-steelers": "KS",
      "toshiba-brave-lupus": "BL", "urayasu-d-rocks": "DR", "canon-eagles": "YE",
      "mitsubishi-dynaboars": "DB", "ricoh-black-rams": "BR",
      "shizuoka-blue-revs": "SBR", "honda-heat": "TH",
    };
    const labels = Object.keys(expected).map((slug) => getTeamBadgeText(slug, "XXX"));
    expect(labels).toEqual(Object.values(expected));
    expect(new Set(labels).size).toBe(12);
    expect(getTeamBadgeText("leinster", "LEI")).toBe("LEI");
    expect(getTeamBadgeText("unknown", "ABCD")).toBe("ABCD");
  });

  it("matches every six-digit kit color and label in the specification", () => {
    expect(rows).toHaveLength(91);
    expect(new Set(rows.map((row) => row[1])).size).toBe(91);
    for (const [, slug, label, ground, accent] of rows) {
      expect(getTeamKitOrNull(slug!), slug).toEqual({ label, ground, accent });
    }
  });

  it("separates the grounds of all 8,190 ordered matchups", () => {
    const unresolved: string[] = [];
    let checked = 0;
    for (const [, home] of rows) {
      for (const [, away] of rows) {
        if (home === away) continue;
        const resolved = resolveMatchKits(home!, away!);
        const a = referenceOklab(resolved.home.ground);
        const b = referenceOklab(resolved.away.ground);
        const distance = Math.hypot(...a.map((value, i) => value - b[i]!));
        if (distance < 0.2 || (a[0]! < 0.3 && b[0]! < 0.3)) {
          unresolved.push(`${home} vs ${away}`);
        }
        checked++;
      }
    }
    expect(checked).toBe(8190);
    expect(unresolved).toEqual([]);
  });

  it("keeps New Zealand and South Africa in their original kits", () => {
    expect(resolveMatchKits("new-zealand", "south-africa")).toMatchObject({
      home: getTeamKitOrNull("new-zealand"),
      away: getTeamKitOrNull("south-africa"),
      dashAwayLine: false,
    });
  });

  it.each([
    { home: "wales", away: "japan", accent: "#bf1a2f", dashed: true },
    { home: "japan", away: "wales", accent: "#c8102e", dashed: true },
    {
      home: "honda-heat",
      away: "ricoh-black-rams",
      accent: "#000000",
      dashed: true,
    },
  ])(
    "swaps the away kit for $home vs $away",
    ({ home, away, accent, dashed }) => {
      expect(resolveMatchKits(home, away)).toMatchObject({
        home: getTeamKitOrNull(home),
        away: { ground: "#ffffff", accent },
        dashAwayLine: dashed,
      });
    },
  );

  it("swaps Racing 92 at home when the away swap cannot resolve the clash", () => {
    expect(resolveMatchKits("racing-92", "bayonne")).toMatchObject({
      home: { ground: "#12305e", accent: "#8fcdec" },
      away: getTeamKitOrNull("bayonne"),
    });
  });

  it("uses readable ink for Argentina and white outlines for dark balls", () => {
    expect(resolveMatchKits("argentina", "england")).toMatchObject({
      home: {
        nameColor: "#17191f",
        ballTextColor: "#17191f",
        ballStroke: "#ffffff",
      },
      away: {
        ballTextColor: "#ffffff",
        ballStroke: "#ffffff",
        lineColor: "#c8102e",
      },
    });
  });

  it("resolves two unregistered teams with the same swap rules", () => {
    expect(getTeamKitOrNull("__proto__")).toBeNull();
    expect(resolveMatchKits("unknown-home", "unknown-away")).toMatchObject({
      home: { ground: "#475467", accent: "#ffffff", label: null },
      away: { ground: "#ffffff", accent: "#475467", label: null },
    });
  });
});
