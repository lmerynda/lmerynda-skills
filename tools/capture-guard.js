#!/usr/bin/env node
// Claude Code Stop hook: block a turn that changed files and reports the work done without a capture of it working.
// Steering Verification says every change comes back with a screenshot or recording, or says why there is none; prose alone kept failing.
// A turn counts from the user's last typed message. It changed files when it called Edit, Write, NotebookEdit, or ran a git commit.
// It delivered a capture when it called SendUserFile, published an Artifact, or got an image back in a tool result.
// usage (hook):  {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node <repo>/tools/capture-guard.js"}]}]}}
// usage (check): node tools/capture-guard.js --test   (exit 1 if a fixture is misjudged)
// usage (dry run): node tools/capture-guard.js --judge <transcript.jsonl>   (prints block or allow with the reason)
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDIT_TOOLS = /^(Edit|MultiEdit|Write|NotebookEdit)$/;
const SHELL_TOOLS = /^(Bash|PowerShell)$/;
const COMMIT = /\bgit\b[^\n|;&]*\bcommit\b/;
const DONE = /\b(done|finished|completed?|committed|landed|merged|implemented|fixed|shipped)\b/i;
const NO_CAPTURE = /\bno (?:screenshot|capture|recording|visual)\b|\bnothing (?:to|can be|could be) captur|\bwithout a (?:screenshot|capture)\b|\bnot captur(?:able|ed)\b/i;

const typedUser = ev => {
  const c = ev.message && ev.message.content;
  return ev.type === 'user' && !ev.isSidechain && !ev.isMeta && (typeof c === 'string' || (c || []).some(p => p.type === 'text'));
};

function readEvents(transcriptPath) {
  const out = [];
  for (const line of fs.readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch {}
  }
  return out;
}

// The events since the user's last typed message, and that message's key.
function currentTurn(events) {
  for (let i = events.length - 1; i >= 0; i--) if (typedUser(events[i])) return { key: events[i].uuid || String(i), turn: events.slice(i + 1) };
  return { key: '', turn: events };
}

const hasImage = c => Array.isArray(c) && c.some(p => p.type === 'image' || (p.type === 'tool_result' && hasImage(p.content)));

// Returns a reason string to block, or '' to allow the stop.
function judgeTurn(turn) {
  let edited = false, captured = false, text = '';
  for (const ev of turn) {
    if (ev.isSidechain || !ev.message) continue;
    const c = ev.message.content;
    if (ev.type === 'user' && hasImage(c)) captured = true;
    if (ev.type !== 'assistant' || !Array.isArray(c)) continue;
    for (const p of c) {
      if (p.type === 'text' && p.text.trim()) text = p.text;
      if (p.type !== 'tool_use') continue;
      const name = String(p.name || '').replace(/^.*__/, ''), input = p.input || {};
      if (EDIT_TOOLS.test(name) || (SHELL_TOOLS.test(name) && COMMIT.test(input.command || ''))) edited = true;
      if (name === 'SendUserFile' || (name === 'Artifact' && (!input.action || input.action === 'publish'))) captured = true;
    }
  }
  const tail = text.trim().replace(/[*_`\s]+$/, '');
  if (!edited || captured || !tail || tail.endsWith('?') || !DONE.test(tail) || NO_CAPTURE.test(tail)) return '';
  return 'This turn changed files and reports the work without a capture. Steering Verification: every change comes back with a screenshot or recording of it working (SendUserFile, or embedded). Capture the changed state now and send it; where nothing can be captured, show the real run\'s output and say there is no screenshot.';
}

// At most MAX_BLOCKS per user turn, counted in a temp file, as in yes-gate-guard.js.
const MAX_BLOCKS = 2;
function allowBlock(sessionId, key) {
  const file = path.join(os.tmpdir(), `capture-guard-${String(sessionId || 'x').replace(/[^\w-]/g, '')}.json`);
  let state = {}; try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const blocks = state.key === key ? state.blocks || 0 : 0;
  if (blocks >= MAX_BLOCKS) return false;
  fs.writeFileSync(file, JSON.stringify({ key, blocks: blocks + 1 }));
  return true;
}

const user = (content, uuid) => ({ type: 'user', uuid, message: { content } });
const say = text => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const call = (name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name, input }] } });
const result = content => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content }] } });
const edit = call('Edit', { file_path: 'a.js' });

const FIXTURES = [
  ['bare done report after an edit', [edit, say('Done: the pump now drains first. Tests pass.')], true],
  ['done report after a git commit', [call('Bash', { command: 'git -C x commit -m "fix"' }), say('Fixed and committed as abc123.')], true],
  ['image sent with SendUserFile', [edit, call('mcp__ccd__SendUserFile', { path: 'shot.png' }), say('Done: the panel is wider.')], false],
  ['screenshot image in a tool result', [edit, result([{ type: 'image', source: {} }]), say('Fixed: the label no longer wraps.')], false],
  ['artifact published', [edit, call('Artifact', { file_path: 'p.html' }), say('Done, the page is live.')], false],
  ['no-screenshot reason stated', [edit, say('Done: steering rule added. No screenshot: a rule has no surface; check-skills passed.')], false],
  ['no edits this turn', [call('Read', { file_path: 'a.js' }), say('Done reading: the pump drains last.')], false],
  ['non-completion message', [edit, say('The build still fails on the shader import; looking at the loader next.')], false],
  ['ends on a question', [edit, say('Two layouts are in. Which one do you prefer?')], false],
  ['edit before the last typed message', [edit, say('Done.'), user('and the colours?', 'u9'), say('They come from theme.css; done looking.')], false],
  ['empty turn', [], false],
];

function runTests() {
  let bad = 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-guard-test-'));
  const transcript = path.join(dir, 't.jsonl');
  for (const [label, turn, block] of FIXTURES) {
    fs.writeFileSync(transcript, [user('go', 'u1'), ...turn].map(e => JSON.stringify(e)).join('\n') + '\n');
    if (!!judgeTurn(currentTurn(readEvents(transcript)).turn) !== block) { bad++; console.log(`misjudged (expected ${block ? 'block' : 'allow'}): ${label}`); }
  }
  // The block cap: MAX_BLOCKS per user turn, reset by a new typed user message.
  const session = path.basename(dir);
  const turn1 = [1, 2, 3].map(() => allowBlock(session, 'u1'));
  const turn2 = allowBlock(session, 'u2');
  if (String(turn1) !== 'true,true,false' || !turn2) { bad++; console.log(`block cap wrong: turn 1 ${turn1}, turn 2 ${turn2}`); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `${bad} fixture(s) misjudged` : `ok: ${FIXTURES.length + 1} fixtures`);
  process.exit(bad ? 1 : 0);
}

if (require.main !== module) module.exports = { judgeTurn };
else if (process.argv.includes('--test')) runTests();
else if (process.argv[2] === '--judge') {
  const reason = judgeTurn(currentTurn(readEvents(process.argv[3])).turn);
  console.log(reason ? 'block: ' + reason : 'allow');
} else {
  let input = '';
  process.stdin.on('data', d => (input += d)).on('end', () => {
    let hook = {}; try { hook = JSON.parse(input || '{}'); } catch {}
    if (!hook.transcript_path) return;
    let reason = '', key = '';
    try { const t = currentTurn(readEvents(hook.transcript_path)); key = t.key; reason = judgeTurn(t.turn); } catch { return; }
    if (reason && allowBlock(hook.session_id, key)) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  });
}
