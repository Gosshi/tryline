import { describe, expect, it } from "vitest";

import { getJerseyName } from "@/components/player-jersey";

describe("getJerseyName", () => {
  it.each([
    ["Levani Botia", "BOTIA"],
    ["Faf de Klerk", "DE KLERK"],
    ["Juan de la Cruz", "DE LA CRUZ"],
    ["Pablo", "PABLO"],
    ["藤原忍", "藤原忍"],
    ["田村 煕", "田村"],
    ["ショーン・スティーブンソン", "スティーブンソン"],
  ])("prints %s as %s", (name, expected) => {
    expect(getJerseyName(name)).toBe(expected);
  });
});
