import {
  usePaseo,
  useRpc,
  useSettings,
  useTranslation,
  type PluginSurfaceProps,
  type SettingsState,
} from "@getpaseo/plugin/client";
import {
  copyText,
  Icon,
  Modal,
  TextInput as ModalTextInput,
  SettingsAction,
  SettingsCard,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  LABEL_MAX_LENGTH,
  MAX_PROMPTS,
  QuickPromptSchema,
  quickPromptsSettings,
  type PromptDisplay,
  type QuickPrompt,
} from "../shared/prompts";
import { createAutosave, draftKey, orphanedDrafts, type Autosave, type AutosaveState, type Field } from "./autosave";
import { movePrompt, setDisplay, setSendRightAway, settingsContract, type SettingsDoc } from "./edits";
import { followPromptChanges } from "./follow";
import { messages, promptIssueMessage, type Translate } from "./messages";
import { exportPrompts, importPrompts, parseImport } from "./transfer";

type Settings = SettingsState<typeof quickPromptsSettings.schema>;
type Theme = PluginSurfaceProps["theme"];

/** The first validation message for one field, or `null` when it would save. */
function fieldError(field: Field, value: string, t: Translate): string | null {
  const issue = QuickPromptSchema.shape[field].safeParse(value).error?.issues[0];
  return issue ? promptIssueMessage(field, issue.code, t) : null;
}

const LINE_HEIGHT = 20;
/** The prompt input grows with its text up to this many lines, then scrolls. */
const MAX_LINES = 5;

function useStyles(theme: Theme, compact: boolean) {
  return useMemo(
    () => ({
      intro: { color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 18 },
      caption: { color: theme.colors.foregroundMuted, fontSize: 12 },
      message: { color: theme.colors.foreground },
      status: { color: theme.colors.foregroundMuted, fontSize: 13 },
      statusError: { color: theme.colors.statusDanger, fontSize: 13 },
      editor: { paddingHorizontal: compact ? 12 : 16, paddingVertical: 8 },
      row: { paddingHorizontal: compact ? 12 : 16, paddingVertical: 8, gap: 6 },
      line: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 6 },
      labelColumn: compact ? { flex: 1 } : { width: 160 },
      textColumn: compact ? {} : { flex: 1 },
      field: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      input: { padding: 0, color: theme.colors.foreground, fontSize: 14, lineHeight: LINE_HEIGHT },
      error: { color: theme.colors.statusDanger, fontSize: 12, marginTop: 2 },
      actions: { flexDirection: "row" as const, gap: 2, paddingTop: 3 },
      iconButton: {
        width: 28,
        height: 28,
        borderRadius: 6,
        alignItems: "center" as const,
        justifyContent: "center" as const,
      },
      addButton: {
        height: 34,
        paddingHorizontal: 12,
        borderRadius: 6,
        justifyContent: "center" as const,
        backgroundColor: theme.colors.accent,
      },
      addText: { color: theme.colors.accentForeground, fontSize: 13 },
      secondaryButton: {
        height: 34,
        paddingHorizontal: 12,
        borderRadius: 6,
        justifyContent: "center" as const,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      dangerText: { color: theme.colors.statusDanger, fontSize: 13 },
      modalActions: { flexDirection: "row" as const, justifyContent: "flex-end" as const, gap: 8 },
      disabled: { opacity: 0.4 },
      tipPrompt: { color: theme.colors.foreground, fontSize: 13, lineHeight: 18 },
    }),
    [theme, compact],
  );
}

type Styles = ReturnType<typeof useStyles>;

function IconButton({
  icon,
  accessibilityLabel,
  color,
  disabled,
  busy,
  styles,
  onPress,
}: {
  icon: string;
  accessibilityLabel: string;
  color: string;
  disabled?: boolean;
  busy?: boolean;
  styles: Styles;
  onPress(): void;
}) {
  const inactive = Boolean(disabled || busy);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy: Boolean(busy) }}
      disabled={inactive}
      hitSlop={6}
      onPress={onPress}
      style={disabled ? [styles.iconButton, styles.disabled] : styles.iconButton}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : <Icon name={icon} size={16} color={color} />}
    </Pressable>
  );
}

