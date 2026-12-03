import { describe, expect, it } from "vitest";
import { RECAP_DEFAULT_STYLE, recapSettings, storedStyle } from "../shared/recap";

describe("recapSettings", () => {
  it("fills new settings with defaults for documents saved by older versions", () => {
    expect(recapSettings.schema.parse({ autoRecap: true, minTurns: 5 })).toMatchObject({
      minTurns: 5,
      turnsBetweenRecaps: 1,
      historyExchanges: 8,
      waitForSubagents: false,
      language: "auto",
      style: "",
    });
  });

  it("trims the writing style and limits its length", () => {
    expect(recapSettings.schema.parse({ style: "  Be terse.\n" }).style).toBe("Be terse.");
    expect(recapSettings.schema.safeParse({ style: "s".repeat(2001) }).success).toBe(false);
    expect(recapSettings.schema.safeParse({ language: "de" }).success).toBe(false);
  });

  it("stores an unedited default style as empty so it follows later defaults", () => {
    expect(storedStyle(`${RECAP_DEFAULT_STYLE}\n`)).toBe("");
    expect(storedStyle(" Be terse. ")).toBe("Be terse.");
  });

  it("rejects model ids that the CLI could read as flags or extra arguments", () => {
    const parse = (model: string) =>
      recapSettings.schema.safeParse({ generator: { provider: "claude", model } }).success;
    expect(parse("haiku")).toBe(true);
    expect(parse("anthropic/claude-haiku-4.5")).toBe(true);
    expect(parse("--dangerously-skip-permissions")).toBe(false);
    expect(parse("haiku --tools all")).toBe(false);
  });
});
