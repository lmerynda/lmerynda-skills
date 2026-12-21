# lmerynda-skills

How I work with Claude Code and Codex, as an always-on steering file, a router skill, granular skills, and a feedback loop that keeps improving them.

## Layers

| layer | what | loaded |
|---|---|---|
| Steering | `core/steering.md`: autonomy, git, verification, design, Windows gotchas | every session, via `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md` |
| Router | `lmerynda-mode`: maps a task to a playbook and the skills it needs | by the agent for heavy runs, or by hand: `/lmerynda-mode`, `$lmerynda-mode` in Codex |
| Granular skills | `git-discipline`, `live-verification`, `status-and-resume`, `supervisor-worker` | by the agent, when a description matches |
| Principle skills | 17 `principle-*` skills (the 7 that restated a steering rule were dropped) | by the agent when the situation in the description comes up, by name, or routed from `lmerynda-mode` |
| Workflow skills | `how`, `reframe`, `architect`, `arena`, `swarm`, `interrogate`, `council`, `visual-spec`, `blast-radius`, `figure-it-out`, `recall`, `ketchup`, `show-me-your-work`, `statechart`, `correct`, `reflect`, `automate-me`, and more | by the agent when a description matches, by hand, or routed from a playbook |
| Feedback loop | `reflect-sweep` nightly, `reflect-digest` weekly | scheduled tasks in the Claude desktop app |

Every skill is loadable by the agent. `tools/check-skills.js` fails on `disable-model-invocation` or a Codex `allow_implicit_invocation` policy.

Terms are defined in [GLOSSARY.md](GLOSSARY.md).

## Feedback loop

1. Every night at 03:00, `reflect-sweep` mines the Claude Code and Codex conversations that have been idle for 2 hours or more (`tools/extract.js`), looking for repeated corrections and friction.
2. A finding becomes a change only when 2 or more conversations show it, or 1 when an agent broke a hard rule (an unrequested push, for example). Each change lands on its own local `reflect/<date>-<slug>` branch, at most 3 a night, made in a separate worktree (`F:\projects\lmerynda-skills-reflect`). A finding that matches an open branch adds evidence to it instead.
3. Every Sunday at 09:00, `reflect-digest` lists the open branches with why, evidence and diffstat. Reply "merge 1, 3, drop 2" and it merges, reinstalls and cleans up.

Branches stay local. The evidence log lives in `~/.lmerynda-skills/`, outside the repo, so pushing a branch publishes the rule and never the conversation behind it.

## Install

```sh
git clone https://github.com/lmerynda/lmerynda-skills.git
cd lmerynda-skills
./install.sh
```

This writes the steering block into `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md` (other content in those files is kept), copies every skill into `~/.claude/skills/` and `~/.codex/skills/` (removing ones an earlier install put there that this repo no longer has, per the `.lmerynda-skills` list in each folder; `tools/test-install.sh` checks this), and installs the `lmerynda-agent` delegate into `~/.claude/agents/`. Start a new session afterwards. `sh install.sh --check` changes nothing and lists steering or skills whose installed copy is missing, stale or left over, exiting 1 on any drift.

The idea-stage grilling uses [Matt Pocock's skills](https://github.com/mattpocock/skills): install `grill-me`, `grill-with-docs`, `grilling` and `domain-modeling` alongside.

## Tools

- `tools/extract.js`: typed prompts from Claude Code and Codex transcripts, with the agent text each one answered.
- `tools/check-skills.js`: validates frontmatter, file references and skill cross-links. Run before every commit.
- `tools/look.test.js`: tests `skills/visual-spec/scripts/look.mjs`, the page checker of the `visual-spec` skill, in a real headless Chrome or Edge: `node --test tools/look.test.js`, about 30 seconds.
- `tools/find-old-root.js`: after a project move, lists files and worktree links that still point at the old location.
- `tools/test-usefulness.js`: logs what unit tests were worth in a conversation (runs, real bugs caught, false alarms, bugs missed, tests written, verdict) to `~/.lmerynda-skills/test-usefulness.jsonl`; `report` groups the log by project and task difficulty. `node --test tools/test-usefulness.test.js` runs its tests.
- `tools/port-pstack.js`: re-ports pstack from upstream.
- `tools/branch-state.js`: one line per branch with its base, commits ahead and behind, merged or not, and worktree. `--leftovers` lists merged branches that still exist and exits 1 until they are deleted; `--test` runs its fixtures.
- `tools/session-inventory.js`: one row per Claude Code or Codex session of the current project (or `--all`): idle hours since the last typed message, its checkout's unmerged and uncommitted work, and whether it is safe to archive. `--test` runs its fixtures.
- `tools/yes-gate-guard.js`: Claude Code Stop hook that sends a turn back when it ends by asking permission for a reversible step, in its closing message or in the desktop app's wrap_up ask. Wired by hand in `~/.claude/settings.json` (command in the file header), because `install.sh` does not touch settings; `--test` runs its fixtures.
- `tools/capture-guard.js`: Claude Code Stop hook that sends a turn back when it changed files and reports the work done with no screenshot, recording or stated reason for none. Wired by hand like `yes-gate-guard.js`; `--test` runs its fixtures, `--judge <transcript>` dry-runs it.
- `tools/commit-guard.js`: Claude Code PreToolUse hook on Bash that denies a `git commit` staging images, video, audio, archives or files over 5 MB, unless the path is listed in the repo's `.commit-allow`. Wired by hand in `~/.claude/settings.json` (command in the file header); `--test` runs its fixtures.
- `tools/delete-guard.js`: Claude Code PreToolUse hook on Bash and PowerShell that denies a recursive delete (`rm -r`, `rmdir /s`, `Remove-Item -Recurse`, `find -delete`, `xargs rm -r`, nested `bash -c`/`cmd /c`/`powershell -Command`, `rmtree` and the like) of a glob, a variable or substitution, a drive root, the home folder, `.` or `..`, or a path bash would mangle (unquoted backslash). The deny message says to print the literal path and delete that. Wired by hand like `commit-guard.js` with matcher `Bash|PowerShell` (command in the file header); `node --test tools/delete-guard.test.js` runs its tests.

## Credit

Most skills are adapted from [poteto's pstack](https://github.com/cursor/plugins/tree/main/pstack) (MIT). See [NOTICE.md](NOTICE.md) for what was ported and how. The idea stage leans on [Matt Pocock's](https://github.com/mattpocock/skills) `grilling` and `domain-modeling`.

## License

MIT. Ported pstack content stays under its own MIT license in `LICENSE-pstack`.
