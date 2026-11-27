---
name: status-and-resume
description: "Answer 'where are we?', 'status?', 'what's left?' and resume interrupted work in lmerynda's projects without redoing it. Use when the user asks for status, comes back after a break, when resuming a thread, session or worktree (including a pasted thread id, a codex://threads link or 'our last conversation'), before pinging or messaging another session, and during long runs to send unprompted updates."
---

# Status and resume

The user comes back often and asks where things stand. Make that cheap.

## Answering "where are we?"

Read the state before answering: `git fetch`, then `git status` and ahead/behind of each branch against its upstream, `git log --oneline` since the work started, `git worktree list`, running processes and background agents, the plan doc or todo, and the decision log if one exists. Then answer in this shape, short:

- **Done.** What landed, with commits.
- **In progress.** What is running now and who runs it (session, worktree, background agent).
- **Left.** What remains, in order.
- **Blocked.** What waits on the user, readable on its own: each decision with your recommended answer, and each human-only step (a sign-in, a hardware action) as one numbered action with its link or tab already open. When the user is away, put this block first. Keep it current, and check the result yourself as soon as they say it is done.
- **State.** Commit and push state: what is committed, what is uncommitted, ahead/behind origin per branch, and that nothing was pushed. Run `node <lmerynda-skills>/tools/branch-state.js --leftovers` first and clean up what it lists (see **supervisor-worker**).
- **Waits.** In a multi-session run, who waits on whom: each session, worktree and subagent with what it waits on (the user, another session, a background job, or nothing). Lead with any that wait on the user. See the roster rule in **supervisor-worker**.
- **Shown.** For a visual product (game, UI, render, simulated world): the latest screenshots, and on a long run one from each stage so far. A visual report without them is not finished.

Group by stream when several run at once. For a catch-up over a whole chat, use the **ketchup** skill. To rebuild context across several recent chats, use the **recall** skill.

## Keeping it cheap during long runs

- On a long or multi-stream run, keep a decision log via the **show-me-your-work** skill (what, why, evidence, result), outside the repo unless a reviewer needs it.
- Close every report that ends a unit of work in the same shape as above, even when nobody asked: Done, Left with your recommended next item first, Blocked, State, Shown. The user should never need to ask "what's next?" after a completion report.
- Send updates during long runs without waiting to be asked.
- When the user sets a report cadence, store it as given and drive it with a timer or Monitor condition that fires the report. Never rely on remembering it between turns.

## Cleanup

Before archiving any session, show the inventory: `node <lmerynda-skills>/tools/session-inventory.js` (current project; `--all` only when the user asks for every project).

- Archive only rows marked `archivable` (idle past the threshold, no unmerged or uncommitted work) whose last report leaves no decision pending, plus rows the user names.
- A session saying nothing is left is finished for the agent, not for the user. Idle time decides.
- Never archive your own session unless the user asked for it in that session.
- Report the archived list from the tool's rows: id, project, idle hours.

## Resuming

- A pasted thread or session id, a `codex://threads/<id>` link, or a mention of the last conversation is yours to resolve. Find that transcript in the locations under Transcripts in `../lmerynda-mode/references/harness.md`: match the id in file names, else grep the session metadata. Stay inside the current project. Never ask the user to recap it, and never answer from an unrelated chat.
- Before pinging, messaging or resuming another session, find the one that did the work by content, never by title: `node <lmerynda-skills>/tools/find-session.js <commit|branch|feature term...>`, or `search_session_transcripts` in the desktop app. Check `get_session` for its machine and online state. A session on this machine that shows offline is asleep, not gone: wake it (`set_remote_control` or `send_message`) and wait a bounded time for a reply. Call it unreachable only when it is on another machine or the wake failed, and name the tool that refused. Name the session you reached and report its reply.
- When you open or resume a repo, run `git fetch` first and compare each branch with its upstream. Check whether origin already has a fix before writing one, and say unasked when local work is ahead of or behind origin.
- Read the trail first: the thread, `git log`, the worktrees and their branches, plan docs, the decision log. The trail is authoritative. Don't re-derive it or redo finished work.
- After a reboot, OS update or pause, check what the run needs against what is actually running: servers, dev stacks, containers, watchers, background jobs. Relaunch each dead one yourself from its recorded start command and wait a bounded time for it to answer before going on. A handoff saying something is running is history, not state.
- Report the resume point (what the prior run finished, what you take over) before continuing.
- A specific prior session to take over follows the Session pickup playbook in **lmerynda-mode**. Stopping cleanly for a later resume follows Pause safely.
