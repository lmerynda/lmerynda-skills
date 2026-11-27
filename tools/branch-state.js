#!/usr/bin/env node
// One line per branch: name, base, commits ahead/behind the base, merged or not, worktree path.
// Start every branch report with it, so the reader sees which branch is new, what it is cut from and whether it landed.
// usage: node tools/branch-state.js [--base <branch>] [--repo <path>] [branch...]   (default: current branch; --all for every local branch)
//   base: --base, else main, else master. Pass the project's declared integration branch as --base when it has one.
// usage (landing): node tools/branch-state.js --leftovers [--base <branch>] [--repo <path>]
//   lists every local branch already merged into the base that still exists, with its worktree if any.
//   exit 1 while any remain: a landed stream is not done until its branch and worktree are deleted. Run it before a done report or status answer.
// usage (check): node tools/branch-state.js --test   (exit 1 on failure)
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const exists = (repo, ref) => { try { git(repo, 'rev-parse', '--verify', '--quiet', ref + '^{commit}'); return true; } catch { return false; } };

function state(repo, branches, base) {
  base = base || ['main', 'master'].find(b => exists(repo, b));
  if (!base || !exists(repo, base)) throw new Error('no base branch; pass --base');
  const wts = {};
  let cur = null;
  for (const l of git(repo, 'worktree', 'list', '--porcelain').split('\n')) {
    if (l.startsWith('worktree ')) cur = l.slice(9);
    else if (l.startsWith('branch refs/heads/')) wts[l.slice(18)] = cur;
  }
  return branches.map(b => {
    const [behind, ahead] = git(repo, 'rev-list', '--left-right', '--count', `${base}...${b}`).split(/\s+/).map(Number);
    const merged = ahead === 0;
    return `${b}  base=${base}  ahead=${ahead} behind=${behind}  ${merged ? 'merged' : 'not-merged'}${wts[b] ? '  worktree=' + wts[b] : ''}`;
  });
}

// Merged branches that still exist (other than the base): landing work left undone.
function leftovers(repo, base) {
  base = base || ['main', 'master'].find(b => exists(repo, b));
  const branches = git(repo, 'branch', '--format=%(refname:short)').split('\n').filter(b => b && b !== base);
  return state(repo, branches, base).filter(l => /  merged/.test(l));
}

function selfTest() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-'));
  const run = (...a) => git(repo, ...a);
  run('init', '-q', '-b', 'main'); run('config', 'user.email', 't@t'); run('config', 'user.name', 't');
  const commit = m => { fs.writeFileSync(path.join(repo, m), m); run('add', m); run('commit', '-q', '-m', m); };
  commit('a'); run('switch', '-q', '-c', 'feature-pump'); commit('b');
  run('switch', '-q', '-c', 'fix', 'feature-pump'); commit('c'); commit('d');
  run('switch', '-q', 'main'); commit('e'); run('branch', 'landed');
  const fails = [];
  const [fix] = state(repo, ['fix'], 'feature-pump');
  if (!/^fix  base=feature-pump  ahead=2 behind=0  not-merged/.test(fix)) fails.push('declared base: ' + fix);
  const [fixMain] = state(repo, ['fix']);
  if (!/base=main  ahead=3 behind=1  not-merged/.test(fixMain)) fails.push('default base main: ' + fixMain);
  const [landed] = state(repo, ['landed']);
  if (!/ahead=0 behind=0  merged/.test(landed)) fails.push('merged: ' + landed);
  const left = leftovers(repo);
  if (left.length !== 1 || !/^landed /.test(left[0])) fails.push('leftovers lists only the merged branch: ' + JSON.stringify(left));
  const wt = path.join(repo + '-wt');
  run('worktree', 'add', '-q', wt, 'landed');
  const [withWt] = leftovers(repo);
  if (!withWt || !withWt.includes('worktree=')) fails.push('leftovers names the worktree: ' + withWt);
  run('worktree', 'remove', '--force', wt); run('branch', '-q', '-D', 'landed');
  if (leftovers(repo).length !== 0) fails.push('leftovers empty after cleanup: ' + JSON.stringify(leftovers(repo)));
  fs.rmSync(repo, { recursive: true, force: true });
  if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('ok: 6 checks');
}

const args = process.argv.slice(2);
if (args.includes('--test')) selfTest();
else {
  let repo = process.cwd(), base = null, all = false, left = false; const branches = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--base') base = args[++i];
    else if (args[i] === '--repo') repo = args[++i];
    else if (args[i] === '--all') all = true;
    else if (args[i] === '--leftovers') left = true;
    else branches.push(args[i]);
  }
  if (left) {
    try { const l = leftovers(repo, base); console.log(l.length ? l.join('\n') : 'none: every merged branch is deleted'); process.exit(l.length ? 1 : 0); }
    catch (e) { console.error(e.message); process.exit(2); }
  }
  if (all) branches.push(...git(repo, 'branch', '--format=%(refname:short)').split('\n').filter(Boolean));
  if (!branches.length) branches.push(git(repo, 'branch', '--show-current'));
  try { console.log(state(repo, branches, base).join('\n')); } catch (e) { console.error(e.message); process.exit(2); }
}
