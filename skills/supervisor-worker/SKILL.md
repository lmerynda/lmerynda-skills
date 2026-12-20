---
name: supervisor-worker
description: "Shape of lmerynda's long and parallel runs: a coordinator that dispatches independent work to worktree sessions or subagents, each running its own design-review-work-verify loop, while the coordinator observes, merges and brings only decisions to the user. Use for multi-stream work, queues of plans, long unattended runs, and any task with independent pieces."
---

# Supervisor and worker

## Shape

- **Maximize parallelism.** Independent work goes to subagents or sessions in separate worktrees, several at a time. Waiting serially wastes the user's time.
- **Budget before fan-out.** Before a heavy fan-out, run one pilot unit and record its machine load, tokens per model and wall time. Set concurrency and each role's model to fit the scarcest budget (machine, or a model's usage limit). Keep the most expensive model for first drafts and milestone reviews. After a hard reset or a hit limit, lower the cap before resuming.
- **Dispatch fallback.** Start a new session; if the app refuses (auto mode, Remote Control), use a worktree subagent; else do the work inline in this session. Never stop on handing the user a prompt to paste (`tools/yes-gate-guard.js` blocks that ending).
- **Coordinator.** One session triages the queue (done, blocked on a decision, ready), dispatches each ready independent item, merges landed work into local main, and sends the user only decisions that are theirs. It does not write the code itself.
- **Workers.** Each runs its own full loop: design (plan and plan review), work, test, review, then live verification where the change touches behavior or presentation, repeating until accepted. A brief that only says "implement X" is incomplete.
- **Long-run supervision.** For a long mechanical run, the worker executes narrowly from prepared instructions and does not narrate. The supervisor observes, removes obstacles, and writes timestamped reports. Workers make no advanced decisions. The supervisor flags when one tries.
- **Standing program.** A multi-day project handed to one coordinator follows the Orchestrate playbook in **lmerynda-mode**: one owner per stream, a verifier from another model family, one pilot unit before fan-out.

## Briefs

Every brief names:

- the user's goal in your own words, and the plan file if there is one,
- the done criteria and the evidence that proves them (a command and its output, a screenshot, a live check),
- the loop above, and the project's AGENTS.md gates,
- the paths it may write and the actions it must not take (push, deploy, publish),
- its own worktree and branch,
- the model per `../lmerynda-mode/references/model-roles.md`, or the one the user named for the role.

## Supervising

- Read each worker's diff or artifact, not only its summary. Green tests are an input to a verdict, not the verdict.
- A worker that stalls or loops gets stopped and replaced by a fresh one with consolidated scope.
- Drive workers yourself. Send each one concrete instructions through its session (send_message, or its `codex://threads/<id>` link in Codex), check the result, and restart it if it is stuck. An offline worker on this machine gets woken first (see **status-and-resume**). Never say you cannot steer a worker before trying, and never answer "wake" or "take over" with a status digest or a verbatim relay.
- Keep one owner for any exclusive resource across workers: the game, a Unity Editor, a device, a port.
- Keep a roster of every session, worktree and subagent you started (id, branch, state, and what it waits on: the user, another session by id, a background job, or nothing) and show it in each status report, so the user never has to ask what is running.
- Open every coordinator or worker status with your role and what you wait on. Once work is handed to a worker, say in one line what you still own, or that you are idle and can be closed. A session blocked on the user goes to the top of the next report with the one action the user must take, within one turn of it blocking.
- When a stream lands, merge it into main, delete its worktree and branch, and archive the worker sessions you started for it, without being asked. Any other session goes through Cleanup in **status-and-resume**. Push nothing.
- Before any done report or status answer, run `node <lmerynda-skills>/tools/branch-state.js --leftovers`. It exits 1 while a merged branch or its worktree still exists; finish that landing first. Then give each stream as merged, running (with its session) or archived, so the user never has to ask whether work landed or is still going.
- A temporary override of a stored setting or mode is logged with the reason that justifies it. When that reason ends, revert the override and stop any watcher or supervisor started for the old goal, then report both. Never leave the user to undo it.
- Keep a decision log via the **show-me-your-work** skill.
- Creative or visual work handed to another agent or model gets review rounds. After each pass, put its in-product capture beside the reference, send back a scored gap list against the brief's criteria, and repeat until the gaps close or both sides agree. A first pass is never the deliverable.

## Where the model belongs

- Anything that runs in a tight loop (reading state, OCR, polling, input) belongs in native code or a script. The model is for decisions.
- Creative variants go to independent subagents so they don't share a seed. Generate wide, then narrow to the best few (the **arena** skill).
- Parallel coverage, races and exploration go to the **swarm** skill.
