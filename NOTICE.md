# Notice

Most skills in `skills/` are adapted from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (poteto), MIT licensed. See `LICENSE-pstack`.

Ported from pstack commit `1ba91fc` (pstack 0.15.36) by `tools/port-pstack.js`, which swaps Cursor specifics for Claude Code and Codex: models, subagents, transcript paths, loops and the PR flow. The ported skills are every `principle-*` skill except the 7 in `DROPPED` in that script, which `core/steering.md` states as rules, plus architect, arena, automate-me, benchmark-checklist, blast-radius, bro, correct, create-verification-skill, figure-it-out, how, in-your-own-words, interrogate, ketchup, maintain-verification-skill, recall, reflect, sharpen, show-me-your-work, statechart, swarm and tdd, and the playbooks under `skills/lmerynda-mode/playbooks/` except `landing.md`, `worktree-cleanup.md` and `orchestrate.md`. `orchestrate.md` is adapted by hand from pstack's Orchestrate, for commit-to-main and local worktrees, so a re-sync does not touch it.

`statechart` leaves out upstream's test corpus (376 files) and carries `tools/patches/statechart-windows.patch`, the non-test part of [cursor/plugins#1147](https://github.com/cursor/plugins/pull/1147) at `002d3c4`, because that PR is not merged yet. The patch fails loudly once upstream takes it; delete it then.

Written here: `core/steering.md`, `lmerynda-mode` (modeled on poteto-mode), git-discipline, live-verification, status-and-resume, supervisor-worker, reflect-sweep, reflect-digest, and `tools/`.

To re-sync with upstream, clone pstack and run `node tools/port-pstack.js <pstack>/skills .`, then review the diff. An exact fix that no longer matches upstream fails loudly. The port rewrites ported files, so an edit made here to one of them must also go in `FIXES` in that script, or the next re-sync drops it.
