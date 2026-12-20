// Extract the user's typed prompts from Claude Code and Codex transcripts, each with the agent text it answered.
//
// usage: node tools/extract.js --out <file.jsonl|file.tsv> [--since 7d|<ISO>] [--idle-hours 2] [--state <state.json>]
//
// With --state, each session resumes after the last prompt a previous run took from it, and the
// updated marks go to <out>.next-state.json. Copy that over the state file only once the run that
// consumed the batch has finished, so a failed run is retried next time.
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') && acc.push([a.slice(2), all[i + 1]]), acc), []));
if (!args.out) { console.error('--out is required'); process.exit(2); }
const now = Date.now();
const idleMs = Number(args['idle-hours'] ?? 0) * 3600e3;
const since = !args.since ? 0 : /^\d+d$/.test(args.since) ? now - parseInt(args.since) * 86400e3 : Date.parse(args.since);
const state = args.state && fs.existsSync(args.state) ? JSON.parse(fs.readFileSync(args.state, 'utf8')) : { sessions: {} };
const home = os.homedir();

// Scheduled sweep and digest runs start with these markers; mining them would make the loop reflect on itself.
// A project program that opens a session through the plain CLI with a hand-over brief writes [lmerynda-handover]:
// its metadata looks like a person's, so the marker is the only way to tell nobody typed it.
const SELF = /\[lmerynda-(sweep|digest|handover)\]/;
// Sessions another agent started (review councils, dispatched workers) open with a role brief, not a user prompt.
const AGENT_BRIEF = /^(Act as |You are (a|an|the) )/;
// A session another session spawned (a review seat, a judge, a brief run in a temp folder) carries a derived-from
// record with via "subprocess". Its prompt is the spawning agent's text, whatever it opens with.
const startedBySession = events => events.some(o => o.type === 'derived-from' && (o.sessions || []).some(s => s.via === 'subprocess'));
// Background helpers (prompt suggestions, session naming, memory passes) send only program-written briefs,
// each opening "You are <doing>". A session where every prompt reads that way has no typed prompt in it.
const PROGRAM_BRIEF = /^You are /;
// A session a program started (Claude Agent SDK entrypoint, a Codex originator other than the interactive clients)
// that holds a single prompt is a one-shot harness run: a bench task, an eval judge, a lesson miner. Nobody typed it.
// SDK sessions with follow-ups stay, since some UIs on the SDK carry a person's prompts.
const INTERACTIVE_CODEX = /^(Codex Desktop|codex_cli_rs|codex_vscode)$/;
function programmatic(tool, events) {
  if (tool === 'claude') return events.some(o => o.type === 'user' && /^sdk/.test(o.entrypoint || ''));
  const meta = events.find(o => o.type === 'session_meta');
  const origin = meta && meta.payload && meta.payload.originator;
  return !!origin && !INTERACTIVE_CODEX.test(origin);
}
// T3 Code relays (one thread's agent writing into another) and its notices that a delegated task or launched thread ended
// arrive as human-origin user events; skip those prompts, keep the session.
const NOISE =/^(<|# AGENTS\.md|Caveat:|\[Request interrupted|This session is being continued|<command-|Base directory for this skill|You are judging|<environment_context>|<user_instructions>|<turn_aborted>|Context handoff|\[T3 Code: the agent |Delegated task node:delegated-task:|The thread you launched, \[.*\]\(t3-thread:)/;

function walk(d, pred, acc = []) {
  if (!fs.existsSync(d)) return acc;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'subagents') walk(p, pred, acc); } else if (pred(p)) acc.push(p);
  }
  return acc;
}

// Decodes line by line: one string for a whole rollout can pass V8's 512 MB string limit.
function lines(p) {
  let buf = fs.readFileSync(p);
  if (p.endsWith('.zst')) buf = zlib.zstdDecompressSync(buf);
  const out = [];
  for (let start = 0; start < buf.length;) {
    let end = buf.indexOf(10, start);
    if (end < 0) end = buf.length;
    if (end > start) try { out.push(JSON.parse(buf.toString('utf8', start, end))); } catch {}
    start = end + 1;
  }
  return out;
}

// A dashboard host wraps each typed turn in its own system prompt, runtime and reply-format blocks, with the typed
// text last, after this marker. Keep only that text, or the 1500-character cut keeps nothing but the wrapper.
const REQUEST = '[CURRENT USER REQUEST -- respond to this]';

function clean(text) {
  text = String(text);
  const at = text.lastIndexOf(REQUEST);
  if (at >= 0) text = text.slice(at + REQUEST.length);
  return text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, '[paste]').replace(/\s+/g, ' ').trim();
}

// Each parser yields { ts, text, prev } for the user's typed prompts, in order.
// A message the user types while a turn runs is stored as a queued_command attachment, not a user event.
// One that arrives later as an ordinary user event too is yielded once.
function* claudeSession(events) {
  let prev = '';
  const queued = new Set();
  for (const o of events) {
    const a = o.attachment;
    if (o.type === 'attachment' && !o.isSidechain && a && a.type === 'queued_command' && a.origin && a.origin.kind === 'human') {
      const q = typeof a.prompt === 'string' ? a.prompt : Array.isArray(a.prompt) ? a.prompt.filter(b => b.type === 'text').map(b => b.text).join(' ') : '';
      if (q && !NOISE.test(q.trim())) { queued.add(clean(q)); yield { ts: o.timestamp, text: clean(q), prev, cwd: o.cwd }; }
      continue;
    }
    if (o.isSidechain || !o.message) continue;
    const c = o.message.content;
    const texts = typeof c === 'string' ? [c] : Array.isArray(c) ? c.filter(b => b.type === 'text').map(b => b.text) : [];
    if (o.type === 'assistant') { const t = clean(texts.join(' ')); if (t) prev = t; continue; }
    if (o.type !== 'user' || o.isMeta || (o.origin && o.origin.kind !== 'human')) continue;
    for (const t of texts) {
      if (NOISE.test(t.trim()) || queued.delete(clean(t))) continue;
      yield { ts: o.timestamp, text: clean(t), prev, cwd: o.cwd };
    }
  }
}