/** A bordered input with its validation error underneath when there is one. */
function CompactInput({
  field,
  value,
  error,
  accessibilityLabel,
  style,
  theme,
  styles,
  onChangeText,
  onBlur,
}: {
  field: Field;
  value: string;
  error: string | null;
  accessibilityLabel: string;
  style: StyleProp<ViewStyle>;
  theme: Theme;
  styles: Styles;
  onChangeText(text: string): void;
  onBlur?(): void;
}) {
  const { t } = useTranslation(messages);
  const multiline = field === "text";
  // The input has no padding of its own, so its content height is the height of its text.
  const [contentHeight, setContentHeight] = useState(LINE_HEIGHT);
  const maxHeight = LINE_HEIGHT * MAX_LINES;
  const height = multiline ? Math.min(Math.max(contentHeight, LINE_HEIGHT), maxHeight) : LINE_HEIGHT;
  return (
    <View style={style}>
      <View style={styles.field}>
        <TextInput
          multiline={multiline}
          scrollEnabled={multiline && contentHeight > maxHeight}
          accessibilityLabel={accessibilityLabel}
          value={value}
          placeholder={multiline ? t("promptPlaceholder") : t("labelPlaceholder")}
          placeholderTextColor={theme.colors.foregroundMuted}
          onChangeText={onChangeText}
          onBlur={onBlur}
          onContentSizeChange={multiline ? (event) => setContentHeight(event.nativeEvent.contentSize.height) : undefined}
          style={[styles.input, { height }]}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** One line on wide layouts; on compact ones the label and actions, then the prompt underneath. */
function PromptRow({
  compact,
  label,
  text,
  actions,
  styles,
}: {
  compact: boolean;
  label: ReactNode;
  text: ReactNode;
  actions: ReactNode;
  styles: Styles;
}) {
  if (compact) {
    return (
      <View style={styles.row}>
        <View style={styles.line}>
          {label}
          {actions}
        </View>
        {text}
      </View>
    );
  }
  return (
    <View style={[styles.row, styles.line]}>
      {label}
      {text}
      {actions}
    </View>
  );
}

function PromptEditor({
  prompt,
  index,
  count,
  compact,
  state,
  store,
  theme,
  styles,
}: {
  prompt: QuickPrompt;
  index: number;
  count: number;
  compact: boolean;
  state: AutosaveState;
  store: Autosave;
  theme: Theme;
  styles: Styles;
}) {
  const { t } = useTranslation(messages);
  const name = prompt.label || t("unnamedPrompt", { number: index + 1 });
  const input = (field: Field, accessibilityLabel: string) => {
    const draft = state.drafts.get(draftKey(prompt.id, field));
    return (
      <CompactInput
        field={field}
        value={draft?.text ?? prompt[field]}
        error={draft?.showError ? fieldError(field, draft.text, t) : null}
        accessibilityLabel={accessibilityLabel}
        style={field === "label" ? styles.labelColumn : styles.textColumn}
        theme={theme}
        styles={styles}
        onChangeText={(text) => store.setDraft(prompt.id, field, text)}
        onBlur={() => store.submit(prompt.id, field)}
      />
    );
  };
  return (
    <PromptRow
      compact={compact}
      styles={styles}
      label={input("label", t("labelFor", { name }))}
      text={input("text", t("promptFor", { name }))}
      actions={
        <View style={styles.actions}>
          <IconButton
            icon="ArrowUp"
            accessibilityLabel={t("moveUp", { name })}
            color={theme.colors.foreground}
            disabled={index === 0}
            styles={styles}
            onPress={() => void store.save(movePrompt(prompt.id, -1))}
          />
          <IconButton
            icon="ArrowDown"
            accessibilityLabel={t("moveDown", { name })}
            color={theme.colors.foreground}
            disabled={index === count - 1}
            styles={styles}
            onPress={() => void store.save(movePrompt(prompt.id, 1))}
          />
          <IconButton
            icon="Trash2"
            accessibilityLabel={t("deletePrompt", { name })}
            color={theme.colors.statusDanger}
            busy={state.deleting.has(prompt.id)}
            styles={styles}
            onPress={() => void store.remove(prompt.id)}
          />
        </View>
      }
    />
  );
}

function NewPromptRow({
  count,
  compact,
  state,
  store,
  theme,
  styles,
}: {
  count: number;
  compact: boolean;
  state: AutosaveState;
  store: Autosave;
  theme: Theme;
  styles: Styles;
}) {
  const { t } = useTranslation(messages);
  const { label, text, showErrors } = state.newPrompt;
  const disabled = state.adding || count >= MAX_PROMPTS;
  return (
    <PromptRow
      compact={compact}
      styles={styles}
      label={
        <CompactInput
          field="label"
          value={label}
          error={showErrors ? fieldError("label", label, t) : null}
          accessibilityLabel={t("newLabel")}
          style={styles.labelColumn}
          theme={theme}
          styles={styles}
          onChangeText={(value) => store.setNewPrompt("label", value)}
        />
      }
      text={
        <CompactInput
          field="text"
          value={text}
          error={showErrors ? fieldError("text", text, t) : null}
          accessibilityLabel={t("newPrompt")}
          style={styles.textColumn}
          theme={theme}
          styles={styles}
          onChangeText={(value) => store.setNewPrompt("text", value)}
        />
      }
      actions={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("addPill")}
          accessibilityState={{ disabled, busy: state.adding }}
          disabled={disabled}
          onPress={() => void store.add()}
          style={disabled ? [styles.addButton, styles.disabled] : styles.addButton}
        >
          <Text style={styles.addText}>{state.adding ? t("adding") : t("add")}</Text>
        </Pressable>
      }
    />
  );
}

/** Text typed into prompts that were deleted on another device, kept until copied or dismissed. */
function UnsavedEdits({ state, store, styles }: { state: AutosaveState; store: Autosave; styles: Styles }) {
  const toast = useToast();
  const { t } = useTranslation(messages);
  const orphans = orphanedDrafts(state);
  if (orphans.length === 0) return null;
  const promptIds = [...new Set(orphans.map(({ promptId }) => promptId))];
  const text = promptIds
    .map((promptId) =>
      orphans
        .filter((draft) => draft.promptId === promptId)
        .map((draft) => t(draft.field === "label" ? "draftLabel" : "draftPrompt", { text: draft.text }))
        .join("\n"),
    )
    .join("\n\n");
  const copy = async (): Promise<void> => {
    try {
      await copyText(text);
      toast.show(t("copied"), { variant: "success" });
    } catch {
      toast.error(t("copySelectError"));
    }
  };
  return (
    <SettingsCard>
      <SettingsAction
        label={t("unsavedEdits")}
        hint={t("unsavedEditsHint")}
        actionLabel={t("copy")}
        onPress={() => void copy()}
      />
      <View style={styles.editor}>
        <Text selectable style={styles.tipPrompt}>
          {text}
        </Text>
      </View>
      <SettingsAction label={t("discardEdits")} actionLabel={t("dismiss")} onPress={() => store.dismissOrphans()} />
    </SettingsCard>
  );
}

/** Copies the prompts as text, and adds or replaces prompts from text copied on another host. */
function TransferPrompts({
  state,
  store,
  theme,
  styles,
}: {
  state: AutosaveState;
  store: Autosave;
  theme: Theme;
  styles: Styles;
}) {
  const toast = useToast();
  const { t } = useTranslation(messages);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  // State updates land on the next render, so a second press in the same frame would save twice.
  const busy = useRef(false);
  const copy = async (): Promise<void> => {
    try {
      await copyText(exportPrompts(state.doc.values));
      toast.show(t("copied"), { variant: "success" });
    } catch {
      toast.error(t("copyError"));
    }
  };
  const runImport = async (replace: boolean): Promise<void> => {
    if (busy.current) return;
    const parsed = parseImport(text, t);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    busy.current = true;
    setImporting(true);
    const edit = importPrompts(parsed.prompts, replace);
    const result = await store.save(edit);
    busy.current = false;
    setImporting(false);
    if (result === "saved") {
      setText("");
      setOpen(false);
      toast.show(replace ? t("promptsReplaced") : t("promptsAdded"), { variant: "success" });
    } else if (result === "unchanged") {
      // Adding would go over the maximum, or every prompt is already saved.
      setError(
        edit(store.getState().doc.values)
          ? t("alreadySaved")
          : t("overMax", { max: MAX_PROMPTS }),
      );
    }
  };
  const disabled = importing || text.trim() === "";
  return (
    <SettingsCard>
      <SettingsAction
        label={t("export")}
        hint={t("exportHint")}
        actionLabel={t("copy")}
        disabled={state.doc.values.prompts.length === 0}
        onPress={() => void copy()}
      />
      <SettingsAction
        label={t("import")}
        hint={t("importHint")}
        actionLabel={t("importAction")}
        onPress={() => {
          setError(null);
          setOpen(true);
        }}
      />
      <Modal title={t("importTitle")} open={open} onOpenChange={setOpen}>
        <Modal.Content>
          <Text style={styles.intro}>{t("importIntro")}</Text>
          <View>
            <View style={styles.field}>
              <ModalTextInput
                multiline
                accessibilityLabel={t("importInput")}
                value={text}
                placeholder={t("importPlaceholder")}
                placeholderTextColor={theme.colors.foregroundMuted}
                onChangeText={(value) => {
                  setText(value);
                  setError(null);
                }}
                style={[styles.input, { height: LINE_HEIGHT * MAX_LINES }]}
              />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
          <View style={styles.modalActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled, busy: importing }}
              disabled={disabled}
              onPress={() => void runImport(true)}
              style={disabled ? [styles.secondaryButton, styles.disabled] : styles.secondaryButton}
            >
              <Text style={styles.dangerText}>{t("replaceAll")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled, busy: importing }}
              disabled={disabled}
              onPress={() => void runImport(false)}
              style={disabled ? [styles.addButton, styles.disabled] : styles.addButton}
            >
              <Text style={styles.addText}>{importing ? t("importing") : t("add")}</Text>
            </Pressable>
          </View>
        </Modal.Content>
      </Modal>
    </SettingsCard>
  );
}

