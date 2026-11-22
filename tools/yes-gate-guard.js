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
const NOT_STARTED = /\b(?:can(?:no|')t|could(?:n't| not)|won't|unable to|blocked (?:me )?from) (?:start|open|creat)\w* (?:a |the |that )?(?:new )?session|nothing has started/i;

// Judge one final assistant message. Returns a reason string to block, or '' to allow the stop.
function judge(text) {
  if (HANDOVER.test(text || '') && NOT_STARTED.test(text || '')) return 'This turn hands the user a prompt for a new session because starting one was blocked. Do the work here instead: a worktree subagent, else inline in this session. Never stop on a hand-over.';
  const tail = (text || '').trim().replace(/[*_`\s]+$/, '');
  if (!tail.endsWith('?')) return '';
  const sentences = tail.split(/(?<=[.!?])\s+|\n+/).filter(s => s.trim());
  const last = sentences[sentences.length - 1] || '';
  if (!OFFER.test(last) || ASK_FIRST.test(last)) return '';
  return 'This turn ends by asking permission for a reversible, in-scope step. Steering Autonomy: ask only for product, taste or irreversible calls. Do the step you recommended now and report the result; if it is really a product or taste call, restate it as that decision with your recommendation.';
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
];

if (process.argv.includes('--test')) {
  let bad = 0;
  for (const [text, block] of FIXTURES) if (!!judge(text) !== block) { bad++; console.log(`misjudged (expected ${block ? 'block' : 'allow'}): ${text}`); }
  console.log(bad ? `${bad} fixture(s) misjudged` : `ok: ${FIXTURES.length} fixtures`);
  process.exit(bad ? 1 : 0);
}

let input = '';
process.stdin.on('data', d => (input += d)).on('end', () => {
  let hook = {}; try { hook = JSON.parse(input || '{}'); } catch {}
  if (hook.stop_hook_active || !hook.transcript_path) return;
  let reason = ''; try { reason = judge(lastAssistantText(hook.transcript_path)); } catch { return; }
  if (reason) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
});
