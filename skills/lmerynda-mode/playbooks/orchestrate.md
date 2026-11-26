### Orchestrate

**You run the program, never the code. Decide which agent does each piece of work, then check what each one produces.** Adapted from pstack's Orchestrate for commit-to-main and local worktrees. For a standing project handed to one coordinator chat: multi-day, many streams, dozens of subagents or sessions, few human turns. One task driven to a checkable exit is Autonomous run. One ambitious run that needs a bespoke workflow is the **figure-it-out** skill. Work that one agent could finish inside the session's budget is not a program.

Run it with your own tools, in the shape of the **supervisor-worker** skill. Spawn workers per `references/harness.md`. Keep the program's state in one notes file outside the repo (goal, units, roster, verdicts) and the decisions in a log via the **show-me-your-work** skill. Rely on completion notifications from subagents, sessions and background commands. Run no polling loops, and never relay messages or status between agents.

#### Topology

- **One owner per stream.** The owner is the only writer of its worktree and branch and carries the stream from build to a mergeable head. You never author or edit code. Rebases, conflict fixes and rework go to owners. You merge passed streams into local main.
- **A fresh worker for each independent task.** Its brief carries everything it needs, including each upstream report it depends on, pasted in full. Workers can't see their siblings. Each writer gets its own worktree. Pick each worker's model per `references/model-roles.md`.
- **A sub-coordinator only when one area has many parallel workers.** It owns that area's workers and briefs and sends you one rollup, never raw worker reports. Stop at three levels: you, sub-coordinators and workers. Keep about ten workers in flight per coordinator, and start the next one as each finishes instead of waiting on a whole batch.
- **Fork when new work needs a worker's built state,** such as its worktree, uncommitted changes or a running process. Message a worker only for a follow-up on the same work. Never message one to check on it, because a message restarts an idle agent.
- **Each stream gets a verifier that isn't its author,** on a different model family per `references/model-roles.md`. A stream merges only on that verifier's pass at the current head.
- **Start with one unit.** Take it through brief, owner, verifier and merge before you fan out, so a flaw in the brief costs one agent instead of fifty. On near-identical cheap units, the first unit is that test.

#### Supervision

- **Each brief names the evidence that proves the work is done,** such as a command and its expected output, a **live-verification** check or an artifact. It also names the goal, the paths the worker may and may not write, and the actions it must not take. If you can't name the evidence, the unit isn't scoped yet.
- **Read the diff or the artifact, not only the worker's summary.** Green tests are an input to a verdict, not a verdict. Behavioral work needs more than a type check. A verdict covers one head commit, so a new commit needs a new verdict. Read a sample of each sub-coordinator's briefs while its workers run, and fix its instructions when one fails.
- **Send back work that drifts from scope or grows past what was asked.** Keep only the fixes that block the program, and park the rest as follow-ups.
- **Check a stream's live state before you report on it,** with `git log`, `git worktree list` and the checks themselves, not the worker's last report. Account for every worker you spawned as done, replaced or absorbed into another worker's scope.
- **Stop or replace a worker that stalls or loops.** Judge it by its commits, not its status text. Retry by cause: a smaller scope after a context or memory limit, the same brief after a dropped connection, and a different model after a tool error. After two retries, drop the unit and replan around it. When a stopped worker returns late, check its result against the stream's current state, and hand any unique findings to a fresh worker.
- **Ask the user only for a real decision or a blocker,** such as an irreversible action, a product or taste call that no experiment settles, or a dead end that survived a replan. Rebase mechanics, retries, flaky tests, review triage and "should I keep going" never reach the user. Pushing stays the user's call.

Each stream lands per the Landing playbook.

**Reply:** what landed against the goal, each stream's live state and verdict with its commits, what was dropped and why, the decisions waiting on the user, and that nothing was pushed.