function FindPromptsTip({ styles }: { styles: Styles }) {
  const toast = useToast();
  const { t } = useTranslation(messages);
  const prompt = t("findPromptsPrompt");
  const copy = async (): Promise<void> => {
    try {
      await copyText(prompt);
      toast.show(t("copied"), { variant: "success" });
    } catch {
      toast.error(t("copySelectError"));
    }
  };
  return (
    <SettingsCard>
      <SettingsAction
        label={t("tipTitle")}
        hint={t("tipHint")}
        actionLabel={t("copyPrompt")}
        onPress={() => void copy()}
      />
      <View style={styles.editor}>
        <Text selectable style={styles.tipPrompt}>
          {prompt}
        </Text>
      </View>
    </SettingsCard>
  );
}

/** A failed or unreadable settings read, with a way to read again or reset. */
function LoadProblem({ settings, styles, onReload }: { settings: Settings; styles: Styles; onReload(): void }) {
  const toast = useToast();
  const { t } = useTranslation(messages);
  if (settings.status !== "error" && settings.status !== "invalid") return null;
  const reset = async (): Promise<void> => {
    if (!(await settings.reset())) toast.error(t("resetError"));
  };
  return (
    <>
      <Text style={styles.message}>{settings.error}</Text>
      <SettingsCard>
        <SettingsAction label={t("tryAgain")} actionLabel={t("reload")} onPress={onReload} />
        {settings.status === "invalid" ? (
          <SettingsAction
            label={t("deleteSaved")}
            hint={t("unreadable")}
            actionLabel={settings.saving ? t("resetting") : t("reset")}
            disabled={settings.saving}
            onPress={() => void reset()}
          />
        ) : null}
      </SettingsCard>
    </>
  );
}

