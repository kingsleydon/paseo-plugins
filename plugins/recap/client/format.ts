import type { PluginMessage } from "@getpaseo/plugin/client";
import { isRecapProvider, RECAP_PROVIDERS, type ModelPlan, type ModelRef, type RecapView } from "../shared/recap";
import { messages, type Translate } from "./messages";

type Age = { unit: "minutes" | "hours" | "days"; value: number };

function ageAt(iso: string, now: number): Age | null {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (!Number.isFinite(seconds) || seconds < 60) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return { unit: "minutes", value: minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 48) return { unit: "hours", value: hours };
  return { unit: "days", value: Math.round(hours / 24) };
}

export function relativeTime(iso: string, now: number, t: Translate, style: "compact" | "past" = "compact"): string {
  const age = ageAt(iso, now);
  if (!age) return t(style === "past" ? "justNow" : "now");
  const compact = t(`age.${age.unit}`, { value: age.value });
  return style === "past" ? t("ageAgo", { age: compact }) : compact;
}

export interface PillPresentation {
  visible: boolean;
  label: PluginMessage;
  /** Lucide icon name; ignored while `busy`, when the pill shows a spinner instead. */
  icon: string;
  busy: boolean;
}

export function pillPresentation(view: RecapView | undefined, now: number): PillPresentation {
  if (view?.state === "generating") return { visible: true, label: messages.message("pillBusy"), icon: "ScrollText", busy: true };
  // Shown even before the first recap, so agents that predate the plugin can get one in a tap.
  if (!view?.recap) return { visible: true, label: messages.message("recap"), icon: "ScrollText", busy: false };
  const age = ageAt(view.recap.generatedAt, now);
  return {
    visible: true,
    label: age ? messages.message(`pillAge.${age.unit}`, { value: age.value }) : messages.message("pillNow"),
    icon: view.recap.stale ? "History" : "ScrollText",
    busy: false,
  };
}

function providerLabel(provider: string): string {
  return isRecapProvider(provider) ? RECAP_PROVIDERS[provider].label : provider;
}

function modelName({ provider, model }: ModelRef, t: Translate): string {
  return t("modelLabel", { provider: providerLabel(provider), model: model ?? t("defaultModel") });
}

/** Plain-language list of the models a setting resolves to, e.g. "Claude haiku, then Codex gpt-6-luna." */
export function describePlan(plan: ModelPlan, t: Translate): string {
  const order = plan.fallback.map((ref) => modelName(ref, t)).join(t("fallbackSeparator"));
  if (plan.perProvider.length === 0) {
    return order === "" ? t("noSupportedModel") : t("fallbackOnly", { order });
  }
  const own = plan.perProvider
    .map((ref) => t("providerPlan", { provider: providerLabel(ref.provider), model: modelName(ref, t) }))
    .join(" ");
  return order === "" ? own : t("otherAgents", { own, order });
}
