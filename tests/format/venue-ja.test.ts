import { describe, expect, it } from "vitest";

import { formatVenueJa } from "@/lib/format/venue-ja";

describe("formatVenueJa", () => {
  it.each([
    ["Prince Chichibu Memorial Rugby Ground (Tokyo)", "秩父宮ラグビー場"],
    ["TBA (Tokyo)", "会場未定（東京）"],
    ["Eden Park, Auckland[a]", "Eden Park, Auckland"],
    ["constructor", "constructor"],
    [null, ""],
  ])("formats %s", (venue, expected) => {
    expect(formatVenueJa(venue)).toBe(expected);
  });
});
