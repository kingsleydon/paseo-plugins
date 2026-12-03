# paseo-recap

**Claude Code-style session recaps for every agent in [Paseo](https://github.com/getpaseo/paseo).**

When an agent finishes a turn, paseo-recap writes a short "where things stand" note — the goal,
what is done, and the next step — and shows it right in the conversation. Glance at any agent and
know where it is, without scrolling back. Works with every provider Paseo runs: Claude, Codex,
OpenCode, OMP, Pi, and custom agents.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/recap-light.png">
  <img src="docs/images/recap.png" alt="After an agent adds a cart discount, a muted recap line sums up the work and the next step, with the Recap pill above the composer">
</picture>

## Features

- **Recap in the conversation.** A muted line after the turn it summarizes, with a **Next:** step,
  like Claude Code's session recap. Display-only: it never enters the agent's context.
- **Recap pill on every agent.** Shows the latest recap's age; tap it to read, regenerate, or see
  earlier recaps, or to generate one for an agent that has none yet. `/paseo-recap` does the same
  (Claude agents keep Claude Code's own `/recap`).
- **Picks a model like Paseo does.** Recaps use the same order as Paseo's metadata generation: your
  metadata generation models, then Paseo's small models that are installed, such as Claude Haiku.
  Never the agent's large model. Or choose any Claude, Codex, or OpenCode model; the settings screen
  shows exactly which models will run.
- **Quiet and cheap.** About 40 words, from recent text only. Skips background agents, canceled
  turns, pending permissions, context compaction, and providers near their usage limit.

<p align="center"><img src="docs/images/recap-card.png" width="420" alt="The Recap card, opened from the pill, with the summary, the next step, and Regenerate"></p>

## Requirements

- Paseo **0.16.0** or later, with plugins enabled (**Settings → Plugins → Enable plugins**, or
  `"pluginsEnabled": true` in `~/.paseo/config.json`)
- At least one of the `claude`, `codex`, or `opencode` CLIs on the daemon's `PATH`, logged in

## Install

Install **Recap** from [paseo.sh/plugins](https://paseo.sh/plugins), or from npm:

```bash
paseo plugin install npm:paseo-recap
```

You can also paste `npm:paseo-recap` into **Settings → Plugins → Plugin source**, or install the
latest source with `paseo plugin install github:kingsleydon/paseo-plugins:plugins/recap`.

Recaps start with the next completed turn of each agent. For an agent that is already idle, tap its
**Recap** pill and choose **Generate**.

## Settings

**Settings → Plugins → paseo-recap → Recap.** Numbers and model names are typed in and validated as
you type.

<p align="center"><img src="docs/images/recap-settings.png" width="560" alt="The Recap settings screen: Recap model set to OpenCode with a model name, and the Advanced section with Recap language and Writing style"></p>

| Setting | Default | Description |
|---|---|---|
| Generate recaps automatically | On | `/paseo-recap` and the pill always work, even when off |
| Every N turns | 1 | Completed turns between recaps (1–50) |
| Wait after a turn (seconds) | 10 | Quiet time before a recap; replying sooner skips that turn (0–3600) |
| Start after (messages) | 3 | Your messages before an agent's first recap, as in Claude Code (1–50) |
| Recent exchanges to read | 8 | Your messages and the replies a recap reads, within ~8,000 tokens (1–100) |
| Recap subagents | Off | Also recap visible agents started by other agents |
| Wait for subagents | Off | Hold an agent's recap while its subagents run, up to 10 minutes |
| Recap model | Same as agent | Same as agent, Metadata model, or Claude / Codex / OpenCode with any model id |
| Recap language | Same as conversation | The language recaps are written in: the conversation's, or one of Paseo's app languages |
| Writing style | Default style | What the summary and next step cover, up to 2,000 characters. Replaces the default style; the JSON format, word limits, and language always apply |

## How it works

1. When a turn completes and the agent stays quiet for the wait time, the daemon-side plugin takes
   the recent user and assistant text and short error messages (up to 300 characters each), never
   tool output, file contents, or reasoning, and asks a local CLI for a structured
   `{ summary, next_action }` recap.
2. The latest recap and up to four earlier recaps are saved in the agent's Paseo metadata. The
   plugin appends a row to the conversation and pushes changes to the pill and the card. A new turn
   cancels a pending recap and marks the last one out of date.
3. CLIs run one-shot in a temporary directory with your existing login. Claude and Codex save no
   session; OpenCode's session is deleted right after the run (logged if that fails).
   At most two run at once; a CLI that is missing, logged out, or rate limited is skipped for ten
   minutes and the next model is tried.

| CLI | Invocation |
|---|---|
| `claude` | `claude -p --json-schema … --tools "" --strict-mcp-config --setting-sources "" --no-session-persistence`, thinking off |
| `codex` | `codex exec --ephemeral --sandbox read-only --output-schema … --disable hooks`, low reasoning effort, with your Codex configuration |
| `opencode` | 1.x: `opencode run --pure --agent plan --format json`; 2.x: `opencode run --standalone --agent plan --format json`; the session is deleted afterwards, also with `--standalone` on 2.x |

See [docs/design.md](docs/design.md) for the original design and its comparison with Claude Code,
Codex, and OMP.

## Privacy and security

- Recaps send recent conversation text to one model at a time, using that CLI's login. With
  **Same as agent** or **Metadata model**, a model that is unavailable or fails is followed by the
  next: the agent's own provider (when it has a small model), Paseo's metadata generation models,
  then Paseo's installed small models, so any of them can receive that text. A specific provider
  gets recaps only for itself.
- Claude runs with no tools, MCP servers, or settings. Codex runs in a read-only sandbox with your
  own Codex configuration, including any MCP servers you set up there. OpenCode uses its read-only
  `plan` agent, which rejects permission requests. OpenCode 1.x uses `--pure`; 2.x has no equivalent,
  so OpenCode plugins load. On 2.x, both the run and session deletion use `--standalone` to avoid a
  persistent background service.
- Archiving an agent clears its saved recap. At startup, Recap clears active agents' recaps whose
  latest entry is more than 30 days old. It imports the previous version's
  `$PASEO_HOME/plugin-data/paseo-recap/recaps.json` for agents that still exist and renames the file
  to `recaps.json.migrated`. Conversation rows live in daemon memory and disappear after a restart.
- Like every Paseo plugin, this is trusted code that runs unsandboxed on the daemon host.

## Development

```bash
npm install
npm run typecheck
npm test
RECAP_E2E=1 npx vitest run test/generators.real.e2e.test.ts   # real CLIs, costs a few cents
paseo plugin install "$PWD"
paseo plugin reload paseo-recap   # after changes
paseo plugin logs paseo-recap
```

| Path | Contents |
|---|---|
| `index.server.ts` | Daemon entry: lifecycle hooks, RPCs, recap subscription, timeline rows |
| `index.client.tsx` | App entry: recap line, pill, settings screen, `/paseo-recap` |
| `server/scheduler.ts` | Per-agent state machine: when to recap |
| `server/history.ts`, `server/prompt.ts` | What a recap reads and the prompt |
| `server/models.ts`, `server/generators.ts`, `server/cli.ts`, `server/process.ts` | Which model runs, queue and fallback, per-CLI arguments, process runner |
| `server/store.ts`, `server/usage.ts` | Recap storage, usage-limit guard |
| `client/` | Recap line, pill and card, settings screen |
| `shared/recap.ts` | Providers, settings schema, recap types, RPC and subscription contracts |

## Releasing

Title PRs `fix(recap): ...` or `feat(recap): ...`, then merge the release PR that release-please
opens. It bumps the version, updates [`CHANGELOG.md`](CHANGELOG.md), tags `recap-v<version>`,
creates the GitHub Release, and publishes to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers).
See the [repository README](../../README.md#releasing) for details.

## License

[MIT](LICENSE)
