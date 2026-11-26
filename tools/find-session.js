#!/usr/bin/env node
// Find the Claude Code or Codex session that did some work, by content: a commit SHA, branch, file or feature term.
// Use it before pinging, messaging or resuming another session, instead of guessing from titles.
// usage: node tools/find-session.js <term> [term...] [--days N] [--limit N]
//   prints: hits  last-modified  tool  session-id  cwd   (every term must appear; most hits first)
// usage (check): node tools/find-session.js --test   (exit 1 on failure)
const fs = require('fs');
const os = require('os');
const path = require('path');

function* walk(dir, depth) {
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0 && e.name !== 'subagents') yield* walk(p, depth - 1); }
    else if (e.name.endsWith('.jsonl')) yield p;
  }
}

function cwdOf(text) {
  const m = text.match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  return m ? JSON.parse('"' + m[1] + '"') : '?';
}

function search(terms, { claudeRoot, codexRoot, days = 30, limit = 10 }) {
  const since = Date.now() - days * 86400e3;
  const needles = terms.map(t => t.toLowerCase());
  const out = [];
  const sources = [['claude', claudeRoot, 1], ['codex', codexRoot, 4]];
  for (const [tool, root, depth] of sources) {
    for (const file of walk(root, depth)) {
      const st = fs.statSync(file);
      if (st.mtimeMs < since) continue;
      const text = fs.readFileSync(file, 'utf8');
      const lower = text.toLowerCase();
      let hits = 0, all = true;
      for (const n of needles) {
        let c = 0, i = lower.indexOf(n);
        while (i !== -1) { c++; i = lower.indexOf(n, i + n.length); }
        if (!c) { all = false; break; }
        hits += c;
      }
      if (!all) continue;
      out.push({ hits, mtime: new Date(st.mtimeMs).toISOString().slice(0, 16), tool, id: path.basename(file, '.jsonl'), cwd: cwdOf(text) });
    }
  }
  out.sort((a, b) => b.hits - a.hits || b.mtime.localeCompare(a.mtime));
  return out.slice(0, limit);
}

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-'));
  const cl = path.join(tmp, 'claude'), cx = path.join(tmp, 'codex');
  fs.mkdirSync(path.join(cl, 'C--p-a', 'subagents'), { recursive: true });
  fs.mkdirSync(path.join(cx, '2026', '11', '22'), { recursive: true });
  const line = (cwd, msg) => JSON.stringify({ cwd, message: msg }) + '\n';
  fs.writeFileSync(path.join(cl, 'C--p-a', 'right.jsonl'), line('C:\\p\\a', 'commit 603ef81 on feat/remote') + line('C:\\p\\a', '603ef81 again'));
  fs.writeFileSync(path.join(cl, 'C--p-a', 'title-match.jsonl'), line('C:\\p\\b', 'remote sessions talk only'));
  fs.writeFileSync(path.join(cl, 'C--p-a', 'subagents', 'sub.jsonl'), line('C:\\p\\a', '603ef81 feat/remote'));
  fs.writeFileSync(path.join(cx, '2026', '11', '22', 'rollout-x.jsonl'), line('/home/u/a', 'feat/remote then 603EF81'));
  const r = search(['603ef81', 'feat/remote'], { claudeRoot: cl, codexRoot: cx });
  const ids = r.map(x => x.id);
  const fails = [];
  if (ids[0] !== 'right') fails.push('best match first: ' + ids.join(','));
  if (!ids.includes('rollout-x')) fails.push('codex sessions searched, case-insensitive');
  if (ids.includes('title-match')) fails.push('all terms required');
  if (ids.includes('sub')) fails.push('subagents skipped');
  if (r[0] && r[0].cwd !== 'C:\\p\\a') fails.push('cwd read: ' + r[0].cwd);
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('ok: 5 checks');
}

const args = process.argv.slice(2);
if (args.includes('--test')) selfTest();
else {
  const opt = { claudeRoot: path.join(os.homedir(), '.claude', 'projects'), codexRoot: path.join(os.homedir(), '.codex', 'sessions') };
  const terms = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--days') opt.days = Number(args[++i]);
    else if (args[i] === '--limit') opt.limit = Number(args[++i]);
    else terms.push(args[i]);
  }
  if (!terms.length) { console.error('usage: node tools/find-session.js <term> [term...] [--days N] [--limit N]'); process.exit(2); }
  const rows = search(terms, opt);
  if (!rows.length) { console.log('no session matches all terms'); process.exit(1); }
  for (const r of rows) console.log([r.hits, r.mtime, r.tool, r.id, r.cwd].join('\t'));
}
