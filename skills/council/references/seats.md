# Council seats

The only place that names the seats. When the user changes a seat for good, edit this file and nothing else.

| seat | T3 Code: `delegate_task` target | CLI model |
|---|---|---|
| Astra 6.3 | `codex_2`, `gpt-6.3-astra`, `reasoningEffort: high` | `gpt-6.3-astra` |
| Opus 5.5 | `claudeAgent`, `claude-opus-5-5`, `effort: high` | `claude-opus-5-5` |
| Fable 5.2 | `claudeAgent`, `claude-fable-5-2`, `effort: high` | `claude-fable-5-2` |
| Gemini Neon | `antigravity`, `gemini-4-neon`, `thought_level: high` | `gemini-4-neon-high` |

## T3 Code

One `delegate_task` per seat with `role: "review"`, and the provider, model and option from the table. If one is refused, read `orchestrator_capabilities` for the current ids before you call the seat unavailable.

## Claude Code and Codex outside T3 Code

Run each seat as a background command from inside the evidence pack folder, with the brief in a file outside the pack. In Codex, put the commands in a `.sh` file and run it with Git Bash outside the sandbox (request escalation): the seats need the network, and PowerShell breaks the inline quoting.

```sh
# Astra. Attach every image with -i; the brief comes on stdin.
codex exec -m gpt-6.3-astra -c model_reasoning_effort=high -s read-only --skip-git-repo-check -i shot.png -o <out> - < <brief>
# Opus and Fable
claude -p --model <CLI model> --effort high --tools Read,Glob,Grep < <brief> > <out>
# Neon. Its CLI ships inside T3 Code and is not on PATH.
AGY="$(ls -d ~/.t3/tools/antigravity-acp/*/versions/*/ | tail -1)agy.exe"
"$AGY" --model gemini-4-neon-high --mode plan -p "$(cat <brief>)" > <out>
```

## Quirks

- Neon is refused shell commands in headless runs, and in plan mode it answers "I have created the implementation plan" instead of the answer. End its brief, and only its brief, with: "Use your file viewer and run no shell commands. Give the whole answer in your reply. Write no plan and no file." If it still cannot open something, paste the text into its brief.
- Astra reads files through its shell. A "no shell" line in its brief blinds it.
- Neon remembers past conversations. For a blind proposal round on the CLI, run it with `HOME` and `USERPROFILE` set to an empty folder; its sign-in still works.
