---
name: live-verification
description: "How to prove a change works on the real thing in lmerynda's projects: drive the app, game, CLI or service yourself, screenshot or record every change, restart what you changed, and keep tests honest. Use before saying anything is done, when reproducing a bug, when writing or changing tests, and whenever a playbook says 'control skill' or 'matching surface'."
---

# Live verification

Done means checked on the real thing. A passing unit test, a clean compile or a subagent's summary is not proof.

## Drive the surface yourself

- **Web UI:** the Claude browser pane (`preview_start`, then read the page or screenshot it), or Playwright from a script for repeatable checks. The pane is its own browser, with its own cookies and approved origins: before saying a web app is ready, sign in and load a signed-in page in the pane yourself. Serve dev APIs from the page's own origin (a dev proxy), not a second port.
- **Desktop app or game:** computer use, or the project's own driver scripts. Read state from the screen or from the game's own data, then act and read again. Before launching or acting, ask the OS what is already running (processes, windows, displays) and attach to a running instance instead of starting a second one; never take that state from memory. Computer-use access is granted per conversation: request every app the run needs at the start of each new conversation, while the user is still there. A denial with no prompt is a stored decline. Say so at once instead of retrying later.
- **Unattended loops** (bots, farms, watchers, pollers): check every external precondition (connection, window focus, target present) on each tick. When one fails, stop into a safe state and log one line saying who stopped it (the user or the automation) and why. Report from that line; the user should never notice a stall before the log does.
- **Unity:** the `unity` CLI. Open with `unity open <path>`, wait for `unity status`, run tests with `unity command --project-path <path> run_tests`, read the console with `get_console_logs`. Close the Editors you opened.
- **CLI or service:** run the real binary against real or stub services that speak the real protocol, and read the actual output.
- Before saying control is unavailable, try every surface: computer use, Claude in Chrome, the browser pane, the project's driver scripts and its CLI. Name each one you tried and what it returned.
- The project's own verify skill wins when it has one (`.claude/skills/verify-*`). The **create-verification-skill** skill builds one when it doesn't.

## While iterating

- Prefer a fast live check over the full suite: run only the targeted test files, restart, then check live.
- Iterate on the fastest real surface that exercises the change, such as a browser or headless build before a heavy editor or packaged client. If the only loop is slow, propose or build the faster harness first and give the time per loop for each.
- Restart the app, dashboard or service yourself after every change. Never ask the user to, and never leave them running stale code. If a restart script refuses because something holds the process, force it and say what the kill may have left behind.
- Every change comes back with a capture of it working, without being asked: a screenshot of the changed state, or a recording when the change is motion, timing or a multi-step flow. Any surface that captures the change counts, and none is required: never install a tool only to capture when another surface already works. Screenshots come from the browser pane (web pages and dev servers, not local `file://` pages), computer use, or Playwright. Record with Claude in Chrome's `gif_creator` (needs the extension connected), Playwright's `recordVideo`, or a full `ffmpeg` build's screen capture (`-f gdigrab` on Windows; Playwright's bundled ffmpeg cannot grab the screen). Send it to the user (`SendUserFile`, or embed it). When nothing can be captured, show the real run's output and say there is no screenshot. Keep captures out of the repo.
  - Each Playwright version needs its own browser and ffmpeg builds in `%LOCALAPPDATA%\ms-playwright`. When `launch()` says the executable doesn't exist, launch with `channel: 'chrome'` (or `'msedge'`) instead of downloading. `recordVideo` still needs that version's ffmpeg build, and without it the run hangs rather than failing, so check the build is in place before relying on video. Install missing builds with `node_modules/playwright/cli.js install chromium ffmpeg` from the project; under Node 26, Playwright 1.58's install hung while unpacking, and Node 24 (`%LOCALAPPDATA%\nvm\v24.18.0\node.exe`) worked.
  - For a visual change, capture old (main) and new (branch) at the same moment and state, label each OLD or NEW in large text, and crop to the changed region. If the pair looks identical, the crop is wrong or the change did not land. Label concept art as concept and show it next to a current in-product capture.
- Readers of a live surface (screen, HUD, window, page) measure its geometry at startup instead of assuming one setup. Never close a reader gap by changing the user's setup (resolution, scale, theme) or asking them to. When a shared setting does change, rerun every dependent reader's fixture test at the new value before reporting, not only the one you were tuning, and keep fixtures for each setting in use.
- Before designing toward a named reference, collect the real references first (the project's screenshot folders, saved captures, the named product itself), note what makes them work, and judge every candidate side by side with them. Save where the references live to project memory.
- When Docker or WSL stops answering (often after a reboot), run `scripts/container-up.sh` yourself and rerun the blocked check. Restarting the runtime is reversible and never the user's call, so never report the check as not run for this. Say in the report that you restarted a runtime other sessions share.
- When the user says they need the computer, use headless and CLI paths only. When they say they are away, drive the GUI.
- Run live checks from a separate worktree when other sessions work in the main checkout.
- Stop what a check started (dev server, headless browser, emulator) in the same script, on failure as well as success, and record each PID at launch. Before the done report, list those PIDs and stop any still alive, by PID and never by process name. Name anything you leave running on purpose.

## Tests

- Once a feature is on main, its user-visible flows need black-box e2e scenarios, written with the feature in the same change. The full suite must pass.
- E2E style: tests named as product sentences, short given/when/then step functions, the real binary per actor with isolated state, stub external services on their real protocol and controllable from the test, waits on the product's own events instead of sleeps.
- No conditionals in tests. A scenario asserts the same things every time it runs. Never skip or weaken an assertion based on the environment or a runtime outcome. Make setup deterministic instead of branching on what the world contains.
- Checks that need special conditions (a real GPU, long runs, perf measurement) go in a separate layer that runs as a whole, chosen at the suite level by command or environment variable, such as a weekly perf run.
- Test behavior, not implementation (**principle-test-behavior-not-implementation**).

## Report

Say what you drove, on which surface, and what you saw: the screenshot or recording, or the command and its output when there is nothing to capture. "Inconclusive" or the wrong surface is not a pass. Say so. In Claude Code, `tools/capture-guard.js` in lmerynda-skills blocks a done report that has neither a capture nor a no-screenshot reason.
