// After moving a project, list what still points at its old location: text files and worktree links.
//
// usage: node tools/find-old-root.js <old-root> [dir-or-file ...]   (default: the current folder; exit 1 if any reference remains)
//
// Matching ignores case and slash direction, so C:\Projects\foo, c:/projects/foo and /c/Projects/foo all match.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const [oldRoot, ...dirs] = process.argv.slice(2);
if (!oldRoot) { console.error('usage: node tools/find-old-root.js <old-root> [dir-or-file ...]'); process.exit(2); }
const norm = s => s.replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/').toLowerCase().replace(/\/+$/, '');
const needle = norm(oldRoot);
const hits = (s) => norm(s).includes(needle);
const SKIP = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', 'build', 'target', '.venv']);
const found = [];

function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    // Only a .git folder is skipped; a worktree's .git file is its link back to the main repo, so it is read.
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); continue; }
    if (e.isFile()) scan(p);
  }
}

function scan(p) {
  if (fs.statSync(p).size > 2e6) return;
  const t = fs.readFileSync(p);
  if (t.includes(0)) return;
  t.toString('utf8').split('\n').forEach((line, i) => { if (hits(line)) found.push(`${p}:${i + 1}`); });
}

for (const d of dirs.length ? dirs : ['.']) {
  if (!fs.existsSync(d)) { console.error(`no such file or folder: ${d}`); process.exit(2); }
  // A file named on the command line (e.g. ~/.claude/CLAUDE.md) is scanned on its own.
  if (fs.statSync(d).isFile()) { scan(d); continue; }
  walk(d);
  try {
    const list = execFileSync('git', ['-C', d, 'worktree', 'list', '--porcelain'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    for (const [, wt] of list.matchAll(/^worktree (.+)$/gm)) {
      if (hits(wt)) found.push(`${d}: worktree registered at ${wt}`);
      const link = path.join(wt, '.git');
      if (fs.existsSync(link) && fs.statSync(link).isFile() && hits(fs.readFileSync(link, 'utf8'))) found.push(`${link}: gitdir points at the old root`);
    }
  } catch { /* not a git repo */ }
}

for (const f of found) console.log(f);
console.log(found.length ? `${found.length} reference(s) to ${oldRoot} remain` : `no references to ${oldRoot}`);
process.exit(found.length ? 1 : 0);
