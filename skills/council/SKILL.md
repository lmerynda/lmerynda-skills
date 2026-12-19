---
name: council
description: "Run the user's council: a fixed panel of four named models that judges independently, then cross-examines. Use whenever the user says \"council\" (\"run a council on X\", \"set up a council\", \"ask our council\"), for a baseline score, a scored review repeated until every seat is satisfied, or a choice between options such as a name."
---

# Council

Four models judge the same evidence without seeing each other. You are the chair: you prepare, settle facts and report. You do not score, even when your own model has a seat.

Use **interrogate** to break a change with proven bugs, **arena** to build one artifact from several attempts, and **swarm** to split work or coverage. When the user says council, it is this skill.

## 1. Seats

| seat | T3 Code: `delegate_task` target | CLI model |
|---|---|---|
| Astra 6.3 | `codex_2`, `gpt-6.3-astra`, `reasoningEffort: high` | `gpt-6.3-astra` |
| Opus 5.5 | `claudeAgent`, `claude-opus-5-5`, `effort: high` | `claude-opus-5-5` |
| Fable 5.2 | `claudeAgent`, `claude-fable-5-2`, `effort: high` | `claude-fable-5-2` |
| Gemini Neon | `antigravity`, `gemini-4-neon`, `thought_level: high` | `gemini-4-neon-high` |

This table is the only place that names the seats. When the user changes a seat for good, edit it here and nowhere else.

Use exactly these four, one each, unless the user names others for this run. Never give a model two seats, fill a seat from another role table, or swap a model. Every seat is a fresh session, the one on your own model included. Read `references/routes.md` before you start one.

A seat that cannot run is named in the first lines of your next message and of the report, with the error and what you tried. With one seat missing, go on and mark the scores "3 of 4 seats". With fewer than three there is no council: stop before round 1, give no scores, and say what is blocked.

Before anything else, tell the user the lineup, the kind of council and the scope.

## 2. Kind

Every score in either kind is 1.0 to 10.0 in steps of 0.1, always written with one decimal (7.0, 7.3). Put the scale in every brief.

- **Score**: rate something against a rubric. A baseline is one pass and changes nothing. When the user wants it brought up to a bar, fix what the seats agree on, capture again and run a new scoring round with the same rubric, until every seat gives the bar: 9.0 unless the user names another.
- **Choose**: pick between options. Each seat proposes blind. Merge the proposals, drop the ones that fail a fact check, then each seat scores the rest blind, in alphabetical order with no proposer named.

The scope is the whole thing the user named, not the latest change. For a product that means every screen, judged on both look and interaction.

## 3. Prepare

Work in `councils/<date>-<slug>/`, in the folder the user or the project's instructions name, otherwise under the home folder. Never inside a product repo.

1. **Evidence pack**: one `pack/` folder that every seat gets: screenshots, frame sequences where motion matters, the relevant files and measured facts. Keep opinions out of it, the user's included. Check every fact against the real thing before a seat reads it, and take timings from a run without screen recording. Anything used as a yardstick gets the same evidence, and a check that it is what you call it (who built it, for example).
2. **Rubric**: 3 to 6 dimensions, each with written anchors for 2.0, 5.0, 8.0 and 10.0. Seats use the steps between anchors to place the score. Say exactly what each dimension covers, down to which lines or screens, or the seats will score different things. Write it before any seat scores and do not change it between rounds.
3. **Seat check**: send every seat a tiny task that only someone who opened the pack can answer: one detail from a screenshot and one from a file. Fix a seat that fails, or report it, before round 1.

## 4. Rounds

When the question is whether something fits in with its surroundings, start with a blind test: crops of it and of the yardstick, shuffled, with names, titles and telling file names removed. Each seat says which ones do not belong and what gave them away, before it sees any other evidence. Keep the key where no seat can read it.

1. **Independent.** All seats start at once with the same brief: scope, pack, rubric, output format. Every seat scores every dimension, and each claim cites a screenshot, or a file and line. Leave out the user's opinion, your own view and that other seats exist. Save no answer where a seat can read it until all have answered.
2. **Cross-examination.** Only for dimensions or options where the highest and lowest score differ by 2.0 or more. Start each seat fresh with the pack, its own round 1 answer, and the others' scores and reasons with the model names removed. Each keeps or changes its score and says why. Run this once. When the report needs the gain from fixing each cause, merge the round 1 causes into one fixed list and have every seat put a gain on each item in this round, even if no score is disputed.
3. **Settle.** Check disputed facts yourself on the real thing. Correct the fact in the report, never a seat's score.

## 5. Report

Write `report.md` and lead your reply with the same content:

1. Scores: one row per dimension or option, one column per seat, then the median, rounded to 0.1, and the spread (lowest to highest). Show round 1 and the final score where they differ.
2. Causes or findings, ranked, each with its evidence and which seats raised it. For a choice: the winner, the runner-up and why.
3. How the user's own view, if they gave one, holds up against the evidence.
4. What was not checked, and any seat that did not run.

Keep the briefs, the rubric, every raw answer (or its thread link) and a table of exact model ids, effort and route beside the report, so that a rerun is comparable. A rerun that moves a median by less than the spread has not shown a change.
