#!/usr/bin/env node
// Claude Code Stop hook: block a turn that ends by asking permission for a reversible step the agent could just do.
// Steering Autonomy says to ask only for product, taste or irreversible calls; prose alone kept failing.
// usage (hook):  {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node <repo>/tools/yes-gate-guard.js"}]}]}}
// usage (check): node tools/yes-gate-guard.js --test   (exit 1 if a fixture is misjudged)
const fs = require('fs');

const OFFER = /\b(want me to|shall i|should i|would you like me to|ok(?:ay)? to (?:go|proceed|start|continue|apply|add)|go ahead and|proceed with|let me know if (?:you want|i should))\b/i;
// Steps that stay ask-first: steering "Always ask first" plus irreversible actions.
const ASK_FIRST = /\b(push|deploy|publish|post|send|delete|remove|drop|wipe|purchase|buy|pay|spend|schedul\w*|cron|force|release|merge into main|rewrite history|amend)\b/i;

// A turn that hands the user a prompt to paste into a new session, because starting one was blocked, instead of doing the work.
const HANDOVER = /\b(paste (?:this|it|the following|the prompt|the brief)\b(?! link)|start it (?:yourself|in the (?:desktop )?app)|open a new session (?:in|and paste))/i;
// A statement ending that puts off a reversible build the agent judged good: "haven't built it", "I'll build it once you stop the run".
const DEFER = /\b(?:have(?:n't| not)|did(?:n't| not)|not yet|nothing is) (?:built|implemented|started|applied|written|coded|made)\b|\bnot (?:built|implemented) (?:it |them |this |that )?yet\b|\bI(?:'ll| will) (?:build|implement|start|apply|make|write|do) (?:it|them|this|these|that|the [\w-]+(?: [\w-]+)?)? ?(?:when|once|after|as soon as) you\b|\b(?:waiting|wait) (?:for|on) you to (?:stop|pause|say|approve|confirm|pick)\b/i;
const OWN_CALL = /\b(?:product|taste|your) (?:call|decision)\b/i;
const NOT_STARTED = /\b(?:can(?:no|')t|could(?:n't| not)|won't|unable to|blocked (?:me )?from) (?:start|open|creat)\w* (?:a |the |that )?(?:new )?session|nothing has started/i;

// A turn that calls a tool surface unavailable and hands the user a launch or browser step, without naming what was tried.
// Steering Autonomy: drive tools yourself and hand over only sign-in, credential and physical steps.
const UNAVAILABLE = /\b(browser pane|in-app browser|built-in browser|claude in chrome|chrome|edge|computer use|the pane)\b[^.\n]{0,60}\b(?:is ?n[o']t|not|un)(?: currently)? ?(?:available|connected|reachable|running)|\b(?:can(?:no|')t|could(?:n't| not)|unable to) (?:reach|open|use|access|drive|control) (?:the |your )?(browser pane|in-app browser|built-in browser|browser|chrome|edge|computer use)\b/i;
const HAND_STEP = /\b(?:please|could you|can you|you(?:'ll)? (?:need|have) to|once you(?:'ve)?)\s+(?:open|start|launch|run|click|create|set up|go to)\b/i;
const TRIED = /\btried\b/i;

// The desktop app's wrap_up tool carries the turn's closing question in input.ask, outside the message text.
// An ask is always a question, so a bare next step ("Build the X scenarios next?") is an offer too.
const NEXT_STEP = /^(?:yes,? )?(build|start|go on|continue|fix|make|run|add|cover|tune|measure|apply|write|implement|test|try|do|finish|wire|extend|update|move on)\b|\bnext\?$/i;
const CHOICE = /\b(which|what|how|where|who)\b|\bor\b/i;
function judgeAsk(ask) {
  const q = (ask || '').trim();
  if (!q.endsWith('?') || ASK_FIRST.test(q) || CHOICE.test(q)) return '';
  if (!OFFER.test(q) && !NEXT_STEP.test(q)) return '';
  return 'The wrap_up ask offers a reversible, in-scope next step. Steering Autonomy: ask only for product, taste or irreversible calls. Do that step now and report the result; ask only if it is really a product or taste call, phrased as that decision.';
}

// Judge one final assistant message. Returns a reason string to block, or '' to allow the stop.
function judge(text) {
  if (HANDOVER.test(text || '') && NOT_STARTED.test(text || '')) return 'This turn hands the user a prompt for a new session because starting one was blocked. Do the work here instead: a worktree subagent, else inline in this session. Never stop on a hand-over.';
  if (UNAVAILABLE.test(text || '') && HAND_STEP.test(text || '') && !TRIED.test(text || '')) return 'This turn calls a tool surface unavailable and hands the user a launch or browser step. Steering Autonomy: try every surface yourself (CLI, scripts, the browser pane, Claude in Chrome, computer use), launch what is only not running, and hand over only sign-in, credential and physical steps. Do the step, or name each surface you tried and what it returned.';
  const tail = (text || '').trim().replace(/[*_`\s]+$/, '');
  if (!tail.endsWith('?')) {
    const closing = tail.split(/(?<=[.!])\s+|\n+/).filter(s => s.trim()).slice(-2).join(' ');
    if (!DEFER.test(closing) || ASK_FIRST.test(closing) || OWN_CALL.test(closing)) return '';
    return 'This turn ends by putting off a reversible, in-scope build. Steering Autonomy: build and test it now; when only the live test is blocked, build and test offline and queue the live test. If it is really a product or taste call, say so as that decision with your recommendation.';
  }
  const sentences = tail.split(/(?<=[.!?])\s+|\n+/).filter(s => s.trim());
  const last = sentences[sentences.length - 1] || '';
  if (!OFFER.test(last) || ASK_FIRST.test(last)) return '';
  return 'This turn ends by asking permission for a reversible, in-scope step. Steering Autonomy: ask only for product, taste or irreversible calls. Do the step you recommended now and report the result; if it is really a product or taste call, restate it as that decision with your recommendation.';
}

// The ask of a wrap_up call made after the user's last typed message, or ''.
function lastWrapUpAsk(transcriptPath) {
  const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    let ev; try { ev = JSON.parse(lines[i]); } catch { continue; }
    const c = ev.message && ev.message.content;
    if (ev.type === 'user' && !ev.isSidechain && !ev.isMeta && (typeof c === 'string' || (c || []).some(p => p.type === 'text'))) return '';
    if (ev.type !== 'assistant' || !Array.isArray(c)) continue;
    const call = c.find(p => p.type === 'tool_use' && /(^|__)wrap_up$/.test(p.name || ''));
    if (call) return (call.input && call.input.ask) || '';
  }
  return '';
}

function lastAssistantText(transcriptPath) {
  const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    let ev; try { ev = JSON.parse(lines[i]); } catch { continue; }
    if (ev.type !== 'assistant' || !ev.message) continue;
    const c = ev.message.content;
    const text = typeof c === 'string' ? c : (c || []).filter(p => p.type === 'text').map(p => p.text).join('\n');
    if (text.trim()) return text;
  }
  return '';
}

const FIXTURES = [
  ['Tests pass. The next gap is the iron price curve. Want me to add the sweep for it?', true],
  ['Added the bonus at 10%. Should I also run the 120-turn sim to check balance?', true],
  ['Map regenerated with the new grouping. Shall I apply the same rules to the FastAPI repo?', true],
  ['Committed as abc123. Nothing pushed. Want me to push it?', false],
  ['The old worktree is merged. Should I delete the branch?', false],
  ['Two directions: a faction-first layout or a size-first one. Which do you prefer?', false],
  ['Done: 12 scenarios pass, report is in docs/report.md.', false],
  ['Want me to add the sweep?\n\nDone anyway: the sweep is in and passing.', false],
  ["I can't start the session from here because you're using Remote Control, so nothing has started. Start it in the desktop app: open a new session in F:\\projects\\x and paste this.", true],
  ['Auto mode blocked me from starting a session, so nothing has started. Paste this brief into a new session:\n```text\nDesign phase only\n```', true],
  ['Starting a new session was blocked, so I did the work here in a worktree subagent. Tests pass, committed as abc123.', false],
  ['The preview is up. To open it on your phone, paste this link into its browser.', false],
  ['The browser pane is not available in this session. Please open Chrome and go to the Discord channel, then tell me when it is loaded.', true],
  ["I can't reach Chrome from here. Could you start Chrome so I can continue the scrape?", true],
  ['Chrome is not running, so I started it from the CLI and the scrape is going; 40 of 120 pages done.', false],
  ['The browser pane is not available here; I tried Claude in Chrome (not connected) and computer use (Chrome granted read-only). Please open the page in Chrome yourself.', false],
  ['The consent screen loaded in the browser pane. Please sign in there with your Google account and I will check the result.', false],
  ['Three causes found, all measured from the logs. I haven\'t built the fixes yet; I\'ll do it when you stop the run.', true],
  ['The RFC is in docs/rfc.md and option B is the best fit. Nothing is implemented yet.', true],
  ['The plan is solid. I\'ll build the retry queue once you say go.', true],
  ['Fixed the retry queue; tests pass. The live test waits for the next natural stop of the run.', false],
  ['Committed as abc123, not pushed yet. The site has not deployed.', false],
  ['Option A and B both work. I have not built either: which layout ships is your call.', false],
];

const ASK_FIXTURES = [
  ['Build the clock and defeat scenarios next?', true],
  ['Cover the rules no scenario tests yet?', true],
  ['Go on to step 2?', true],
  ['Fix both frictions?', true],
  ['Want me to tune the iron price?', true],
  ['Push the 3 commits?', false],
  ['Merge into main and delete the worktree?', false],
  ['Which UI direction?', false],
  ['Build which option?', false],
  ['Faction-first layout or size-first?', false],
];

function runTests() {
  let bad = 0;
  for (const [text, block] of FIXTURES) if (!!judge(text) !== block) { bad++; console.log(`misjudged (expected ${block ? 'block' : 'allow'}): ${text}`); }
  for (const [ask, block] of ASK_FIXTURES) if (!!judgeAsk(ask) !== block) { bad++; console.log(`misjudged ask (expected ${block ? 'block' : 'allow'}): ${ask}`); }
  // The block cap: MAX_BLOCKS per user turn, reset by a new typed user message.
  const os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yes-gate-test-'));
  const transcript = path.join(dir, 't.jsonl');
  const hook = { transcript_path: transcript, session_id: path.basename(dir), stop_hook_active: true };
  fs.writeFileSync(transcript, JSON.stringify({ type: 'user', uuid: 'u1', message: { content: 'go' } }) + '\n');
  const turn1 = [1, 2, 3].map(() => allowBlock(hook));
  fs.appendFileSync(transcript, JSON.stringify({ type: 'user', uuid: 'u2', message: { content: 'next' } }) + '\n');
  const turn2 = allowBlock(hook);
  if (String(turn1) !== 'true,true,false' || !turn2) { bad++; console.log(`block cap wrong: turn 1 ${turn1}, turn 2 ${turn2}`); }
  const n = FIXTURES.length + ASK_FIXTURES.length + 1;
  console.log(bad ? `${bad} fixture(s) misjudged` : `ok: ${n} fixtures`);
  process.exit(bad ? 1 : 0);
}

// The key of the user's last typed message, so blocks are counted per user turn.
function lastUserKey(transcriptPath) {
  const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    let ev; try { ev = JSON.parse(lines[i]); } catch { continue; }
    const c = ev.message && ev.message.content;
    if (ev.type === 'user' && !ev.isSidechain && !ev.isMeta && (typeof c === 'string' || (c || []).some(p => p.type === 'text'))) return ev.uuid || String(i);
  }
  return '';
}

// At most MAX_BLOCKS per user turn. The guard keeps its own count instead of returning early on
// stop_hook_active: in the desktop app the guard was seen not blocking an ending its judge blocks,
// most likely because another Stop hook had already set that flag.
const MAX_BLOCKS = 2;
function allowBlock(hook) {
  const os = require('os'), path = require('path');
  const file = path.join(os.tmpdir(), `yes-gate-${String(hook.session_id || 'x').replace(/[^\w-]/g, '')}.json`);
  const key = lastUserKey(hook.transcript_path);
  let state = {}; try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const blocks = state.key === key ? state.blocks || 0 : 0;
  if (blocks >= MAX_BLOCKS) return false;
  fs.writeFileSync(file, JSON.stringify({ key, blocks: blocks + 1 }));
  return true;
}

if (require.main !== module) module.exports = { judge, judgeAsk };
else if (process.argv.includes('--test')) runTests();
else {
  let input = '';
  process.stdin.on('data', d => (input += d)).on('end', () => {
    let hook = {}; try { hook = JSON.parse(input || '{}'); } catch {}
    if (!hook.transcript_path) return;
    let reason = ''; try { reason = judge(lastAssistantText(hook.transcript_path)) || judgeAsk(lastWrapUpAsk(hook.transcript_path)); } catch { return; }
    if (reason && allowBlock(hook)) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  });
}
