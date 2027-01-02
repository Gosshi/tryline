import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("vercel.json", () => {
  it("deploys main only, including branches whose names contain a slash", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));

    expect(config.git.deploymentEnabled).toEqual({ "**": false, main: true });
  });
});
