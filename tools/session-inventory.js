#!/usr/bin/env node
// One row per Claude Code or Codex session, for deciding what to archive: show it before any session cleanup.
// A row is archivable only when the user has been idle past the threshold and its checkout has no unmerged or uncommitted work.
// Pending decisions are not visible here: read the session's last report before archiving it.
// usage: node tools/session-inventory.js [--project <path> | --all] [--idle-hours N] [--days N]
//   default project: the git repo of the current directory, with its worktrees. --idle-hours default 24, --days default 14.
//   prints: verdict  idle-hours  last-typed  tool  session-id  cwd  work   (most idle first)
//   work: branch, commits ahead of main (or master), uncommitted files; "gone" when the cwd no longer exists.
//   exit: 0 rows printed, 1 no session matches, 2 usage error
// usage (check): node tools/session-inventory.js --test   (exit 1 on failure)
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Same filters as tools/extract.js: messages the harness injects, and Codex turns nobody typed.
const NOISE = /^(<|# AGENTS\.md|Caveat:|\[Request interrupted|This session is being continued|<command-|Base directory for this skill|<environment_context>|<user_instructions>|<turn_aborted>|Context handoff)/;
const TYPED_TRIGGER = /^(composer|user|remote)/;

function* walk(dir) {
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'subagents') yield* walk(p); }
    else if (e.name.endsWith('.jsonl')) yield p;
  }
}

// Decodes line by line: one string for a whole rollout can pass V8's string limit.
function* events(file) {
  const buf = fs.readFileSync(file);
  for (let start = 0; start < buf.length;) {
    let end = buf.indexOf(10, start);
    if (end < 0) end = buf.length;
    if (end > start) { try { yield JSON.parse(buf.toString('utf8', start, end)); } catch {} }
    start = end + 1;
  }
}

// { cwd, last } where last is the time of the user's last typed message, or null when nobody typed in it.
function readSession(tool, file) {
  let cwd = '', last = null, awaiting = false;
  for (const o of events(file)) {
    if (tool === 'claude') {
      if (o.cwd) cwd = o.cwd;
      if (o.type !== 'user' || o.isMeta || o.isSidechain || !o.message || (o.origin && o.origin.kind !== 'human')) continue;
      const c = o.message.content;
      const texts = typeof c === 'string' ? [c] : Array.isArray(c) ? c.filter(b => b.type === 'text').map(b => b.text) : [];
      if (texts.some(t => t.trim() && !NOISE.test(t.trim()))) last = o.timestamp;
    } else {
      const p = o.payload || {};
      if ((o.type === 'session_meta' || o.type === 'turn_context') && p.cwd) cwd = p.cwd;
      if (o.type === 'event_msg' && p.type === 'task_started') awaiting = TYPED_TRIGGER.test((p.turn_attribution && p.turn_attribution.turn_trigger) || 'user');
      if (awaiting && o.type === 'event_msg' && p.type === 'user_message' && !NOISE.test(String(p.message || '').trim())) { last = o.timestamp; awaiting = false; }
    }
  }
  return { cwd, last };
}

const norm = p => path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// The main repo a directory belongs to (shared by all its worktrees), or the directory itself outside git.
const repoCache = new Map();
function repoOf(dir) {
  if (!repoCache.has(dir)) {
    let root = norm(dir);
    try { root = norm(path.dirname(path.resolve(dir, git(dir, 'rev-parse', '--git-common-dir')))); } catch {}
    repoCache.set(dir, root);
  }
  return repoCache.get(dir);
}

function workOf(dir) {
  if (!fs.existsSync(dir)) return { text: 'gone', clean: true };
  try {
    const branch = git(dir, 'branch', '--show-current') || 'detached';
    const base = ['main', 'master'].find(b => { try { git(dir, 'rev-parse', '--verify', '--quiet', b); return true; } catch { return false; } });
    const ahead = base ? Number(git(dir, 'rev-list', '--count', `${base}..HEAD`)) : 0;
    const dirty = git(dir, 'status', '--porcelain').split('\n').filter(Boolean).length;
    return { text: `${branch} ahead=${ahead} dirty=${dirty}`, clean: ahead === 0 && dirty === 0 };
  } catch { return { text: 'no-git', clean: true }; }
}

