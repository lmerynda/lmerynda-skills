#!/usr/bin/env node
// Claude Code PreToolUse hook on Bash: deny a `git commit` whose staged files include images, video, audio,
// archives or anything over 5 MB. git-discipline says never commit generated images or large artifacts; prose alone kept failing.
// A repo can allow a path on purpose: list it in `.commit-allow` at the repo root (one path per line; a line ending in / allows a folder).
// usage (hook):  {"hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node <repo>/tools/commit-guard.js"}]}]}}
// usage (check): node tools/commit-guard.js --test   (exit 1 if a fixture is misjudged)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BINARY = /\.(png|jpe?g|gif|bmp|webp|tiff?|psd|heic|ico|mp4|mov|avi|mkv|webm|mp3|wav|flac|ogg|m4a|zip|7z|rar|tar|gz|tgz|xz|bz2)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

// Is this shell command a git commit? Returns { dir, all } or null.
function parseCommit(command) {
  for (const part of (command || '').split(/&&|\|\||;|\n/)) {
    const m = part.match(/\bgit\s+((?:-[Cc]\s+(?:"[^"]*"|'[^']*'|\S+)\s+|--?[\w-]+(?:=\S+)?\s+)*)commit\b(.*)/);
    if (!m) continue;
    const c = m[1].match(/-C\s+("([^"]*)"|'([^']*)'|(\S+))/);
    const dir = c ? (c[2] ?? c[3] ?? c[4]) : null;
    const all = /(^|\s)(--all|-[a-zA-Z]*a[a-zA-Z]*)(\s|$)/.test(m[2]);
    return { dir, all };
  }
  return null;
}

// files: [{ path, size }]. allow: lines from .commit-allow. Returns the offending files with a reason.
function judge(files, allow) {
  const allowed = p => allow.some(a => a && (a.endsWith('/') ? p.startsWith(a) : p === a));
  return files
    .filter(f => !allowed(f.path))
    .map(f => BINARY.test(f.path) ? `${f.path} (binary type)` : f.size > MAX_BYTES ? `${f.path} (${(f.size / 1048576).toFixed(1)} MB)` : '')
    .filter(Boolean);
}

function stagedFiles(cwd, all) {
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const root = git(['rev-parse', '--show-toplevel']).trim();
  const names = new Set(git(['diff', '--cached', '--name-only', '--diff-filter=AM']).split('\n').filter(Boolean));
  if (all) for (const n of git(['diff', '--name-only', '--diff-filter=M']).split('\n').filter(Boolean)) names.add(n);
  const files = [...names].map(p => {
    let size = 0;
    try { size = Number(git(['cat-file', '-s', `:${p}`]).trim()); } catch { try { size = fs.statSync(path.join(root, p)).size; } catch {} }
    return { path: p, size };
  });
  let allow = [];
  try { allow = fs.readFileSync(path.join(root, '.commit-allow'), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')); } catch {}
  return { files, allow };
}

const FIXTURES = [
  [() => !!parseCommit('git commit -m "x"'), true],
  [() => !!parseCommit('git -C /f/repo commit -q -F msg.txt'), true],
  [() => parseCommit('git -C "F:/my repo" commit -m x').dir === 'F:/my repo', true],
  [() => parseCommit('git add a.js && git commit -am "x"').all, true],
  [() => !!parseCommit('git log --format=%B -1 commit'), false],
  [() => !!parseCommit('git status && echo commit'), false],
  [() => judge([{ path: 'docs/shot.png', size: 10 }], []).length, 1],
  [() => judge([{ path: 'src/a.js', size: 10 }, { path: 'data/big.json', size: 6e6 }], []).length, 1],
  [() => judge([{ path: 'assets/icon.png', size: 10 }], ['assets/']).length, 0],
  [() => judge([{ path: 'fixtures/tiny.png', size: 10 }], ['fixtures/tiny.png']).length, 0],
  [() => judge([{ path: 'src/a.js', size: 10 }, { path: 'README.md', size: 2000 }], []).length, 0],
];

if (process.argv.includes('--test')) {
  let bad = 0;
  FIXTURES.forEach(([f, want], i) => { const got = f(); if (got !== want) { bad++; console.log(`fixture ${i} misjudged: got ${got}, want ${want}`); } });
  console.log(bad ? `${bad} fixture(s) misjudged` : `ok: ${FIXTURES.length} fixtures`);
  process.exit(bad ? 1 : 0);
}

let input = '';
process.stdin.on('data', d => (input += d)).on('end', () => {
  let hook = {}; try { hook = JSON.parse(input || '{}'); } catch {}
  if (hook.tool_name !== 'Bash' || !hook.tool_input) return;
  const commit = parseCommit(hook.tool_input.command);
  if (!commit) return;
  const cwd = commit.dir ? path.resolve(hook.cwd || process.cwd(), commit.dir) : (hook.cwd || process.cwd());
  let bad = [];
  try { const { files, allow } = stagedFiles(cwd, commit.all); bad = judge(files, allow); } catch { return; }
  if (!bad.length) return;
  const reason = `Commit blocked: staged binary or large files: ${bad.join(', ')}. git-discipline: never commit generated images, art iterations or large artifacts; commit the spec or a minimal fixture and keep images in the scratchpad or an ignored folder. Unstage them (git restore --staged <path>). If a file truly belongs in the repo, list its path in .commit-allow at the repo root and commit that too.`;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
});
