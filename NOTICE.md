# Notice

Most skills in `skills/` are adapted from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (poteto), MIT licensed. See `LICENSE-pstack`.

Ported from pstack commit `aa9d1df` (pstack 0.15.51) by `tools/port-pstack.js`, which swaps Cursor specifics for Claude Code and Codex: models, subagents, transcript paths, loops and the PR flow. The ported skills are every `principle-*` skill except the 7 in `DROPPED` in that script, which `core/steering.md` states as rules, plus architect, arena, automate-me, benchmark-checklist, blast-radius, bro, correct, create-verification-skill, figure-it-out, how, in-your-own-words, interrogate, ketchup, maintain-verification-skill, no-prose, recall, reflect, reframe, sharpen, show-me-your-work, statechart, swarm and tdd, and the playbooks under `skills/lmerynda-mode/playbooks/` except `landing.md`, `worktree-cleanup.md` and `orchestrate.md`. `orchestrate.md` is adapted by hand from pstack's Orchestrate, for commit-to-main and local worktrees, so a re-sync does not touch it.

`statechart` leaves out upstream's test corpus, including the Lean 4 one. Run it from a pstack clone.

`reflect-sweep/references/` keeps the judgment, tooling and synthesizer templates from pstack 0.15.36's `reflect`, which upstream cut to one file in 0.15.37. The nightly sweep needs them, and a re-sync does not touch them.

Written here: `core/steering.md`, `lmerynda-mode` (modeled on poteto-mode), git-discipline, live-verification, status-and-resume, supervisor-worker, council, visual-spec, reflect-sweep, reflect-digest, and `tools/`.

To re-sync with upstream, clone pstack and run `node tools/port-pstack.js <pstack>/skills .`, then review the diff. An exact fix that no longer matches upstream fails loudly. The port rewrites ported files, so an edit made here to one of them must also go in `FIXES` in that script, or the next re-sync drops it.