function inventory({ claudeRoot, codexRoot, project, all, idleHours = 24, days = 14, now = Date.now() }) {
  const want = all ? null : repoOf(project);
  const rows = [];
  for (const [tool, root] of [['claude', claudeRoot], ['codex', codexRoot]]) {
    for (const file of walk(root)) {
      if (fs.statSync(file).mtimeMs <= now - days * 86400e3) continue;
      const { cwd, last } = readSession(tool, file);
      if (!last || !cwd) continue;
      if (want && repoOf(cwd) !== want) continue;
      const idle = (now - Date.parse(last)) / 3600e3;
      const work = workOf(cwd);
      rows.push({ verdict: idle >= idleHours && work.clean ? 'archivable' : 'keep', idle: Math.floor(idle), last: last.slice(0, 16), tool, id: path.basename(file, '.jsonl'), cwd, work: work.text });
    }
  }
  return rows.sort((a, b) => b.idle - a.idle);
}

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'si-'));
  const repo = path.join(tmp, 'repo'), wt = path.join(tmp, 'wt-ząb'), other = path.join(tmp, 'other');
  fs.mkdirSync(repo); fs.mkdirSync(other);
  git(repo, 'init', '-q', '-b', 'main'); git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't');
  fs.writeFileSync(path.join(repo, 'a'), 'a'); git(repo, 'add', 'a'); git(repo, 'commit', '-q', '-m', 'a');
  git(repo, 'worktree', 'add', '-q', '-b', 'feature', wt);
  fs.writeFileSync(path.join(wt, 'b'), 'b'); git(wt, 'add', 'b'); git(wt, 'commit', '-q', '-m', 'b');
  const now = Date.parse('2026-11-23T12:00:00Z'), ago = h => new Date(now - h * 3600e3).toISOString();
  const cl = path.join(tmp, 'claude'), cx = path.join(tmp, 'codex', '2026', '11', '22');
  fs.mkdirSync(path.join(cl, 'p', 'subagents'), { recursive: true }); fs.mkdirSync(cx, { recursive: true });
  // Each fixture's mtime is its last event, so the --days filter reads fixture time, not today's clock.
  const put = (f, evs) => {
    fs.writeFileSync(f, evs.map(e => JSON.stringify(e)).join('\n') + '\n');
    const last = new Date(Math.max(0, ...evs.map(e => Date.parse(e.timestamp) || 0)) || now);
    fs.utimesSync(f, last, last);
  };
  const typed = (cwd, h, content = 'go on') => ({ type: 'user', cwd, timestamp: ago(h), message: { content } });
  put(path.join(cl, 'p', 'idle-clean.jsonl'), [typed(repo, 48), { type: 'user', cwd: repo, isMeta: true, timestamp: ago(1), message: { content: 'meta' } }]);
  put(path.join(cl, 'p', 'idle-ahead.jsonl'), [typed(wt, 100, [{ type: 'text', text: 'build it' }])]);
  put(path.join(cl, 'p', 'recent.jsonl'), [typed(repo, 2), { type: 'user', cwd: repo, timestamp: ago(0), message: { content: '<command-name>/x</command-name>' } }]);
  put(path.join(cl, 'p', 'other.jsonl'), [typed(other, 300)]);
  put(path.join(cl, 'p', 'gone.jsonl'), [typed(path.join(tmp, 'deleted'), 50)]);
  put(path.join(cl, 'p', 'subagents', 'sub.jsonl'), [typed(repo, 60)]);
  const task = (h, trigger) => ({ type: 'event_msg', timestamp: ago(h), payload: { type: 'task_started', turn_attribution: { turn_trigger: trigger } } });
  const said = h => ({ type: 'event_msg', timestamp: ago(h), payload: { type: 'user_message', message: 'fix it' } });
  put(path.join(cx, 'rollout-typed.jsonl'), [{ type: 'session_meta', payload: { cwd: repo } }, task(30, 'composer'), said(30), task(5, 'guardian_review'), said(5)]);
  put(path.join(cx, 'rollout-exec.jsonl'), [{ type: 'session_meta', payload: { cwd: repo } }, task(40, 'exec'), said(40)]);
  const opt = { claudeRoot: cl, codexRoot: path.join(tmp, 'codex'), project: wt, now };
  const rows = inventory(opt), byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const fails = [];
  const expect = (cond, what) => { if (!cond) fails.push(what); };
  expect(String(Object.keys(byId).sort()) === 'idle-ahead,idle-clean,recent,rollout-typed', 'current project only, typed sessions only: ' + Object.keys(byId));
  expect(byId['idle-clean'] && byId['idle-clean'].verdict === 'archivable' && byId['idle-clean'].idle === 48, 'idle clean session archivable, meta line ignored');
  expect(byId['idle-ahead'] && byId['idle-ahead'].verdict === 'keep' && /feature ahead=1 dirty=0/.test(byId['idle-ahead'].work), 'unmerged worktree branch kept');
  expect(byId.recent && byId.recent.verdict === 'keep' && byId.recent.idle === 2, 'recent session kept, command noise ignored');
  expect(byId['rollout-typed'] && byId['rollout-typed'].idle === 30, 'codex: last typed turn, guardian turn ignored');
  expect(rows[0] && rows[0].id === 'idle-ahead', 'most idle first');
  const everyone = inventory({ ...opt, all: true }).map(r => r.id);
  expect(everyone.includes('other') && everyone.includes('gone'), '--all lists other projects and gone checkouts');
  expect(inventory({ ...opt, all: true }).find(r => r.id === 'gone').work === 'gone', 'gone checkout marked');
  expect(inventory({ ...opt, idleHours: 0 }).find(r => r.id === 'recent').verdict === 'archivable', 'threshold 0 archives clean recent');
  expect(inventory({ ...opt, days: 0 }).length === 0, 'days 0 lists nothing');
  expect(String(inventory({ ...opt, days: 1 }).map(r => r.id).sort()) === 'idle-clean,recent,rollout-typed', 'days 1 keeps only sessions touched in the last day');
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('ok: 11 checks');
}

const args = process.argv.slice(2);
if (args.includes('--test')) selfTest();
else {
  const opt = { claudeRoot: path.join(os.homedir(), '.claude', 'projects'), codexRoot: path.join(os.homedir(), '.codex', 'sessions'), project: process.cwd() };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--project') opt.project = args[++i];
    else if (args[i] === '--all') opt.all = true;
    else if (args[i] === '--idle-hours') opt.idleHours = Number(args[++i]);
    else if (args[i] === '--days') opt.days = Number(args[++i]);
    else { console.error('usage: node tools/session-inventory.js [--project <path> | --all] [--idle-hours N] [--days N]'); process.exit(2); }
  }
  if (!opt.project || [opt.idleHours, opt.days].some(n => n !== undefined && !(n >= 0))) { console.error('--project needs a path; --idle-hours and --days need a number >= 0'); process.exit(2); }
  const rows = inventory(opt);
  if (!rows.length) { console.log('no session matches'); process.exit(1); }
  for (const r of rows) console.log([r.verdict, r.idle + 'h', r.last, r.tool, r.id, r.cwd, r.work].join('\t'));
}