function* codexSession(events) {
  let prev = '', awaiting = false;
  for (const o of events) {
    const p = o.payload || {};
    if (o.type === 'event_msg' && p.type === 'task_started') {
      awaiting = /^(composer|user|remote)/.test((p.turn_attribution && p.turn_attribution.turn_trigger) || 'user');
    }
    if (o.type === 'response_item' && p.type === 'message' && p.role === 'assistant') {
      const a = clean((p.content || []).filter(b => b.type === 'output_text').map(b => b.text).join(' '));
      if (a) prev = a;
    }
    if (!awaiting) continue;
    const user = o.type === 'event_msg' && p.type === 'user_message' ? [p.message]
      : o.type === 'response_item' && p.type === 'message' && p.role === 'user' ? (p.content || []).filter(b => b.type === 'input_text').map(b => b.text) : [];
    const t = user.find(u => u && !NOISE.test(String(u).trim()));
    if (t) { yield { ts: o.timestamp, text: clean(t), prev }; awaiting = false; }
  }
}

function codexProject(events) {
  const meta = events.find(o => (o.type === 'session_meta' || o.type === 'turn_context') && o.payload && o.payload.cwd);
  return meta ? path.basename(meta.payload.cwd.replace(/\\/g, '/')) : '?';
}

const sources = [
  ...walk(path.join(home, '.claude', 'projects'), p => p.endsWith('.jsonl')).map(f => ({ tool: 'claude', f })),
  ...walk(path.join(home, '.codex', 'sessions'), p => p.endsWith('.jsonl')).map(f => ({ tool: 'codex', f })),
  ...walk(path.join(home, '.codex', 'archived_sessions'), p => /\.jsonl(\.zst)?$/.test(p)).map(f => ({ tool: 'codex', f })),
];

const rows = [], next = { sessions: { ...state.sessions } };
let skippedActive = 0, skippedSelf = 0, skippedAgent = 0, skippedHarness = 0;
for (const { tool, f } of sources) {
  const mtime = fs.statSync(f).mtimeMs;
  if (mtime < since) continue;
  if (now - mtime < idleMs) { skippedActive++; continue; }
  const id = path.basename(f).replace(/\.jsonl(\.zst)?$/, '');
  const mark = state.sessions[id] ? Date.parse(state.sessions[id]) : since;
  const events = lines(f);
  const prompts = [...(tool === 'claude' ? claudeSession(events) : codexSession(events))];
  if (prompts.length && SELF.test(prompts[0].text)) { skippedSelf++; continue; }
  if (prompts.length && (AGENT_BRIEF.test(prompts[0].text) || startedBySession(events) || prompts.every(p => PROGRAM_BRIEF.test(p.text)))) { skippedAgent++; continue; }
  if (prompts.length === 1 && programmatic(tool, events)) { skippedHarness++; continue; }
  const project = tool === 'codex' ? codexProject(events) : path.basename(String((prompts.find(p => p.cwd) || {}).cwd || path.dirname(f)));
  const fresh = prompts.filter(p => p.text && Date.parse(p.ts) > mark);
  for (const p of fresh) rows.push({ tool, session: id, project, ts: p.ts, prev: p.prev.slice(0, 400), text: p.text.slice(0, 1500) });
  if (fresh.length) next.sessions[id] = fresh[fresh.length - 1].ts;
}

rows.sort((a, b) => a.ts.localeCompare(b.ts));
// A forked or resumed session replays its parent's prompts. Keep the earliest copy and list the forks on it,
// so one conversation is not counted as several. Short openers with no prev ("continue") are too common to match on.
const seen = new Map();
let dropped = 0;
const kept = rows.filter(r => {
  if (!r.prev && r.text.length < 80) return true;
  const key = JSON.stringify([r.text, r.prev]), first = seen.get(key);
  if (!first) { seen.set(key, r); return true; }
  if (first.session === r.session) return true; // the same prompt again in one session is a re-ask, which is signal
  if (!(first.forks ??= []).includes(r.session)) first.forks.push(r.session);
  dropped++;
  return false;
});
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(args.out, args.out.endsWith('.tsv')
  ? kept.map(r => [r.tool, r.ts.slice(0, 10), r.project, r.text.slice(0, 600)].join('\t')).join('\n')
  : kept.map(r => JSON.stringify(r)).join('\n'));
if (args.state) fs.writeFileSync(args.out + '.next-state.json', JSON.stringify(next, null, 1));
const sessions = new Set(kept.map(r => r.session)).size;
console.log(`${kept.length} prompts from ${sessions} sessions; dropped ${dropped} replayed by forks; skipped ${skippedActive} active, ${skippedSelf} sweep/digest runs, ${skippedAgent} agent-started, ${skippedHarness} one-shot harness runs`);