function PromptLibrary({
  initial,
  settings,
  theme,
  layout,
}: { initial: SettingsDoc; settings: Settings } & PluginSurfaceProps) {
  const styles = useStyles(theme, layout.compact);
  const toast = useToast();
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  // The store outlives renders; it reaches the current RPCs and toast through this ref.
  const write = useRpc(settingsContract.write);
  const read = useRpc(settingsContract.read);
  const host = useRef({ write, read, toast, t });
  host.current = { write, read, toast, t };
  const [store] = useState(() =>
    createAutosave(initial, {
      io: { write: (input) => host.current.write(input), read: () => host.current.read({}) },
      onProblem(problem, error) {
        if (problem === "stale") {
          host.current.toast.error(host.current.t("staleError"));
          return;
        }
        console.error("[paseo-quick-prompts] failed to save quick prompts", error);
        host.current.toast.error(host.current.t("saveError"));
      },
    }),
  );
  const state = useSyncExternalStore(store.subscribe, store.getState);

  // Read again whenever any client saves.
  useEffect(() => {
    const lifetime = new AbortController();
    followPromptChanges(paseo, lifetime.signal, () => store.refresh());
    return () => lifetime.abort();
  }, [paseo, store]);

  // Closing the screen saves what can be saved and says when something could not be.
  useEffect(
    () => () => {
      if (store.flush() > 0) host.current.toast.error(host.current.t("unsavedOnClose"));
    },
    [store],
  );

  const prompts = state.doc.values.prompts;
  const displayOptions: ReadonlyArray<{ label: string; value: PromptDisplay }> = [
    { label: t("separatePills"), value: "pills" },
    { label: t("oneMenuPill"), value: "menu" },
  ];
  const status = state.saving
    ? t("saving")
    : state.last === "saved"
      ? t("saved")
      : state.last === "failed"
        ? t("notSaved")
        : null;

  return (
    <SettingsSection
      title={t("title")}
      trailing={
        status ? <Text style={state.last === "failed" && !state.saving ? styles.statusError : styles.status}>{status}</Text> : undefined
      }
    >
      <Text style={styles.intro}>{t("intro")}</Text>
      <LoadProblem
        settings={settings}
        styles={styles}
        onReload={() => {
          void settings.reload();
          store.refresh();
        }}
      />
      <UnsavedEdits state={state} store={store} styles={styles} />
      <SettingsCard>
        {prompts.map((prompt, index) => (
          <PromptEditor
            key={prompt.id}
            prompt={prompt}
            index={index}
            count={prompts.length}
            compact={layout.compact}
            state={state}
            store={store}
            theme={theme}
            styles={styles}
          />
        ))}
        <NewPromptRow
          count={prompts.length}
          compact={layout.compact}
          state={state}
          store={store}
          theme={theme}
          styles={styles}
        />
      </SettingsCard>
      <Text style={styles.caption}>
        {t("sentences", {
          first: prompts.length === 0 ? t("noPrompts") : t("promptCount", { saved: prompts.length, max: MAX_PROMPTS }),
          second: t("labelLimit", { max: LABEL_MAX_LENGTH }),
        })}
      </Text>
      <SettingsCard>
        <SettingsSelect
          label={t("showAs")}
          hint={t("showAsHint")}
          value={state.doc.values.display}
          options={displayOptions}
          onValueChange={(display) => void store.save(setDisplay(display))}
        />
        <SettingsSwitch
          label={t("sendRightAway")}
          hint={t("sendRightAwayHint")}
          value={state.doc.values.sendRightAway}
          onValueChange={(sendRightAway) => void store.save(setSendRightAway(sendRightAway))}
        />
      </SettingsCard>
      <TransferPrompts state={state} store={store} theme={theme} styles={styles} />
      <FindPromptsTip styles={styles} />
    </SettingsSection>
  );
}

export function QuickPromptsSettingsScreen(props: PluginSurfaceProps) {
  const settings = useSettings(quickPromptsSettings);
  const styles = useStyles(props.theme, props.layout.compact);
  const { t } = useTranslation(messages);
  // The editor starts from the first successful read and then stays mounted, so a later failed
  // read does not take typed text with it.
  const initial = useRef<SettingsDoc | null>(null);
  if (!initial.current && settings.status === "ready") {
    initial.current = { values: settings.values, revision: settings.revision };
  }
  if (initial.current) return <PromptLibrary initial={initial.current} settings={settings} {...props} />;
  if (settings.status === "loading") return <Text style={styles.message}>{t("loading")}</Text>;
  return (
    <SettingsSection title={t("title")}>
      <LoadProblem settings={settings} styles={styles} onReload={() => void settings.reload()} />
    </SettingsSection>
  );
}
