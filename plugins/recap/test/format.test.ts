import { PluginTranslationRuntime } from "@getpaseo/plugin/client/host";
import { describe, expect, it } from "vitest";
import { describePlan, pillPresentation, relativeTime } from "../client/format";
import { localizeRecapError, messages, type Translate } from "../client/messages";
import type { RecapView } from "../shared/recap";
import { makeRecap } from "./fixtures";

const english = new PluginTranslationRuntime({ getLocale: () => "en", subscribe: () => () => {} });
const t: Translate = (key, ...args) => english.t(messages, key, ...args);

const NOW = Date.parse("2026-10-07T12:00:00.000Z");
const base: RecapView = { agentId: "a", state: "idle", recap: null, previous: [], error: null };

describe("relativeTime", () => {
  it("formats minutes, hours, and days", () => {
    expect(relativeTime("2026-10-07T11:59:30.000Z", NOW, t)).toBe("now");
    expect(relativeTime("2026-10-07T11:57:00.000Z", NOW, t)).toBe("3m");
    expect(relativeTime("2026-10-07T09:00:00.000Z", NOW, t)).toBe("3h");
    expect(relativeTime("2026-10-03T12:00:00.000Z", NOW, t)).toBe("4d");
  });
});

describe("pillPresentation", () => {
  it("shows the pill before the first recap so one can be generated", () => {
    const pill = pillPresentation(undefined, NOW);
    expect({ ...pill, label: english.resolve(pill.label) }).toMatchObject({ visible: true, label: "Recap", busy: false });
  });

  it("shows progress and age", () => {
    const busy = pillPresentation({ ...base, state: "generating" }, NOW);
    expect({ ...busy, label: english.resolve(busy.label) }).toMatchObject({ label: "Recap…", busy: true });
    const recap = makeRecap({ generatedAt: "2026-10-07T11:57:00.000Z", stale: true });
    const pill = pillPresentation({ ...base, recap }, NOW);
    expect({ ...pill, label: english.resolve(pill.label) }).toEqual({
      visible: true,
      label: "Recap · 3m",
      icon: "History",
      busy: false,
    });
  });
});

describe("describePlan", () => {
  it("names the exact models in plain words", () => {
    expect(
      describePlan({
        perProvider: [
          { provider: "claude", model: "haiku" },
          { provider: "opencode", model: null },
        ],
        fallback: [
          { provider: "claude", model: "haiku" },
          { provider: "codex", model: "gpt-6-luna" },
        ],
      }, t),
    ).toBe(
      "Claude agents: Claude haiku. OpenCode agents: OpenCode default model. Other agents, or if that fails: Claude haiku, then Codex gpt-6-luna.",
    );
    expect(describePlan({ perProvider: [], fallback: [{ provider: "claude", model: "sonnet" }] }, t)).toBe("Claude sonnet.");
    expect(describePlan({ perProvider: [], fallback: [] }, t)).toMatch(/No supported model/);
  });
});

it("translates contributor labels and model errors in regional Spanish", () => {
  const spanish = new PluginTranslationRuntime({ getLocale: () => "es-MX", subscribe: () => () => {} });
  const translate: Translate = (key, ...args) => spanish.t(messages, key, ...args);
  const recap = makeRecap({ generatedAt: "2026-10-07T11:57:00.000Z" });
  const pill = pillPresentation({ ...base, recap }, NOW);
  expect(spanish.resolve(pill.label)).toBe("Resumen · 3 min");
  expect(spanish.resolve(pill.label, "en")).toBe("Recap · 3m");
  expect(relativeTime(recap.generatedAt, NOW, translate, "past")).toBe("Hace 3 min");
  expect(localizeRecapError("There is no conversation to recap yet.", translate)).toBe(
    "Todavía no hay conversación para resumir.",
  );
  spanish.dispose();
});

it("resolves pill labels in Japanese and Arabic", () => {
  const recap = makeRecap({ generatedAt: "2026-10-07T11:57:00.000Z" });
  const pill = pillPresentation({ ...base, recap }, NOW);
  for (const [locale, label] of [["ja", "要約 · 3分"], ["ar", "ملخص · 3 د"]]) {
    const runtime = new PluginTranslationRuntime({ getLocale: () => locale, subscribe: () => () => {} });
    expect(runtime.resolve(pill.label)).toBe(label);
    runtime.dispose();
  }
});
