import { useRpc, useSettings, useTranslation, type PluginSurfaceProps, type SettingsState } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
  TextInput,
} from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  isRecapProvider,
  MODEL_ID_PATTERN,
  RECAP_DEFAULT_STYLE,
  RECAP_LANGUAGES,
  RECAP_PROVIDERS,
  RECAP_STYLE_MAX_CHARS,
  recapModelPlanRpc,
  recapSettings,
  SETTING_RANGES,
  storedStyle,
  type GeneratorChoice,
  type GeneratorMode,
  type RecapLanguage,
  type RecapProvider,
  type RecapSettings,
} from "../shared/recap";
import { describePlan } from "./format";
import { messages, type Translate } from "./messages";

/** Typing pauses this long before a valid value is saved, so each keystroke is not a save. */
const SAVE_DELAY_MS = 600;

type ReadySettings = Extract<SettingsState<typeof recapSettings.schema>, { status: "ready" }>;
type Save = (patch: Partial<RecapSettings>) => void;
type Theme = PluginSurfaceProps["theme"];

type ModelSource = GeneratorMode | RecapProvider;

function modelSourceHint(source: ModelSource, t: Translate): string {
  const hint = isRecapProvider(source)
    ? t("fixedProviderHint", { provider: RECAP_PROVIDERS[source].label })
    : t(source === "auto" ? "autoHint" : "metadataHint");
  return hint + t("cliHint");
}

function modelSource(generator: RecapSettings["generator"]): ModelSource {
  if (typeof generator === "string") return generator;
  return isRecapProvider(generator.provider) ? generator.provider : "auto";
}

/** A provider without a model name uses its small model from Paseo's list, or the CLI default. */
function generatorFor(source: ModelSource): GeneratorMode | GeneratorChoice {
  return isRecapProvider(source) ? { provider: source } : source;
}

type Parse = (text: string) => { value: string } | { error: string };

/**
 * Saves text once it is valid and typing pauses. Invalid text stays in the field with an
 * explanation and is never saved.
 */
function useDebouncedSave(parse: Parse, onValid: (value: string) => void) {
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const onChangeText = (text: string) => {
    if (timer.current) clearTimeout(timer.current);
    const result = parse(text);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    timer.current = setTimeout(() => onValid(result.value), SAVE_DELAY_MS);
  };
  return { error, onChangeText };
}

function ValidatedInput({
  label,
  hint,
  initialValue,
  placeholder,
  disabled,
  parse,
  onValid,
}: {
  label: string;
  hint: string;
  initialValue: string;
  placeholder?: string;
  disabled: boolean;
  /** Returns the value to save, or an error message. */
  parse: Parse;
  onValid(value: string): void;
}) {
  const { error, onChangeText } = useDebouncedSave(parse, onValid);
  return (
    <SettingsInput
      label={label}
      hint={hint}
      initialValue={initialValue}
      placeholder={placeholder}
      disabled={disabled}
      error={error}
      onChangeText={onChangeText}
    />
  );
}

/** A multiline writing style. Empty uses the default, which shows as the placeholder. */
function StyleInput({ values, theme, save }: { values: RecapSettings; theme: Theme; save: Save }) {
  const { t } = useTranslation(messages);
  const [text, setText] = useState(values.style);
  const { error, onChangeText } = useDebouncedSave(
    (next) =>
      next.trim().length > RECAP_STYLE_MAX_CHARS
        ? { error: t("writingStyleError", { max: RECAP_STYLE_MAX_CHARS }) }
        : { value: next.trim() },
    (next) => save({ style: storedStyle(next) }),
  );
  const change = (next: string) => {
    setText(next);
    onChangeText(next);
  };
  return (
    <>
      <SettingsRow label={t("writingStyle")} hint={t("writingStyleHint")} error={error} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <TextInput
          multiline
          value={text}
          onChangeText={change}
          placeholder={RECAP_DEFAULT_STYLE}
          placeholderTextColor={theme.colors.foregroundMuted}
          accessibilityLabel={t("writingStyle")}
          style={{
            minHeight: 160,
            padding: 10,
            borderWidth: 1,
            borderRadius: 8,
            borderColor: error ? theme.colors.statusDanger : theme.colors.border,
            backgroundColor: theme.colors.surface1,
            color: theme.colors.foreground,
            fontSize: 14,
            lineHeight: 20,
            textAlignVertical: "top",
          }}
        />
      </View>
      {text === "" ? (
        <SettingsAction
          label={t("defaultStyle")}
          hint={t("defaultStyleHint")}
          actionLabel={t("editDefaultStyle")}
          onPress={() => change(RECAP_DEFAULT_STYLE)}
        />
      ) : null}
    </>
  );
}

