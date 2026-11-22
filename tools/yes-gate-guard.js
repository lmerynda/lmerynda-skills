#!/usr/bin/env node
// Claude Code Stop hook: block a turn that ends by asking permission for a reversible step the agent could just do.
// Steering Autonomy says to ask only for product, taste or irreversible calls; prose alone kept failing.
// usage (hook):  {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node <repo>/tools/yes-gate-guard.js"}]}]}}
// usage (check): node tools/yes-gate-guard.js --test   (exit 1 if a fixture is misjudged)
const fs = require('fs');

const OFFER = /\b(want me to|shall i|should i|would you like me to|ok(?:ay)? to (?:go|proceed|start|continue|apply|add)|go ahead and|proceed with|let me know if (?:you want|i should))\b/i;
// Steps that stay ask-first: steering "Always ask first" plus irreversible actions.
const ASK_FIRST = /\b(push|deploy|publish|post|send|delete|remove|drop|wipe|purchase|buy|pay|spend|schedul\w*|cron|force|release|merge into main|rewrite history|amend)\b/i;

// The desktop app's wrap_up tool carries the turn's closing question in input.ask, outside the message text.
// An ask is always a question, so a bare next step ("Build the X scenarios next?") is an offer too.
const NEXT_STEP = /^(?:yes,? )?(build|start|go on|continue|fix|make|run|add|cover|tune|measure|apply|write|implement|test|try|do|finish|wire|extend|update|move on)\b|\bnext\?$/i;
const CHOICE = /^(which|what|how|where|who)\b|\bor\b/i;
function judgeAsk(ask) {
  const q = (ask || '').trim();
  if (!q.endsWith('?') || ASK_FIRST.test(q) || CHOICE.test(q)) return '';
  if (!OFFER.test(q) && !NEXT_STEP.test(q)) return '';
  return 'The wrap_up ask offers a reversible, in-scope next step. Steering Autonomy: ask only for product, taste or irreversible calls. Do that step now and report the result; ask only if it is really a product or taste call, phrased as that decision.';
}

// Judge one final assistant message. Returns a reason string to block, or '' to allow the stop.
function judge(text) {
  const tail = (text || '').trim().replace(/[*_`\s]+$/, '');
  if (!tail.endsWith('?')) return '';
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
  ['Faction-first layout or size-first?', false],
];

if (process.argv.includes('--test')) {
  let bad = 0;
  for (const [text, block] of FIXTURES) if (!!judge(text) !== block) { bad++; console.log(`misjudged (expected ${block ? 'block' : 'allow'}): ${text}`); }
  for (const [ask, block] of ASK_FIXTURES) if (!!judgeAsk(ask) !== block) { bad++; console.log(`misjudged ask (expected ${block ? 'block' : 'allow'}): ${ask}`); }
  const n = FIXTURES.length + ASK_FIXTURES.length;
  console.log(bad ? `${bad} fixture(s) misjudged` : `ok: ${n} fixtures`);
  process.exit(bad ? 1 : 0);
}

let input = '';
process.stdin.on('data', d => (input += d)).on('end', () => {
  let hook = {}; try { hook = JSON.parse(input || '{}'); } catch {}
  if (hook.stop_hook_active || !hook.transcript_path) return;
  let reason = ''; try { reason = judge(lastAssistantText(hook.transcript_path)) || judgeAsk(lastWrapUpAsk(hook.transcript_path)); } catch { return; }
  if (reason) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
});
