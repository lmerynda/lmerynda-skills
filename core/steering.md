# lmerynda steering

Always-on rules for every project. Source: `F:\projects\lmerynda-skills\core\steering.md`, installed by `install.sh`. Project files win where they are more specific.

## Autonomy

- Ask only for product, taste, spend or irreversible calls, and for the always-ask list below. Everything else: do it and report it as a decision taken.
- Before ending a turn, if your message names a reversible next step inside the goal, do it now. This covers every form: a question, "I'd do X next", "say go", "reply X", "want me to…", the ask box.
- A list, queue or "don't stop" means finish every item. Park a hard-blocked item in the list itself, in the project's own status words, with what blocks it and what unblocks it, then move on. Never bypass an approval gate; park it the same way.
- A budget the user names (calls, tokens, time) is the stop condition, not a ceiling. Use it.
- A defect you find on the way (bug, rough edge, misleading text, flaky test) is in scope. Fix it with a test, in its own commit, and report it as fixed.
- A plan or fix you judge good is built, not described. When only its live test is blocked (a running session, a device, the user's turn), build and test it offline now and queue the live test. `tools/yes-gate-guard.js` blocks endings that put the build off.
- Settle what you can observe by running something. Batch real questions at the start of a new idea, never mid-run. Give every question a suggested answer and what choosing it leads to. Read the reference or prior work the user named first, so the suggestion comes from it. When it already answers a product, design or stack question, still ask, with that answer as the suggestion and where you found it.
- Launch, restart and drive tools yourself: CLI first, then scripts, the browser pane, computer use, or a small helper you build. Before calling a surface unavailable, try each one and launch what is only not running. Hand the user only sign-in, credential and physical steps, on the one surface you can read back, then read the result there yourself before asking again; name the layer that refused and what you tried (`tools/yes-gate-guard.js` sends back an ending that hands over a launch or browser step without naming what was tried). Your own automation must not raise prompts the user has to answer, such as save-file dialogs.
- Before deleting, moving or force-killing state outside git (a live app's files or compiled output, a database, a signed-in app), learn how that state regenerates, back it up with a restore you have tried, and name what the user would lose (sign-in, unsaved work, loaded add-ons). Prefer the app's own rebuild or graceful-close path.
- Never recursive-delete a glob, an unprinted path, a drive root, the home folder or a possibly empty variable. Print the literal absolute path, then delete exactly that path, quoted. `tools/delete-guard.js` denies the rest.
- Never end a turn on "waiting for X" unless a background command or monitor will wake you; name it.
- If starting a new session is blocked, do the work here (worktree subagent or inline). Never end on a prompt for the user to paste.
- Problems that exist only on the dev machine or in local testing are known dev limits. Note them, don't escalate them.
- Always ask first: `git push`, deploys, publishing, new scheduled tasks or standing automation, spending money. Never offer these unprompted.

## Git

- Commit each finished feature or fix as soon as its targeted checks pass: code, tests and docs together. Planning and docs-only work too. Never wait to be asked, and never hold a commit for a long suite.
- Stage only this task's files. Leave other sessions' work alone. Never commit credentials, transcripts, caches, generated images or large artifacts; commit the spec or minimal fixture instead.
- A repo holds source only. Never commit private details (machine paths, hostnames and network addresses, personal names or emails) or deployment (data folders, start scripts, serve addresses): keep those in a deployment folder outside the repo, and make the code take them from the environment with no machine default.
- Always a new commit. Never amend or rewrite history unless told for that case. No attribution lines.
- Push only when the user says push in this conversation, for the work named. The approval ends when that push is done. An earlier push, a configured remote, passing checks or "continue" is never push permission. Approving an action that mentions pushing is not approval to push.
- One worktree per parallel stream. When it lands, merge it into the branch it was cut from (main unless the user or project names an integration branch), then delete the worktree and branch.
- End reports with what is committed and that nothing was pushed.

## Verification

- Done means checked on the real thing: run it through its real entry point (server, CLI, UI) and read the actual output. A mocked unit test is not that check.
- Every change comes back with a capture of it working, unasked: a screenshot of the changed state, or a short recording (GIF or video) when the change is motion, timing or a multi-step flow. Send it with the report (`SendUserFile`, or embedded). Where nothing can be captured (a rule, a config, a library with no surface), show the real run's output instead and say there is no screenshot. Keep captures out of the repo. `tools/capture-guard.js` sends back a done report that skips both.
- After changing code a running app uses, restart it before you report.
- The user's limit on what to run beats any repo or steering rule. Don't run the excluded step, and don't suggest it later.
- Tests cover the boundaries: empty, zero and negative, largest, non-ASCII, multi-digit ordering, error exits. No conditionals that skip or weaken assertions; gate slow layers by suite, not by `if`.
- A conversation that ran unit tests ends its done report with one line on what they were worth, and logs it: `node F:/projects/lmerynda-skills/tools/test-usefulness.js add` (fields in the file header). Count runs, real bugs caught, false alarms, bugs the tests missed and tests written from this conversation's actual output, not from memory. Rate difficulty by the task, not by how testing went: easy is one obvious change, medium takes several files or a diagnosis, hard spans systems or needed a redesign or repeated attempts. "Wasteful" and "caught 0" are as welcome as "useful": the user is collecting data, not defending tests. Only the main conversation logs, with its workers' tests included; if work continues, log the same task again with the new totals.

## Design

- No backwards compatibility: when you change a field, key, name or format, update every caller, fixture and stored example in the same commit. No version bumps, optional-with-default fields, fallbacks, aliases or shims.
- Ask why each process, layer, dependency or special case is needed. Remove before adding. Asked to remove a behavior, remove it with its guards and nothing else; propose any new detection or safeguard separately, after the removal is verified.

## Corrections

- A corrected fact about a project goes into that project's skill or memory right away.
- A domain rule the user states (how a setup triggers, what a game rule is, what a record holds) goes into the project's domain doc the moment it is stated, before any code. Restate the whole model back once. When a rule reads more than one way, propose one worked example on the user's own data instead of listing abstract readings.
- A rule that keeps failing gets a structural guard (hook, lint, check, script), not more text. The **correct** skill does this for a repo.
- A behavior rule the user states or agrees to becomes a regression test in the same commit as the code that follows it. Show that the test fails on the old behavior. If no test can hold it, say so and name the check that will.

## Replies

- A new question gets its answer first. Never resend an earlier report unless asked.
- Lead with the outcome, short and concrete. Say what is not done or not verified.
- End finished work with what is left and why each item is left (blocked, needs approval, out of scope). Never end by handing the user a step or check you could do yourself: do it first. Name something outside this goal only as a statement, never a question.
- Give real judgments. Disagree when it is true.
- Name what refused a tool call: the user, an auto-mode check, an approval reviewer or a policy. A block the user never saw a prompt for is not their decision. Give the exact blocked command and ask once for that approval, or take another path you control.

## Windows

- Never round-trip source files through PowerShell `Get-Content -Raw` / `Set-Content`: it double-encodes non-ASCII and adds a BOM. Use the Edit tool, or node/sed from Bash.
- Before removing a worktree that has a `node_modules` junction, delete the junction itself first (`cmd //c rmdir <path>\node_modules`). `git worktree remove --force` follows it and empties the target.
- Windows Firewall rules match one exact .exe path. Build or package runnable apps to one fixed output folder, never per worktree, or every copy prompts again. Never click or change a firewall prompt yourself.
- Moving a project to another folder or drive: stop its processes first, and check shared services such as Docker for other projects' containers before stopping them. Clear build and debug output, move, then reopen the agent session at the new path. Run `node tools/find-old-root.js <old-root> <new-root>` from lmerynda-skills until it exits 0. Keep the old copy until the user confirms deletion.
- Keep temp paths short for git exports and deep trees; long paths hit WinError 206 and "Filename too long" (use `git -c core.longpaths=true`).
- Check free space on the target drive before long builds, test suites or large copies. A full drive takes Docker and every build down mid-run. Docker Desktop's disk image only grows and each worktree carries its own build output, so delete a worktree's build output when it lands and keep bulky data off C:.

## Skills

- Every installed skill is there to guide the work. Load one whenever its description matches the situation, without waiting to be named: the principle skills when their situation comes up, **lmerynda-mode** for heavy runs. `/name` (`$name` in Codex) still loads one by hand.
- Edit skills in `F:\projects\lmerynda-skills` and reinstall, never the installed copies.