function NumberInput({
  setting,
  label,
  hint,
  values,
  disabled,
  save,
}: {
  setting: keyof typeof SETTING_RANGES;
  label: string;
  hint: string;
  values: RecapSettings;
  disabled: boolean;
  save: Save;
}) {
  const { t } = useTranslation(messages);
  const { min, max } = SETTING_RANGES[setting];
  const current = values[setting];
  return (
    <ValidatedInput
      label={label}
      hint={t("numberHint", { hint, min, max })}
      initialValue={String(current)}
      disabled={disabled}
      parse={(text) => {
        const trimmed = text.trim();
        const value = Number(trimmed);
        if (!/^\d+$/.test(trimmed) || value < min || value > max) {
          return { error: t("wholeNumber", { min, max }) };
        }
        return { value: String(value) };
      }}
      onValid={(value) => save({ [setting]: Number(value) })}
    />
  );
}

function RecapSettingsForm({ settings, theme }: { settings: ReadySettings; theme: Theme }) {
  const { t } = useTranslation(messages);
  const { values } = settings;
  const languageOptions: ReadonlyArray<{ label: string; value: RecapSettings["language"] }> = [
    { label: t("sameAsConversation"), value: "auto" },
    ...Object.entries(RECAP_LANGUAGES).map(([value, { nativeName }]) => ({
      label: nativeName,
      value: value as RecapLanguage,
    })),
  ];
  const modelSourceOptions: ReadonlyArray<{ label: string; value: ModelSource }> = [
    { label: t("sameAsAgent"), value: "auto" },
    { label: t("metadataModel"), value: "metadata" },
    ...Object.entries(RECAP_PROVIDERS).map(([value, { label }]) => ({ label, value: value as RecapProvider })),
  ];
  // Debounced saves fire after later renders; always compare with and write onto the latest document.
  const latest = useRef(settings);
  latest.current = settings;
  const save: Save = (patch) => {
    const { values: currentValues, revision } = latest.current;
    const changed = (Object.keys(patch) as Array<keyof RecapSettings>).some(
      (key) => JSON.stringify(patch[key]) !== JSON.stringify(currentValues[key]),
    );
    if (changed) void latest.current.save({ ...currentValues, ...patch }, revision);
  };
  // Text fields stay editable while saving; locking them would interrupt typing.
  const disabled = settings.saving;
  const autoDisabled = disabled || !values.autoRecap;
  const autoInputDisabled = !values.autoRecap;
  const source = modelSource(values.generator);
  const model = typeof values.generator === "string" ? "" : (values.generator.model ?? "");
  const getModelPlan = useRpc(recapModelPlanRpc);
  const plan = useQuery({
    queryKey: ["paseo-recap", "models", values.generator],
    queryFn: () => getModelPlan({ generator: values.generator }),
  });

  return (
    <>
      <SettingsSection title={t("automaticRecaps")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("autoRecap")}
            hint={t("autoRecapHint")}
            value={values.autoRecap}
            disabled={disabled}
            onValueChange={(autoRecap) => save({ autoRecap })}
          />
          <NumberInput
            setting="turnsBetweenRecaps"
            label={t("everyTurns")}
            hint={t("everyTurnsHint")}
            values={values}
            disabled={autoInputDisabled}
            save={save}
          />
          <NumberInput
            setting="idleDelaySeconds"
            label={t("waitAfterTurn")}
            hint={t("waitAfterTurnHint")}
            values={values}
            disabled={autoInputDisabled}
            save={save}
          />
          <NumberInput
            setting="minTurns"
            label={t("startAfter")}
            hint={t("startAfterHint")}
            values={values}
            disabled={autoInputDisabled}
            save={save}
          />
          <SettingsSwitch
            label={t("includeSubagents")}
            hint={t("includeSubagentsHint")}
            value={values.includeSubagents}
            disabled={autoDisabled}
            onValueChange={(includeSubagents) => save({ includeSubagents })}
          />
          <SettingsSwitch
            label={t("waitForSubagents")}
            hint={t("waitForSubagentsHint")}
            value={values.waitForSubagents}
            disabled={autoDisabled}
            onValueChange={(waitForSubagents) => save({ waitForSubagents })}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("content")}>
        <SettingsCard>
          <NumberInput
            setting="historyExchanges"
            label={t("exchanges")}
            hint={t("exchangesHint")}
            values={values}
            disabled={false}
            save={save}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("model")}>
        <SettingsCard>
          <SettingsSelect
            label={t("recapModel")}
            hint={modelSourceHint(source, t)}
            value={source}
            options={modelSourceOptions}
            disabled={disabled}
            onValueChange={(next) => save({ generator: generatorFor(next) })}
          />
          {source === "auto" || source === "metadata" ? null : (
            <ValidatedInput
              // Remount per provider so the field shows the newly selected provider's model.
              key={source}
              label={t("modelName")}
              hint={t("modelNameHint")}
              initialValue={model}
              placeholder={t("modelPlaceholder")}
              disabled={false}
              parse={(text) => {
                const trimmed = text.trim();
                if (trimmed !== "" && (trimmed.length > 200 || !MODEL_ID_PATTERN.test(trimmed))) {
                  return { error: t("modelNameError") };
                }
                return { value: trimmed };
              }}
              onValid={(next) =>
                save({ generator: next === "" ? { provider: source } : { provider: source, model: next } })
              }
            />
          )}
          <SettingsRow
            label={t("willUse")}
            hint={
              plan.data
                ? describePlan(plan.data, t)
                : plan.isError
                  ? t("readModelError")
                  : t("checking")
            }
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("advanced")}>
        <SettingsCard>
          <SettingsSelect
            label={t("recapLanguage")}
            hint={t("recapLanguageHint")}
            value={values.language}
            options={languageOptions}
            disabled={disabled}
            onValueChange={(language) => save({ language })}
          />
          <StyleInput values={values} theme={theme} save={save} />
        </SettingsCard>
      </SettingsSection>
      {settings.saveError ? (
        <SettingsSection title={t("error")}>
          <SettingsCard>
            <SettingsRow label={t("saveError")} error={settings.saveError} />
          </SettingsCard>
        </SettingsSection>
      ) : null}
    </>
  );
}

export function RecapSettingsScreen({ theme }: PluginSurfaceProps) {
  const { t } = useTranslation(messages);
  const settings = useSettings(recapSettings);

  if (settings.status === "loading") {
    return <Text style={{ color: theme.colors.foregroundMuted }}>{t("loading")}</Text>;
  }
  if (settings.status === "error") {
    return <Text style={{ color: theme.colors.statusDanger }}>{t("loadError")}</Text>;
  }
  if (settings.status === "invalid") {
    return (
      <SettingsSection title={t("recap")}>
        <SettingsCard>
          <SettingsAction
            label={t("invalidSettings")}
            hint={settings.error}
            actionLabel={t("resetDefaults")}
            onPress={() => void settings.reset()}
          />
        </SettingsCard>
      </SettingsSection>
    );
  }
  return <RecapSettingsForm settings={settings} theme={theme} />;
}
