// node --test tools/test-usefulness.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

const tool = path.join(__dirname, 'test-usefulness.js');
const home = () => fs.mkdtempSync(path.join(os.tmpdir(), 'test-use-'));
const run = (h, args, cwd = h, env = {}) => spawnSync(process.execPath, [tool, ...args], {
  encoding: 'utf8', cwd, env: { ...process.env, HOME: h, USERPROFILE: h, CLAUDE_CODE_SESSION_ID: 's1', CODEX_THREAD_ID: '', ...env },
});
const BASE = { project: 'p', task: 't', difficulty: 'easy', runs: 1, caught: 0, 'false-alarms': 0, missed: 0, written: 0, verdict: 'neutral', why: 'w' };
const flags = (o = {}) => ['add', ...Object.entries({ ...BASE, ...o }).filter(([, v]) => v !== null).flatMap(([k, v]) => [`--${k}`, String(v)])];
const file = h => path.join(h, '.lmerynda-skills', 'test-usefulness.jsonl');
const rows = h => run(h, ['report']).stdout.trim().split('\n').slice(1).map(l => l.split('\t'));

test('an empty log reports that and exits 0', () => {
  const r = run(home(), ['report']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), 'no test usefulness logged yet');
});

test('report groups by project, then easy, medium, hard, and sums counts', () => {
  const h = home();
  for (const o of [
    { project: 'zażółć', difficulty: 'hard', task: 'a', runs: 10, caught: 2, verdict: 'useful' },
    { project: 'alpha', difficulty: 'hard', task: 'b' },
    { project: 'alpha', difficulty: 'medium', task: 'c', missed: 1, verdict: 'wasteful' },
    { project: 'alpha', difficulty: 'easy', task: 'd' },
    { project: 'zażółć', difficulty: 'hard', task: 'e', runs: 9, 'false-alarms': 3, written: 4 },
  ]) assert.equal(run(h, flags(o)).status, 0);
  assert.deepEqual(rows(h), [
    ['alpha', 'easy', '1', '1', '0', '0', '0', '0', '0', '1', '0'],
    ['alpha', 'medium', '1', '1', '0', '0', '1', '0', '0', '0', '1'],
    ['alpha', 'hard', '1', '1', '0', '0', '0', '0', '0', '1', '0'],
    ['zażółć', 'hard', '2', '19', '2', '3', '0', '4', '1', '1', '0'],
  ]);
});

test('recording a task again in the same session replaces it; another session adds to it', () => {
  const h = home();
  run(h, flags({ runs: 2 }));
  run(h, flags({ runs: 5, difficulty: 'hard' }));
  run(h, flags({ runs: 7, difficulty: 'hard', session: 's2' }));
  assert.deepEqual(rows(h).map(r => r.slice(0, 4)), [['p', 'hard', '2', '12']]);
});

test('bad input exits 2 and writes nothing', () => {
  const h = home();
  for (const o of [{ runs: 0 }, { caught: -1 }, { caught: 1.5 }, { missed: null }, { why: '' }, { difficulty: 'huge' }, { verdict: 'ok' }, { colour: 'red' }]) {
    const r = run(h, flags(o));
    assert.equal(r.status, 2, JSON.stringify(o));
    assert.notEqual(r.stderr, '');
  }
  assert.equal(run(h, []).status, 2);
  assert.equal(run(h, flags(), h, { CLAUDE_CODE_SESSION_ID: '' }).status, 2);
  assert.equal(fs.existsSync(file(h)), false);
});

test('a Codex thread id is used when there is no Claude session', () => {
  const h = home();
  assert.equal(run(h, flags(), h, { CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: 'c1' }).status, 0);
  assert.equal(JSON.parse(fs.readFileSync(file(h), 'utf8')).session, 'c1');
});

test('project defaults to the main repo name from a worktree, and is required outside git', () => {
  const h = home();
  assert.equal(run(h, flags({ project: null })).status, 2);
  const repo = path.join(h, 'main-repo'), tree = path.join(h, 'tree-x');
  const git = (...a) => assert.equal(spawnSync('git', a, { cwd: repo }).status, 0);
  fs.mkdirSync(repo);
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'x');
  git('worktree', 'add', '-q', tree);
  assert.equal(run(h, flags({ project: null }), tree).status, 0);
  assert.equal(rows(h)[0][0], 'main-repo');
});

test('a damaged log line is reported with its line number', () => {
  const h = home();
  run(h, flags());
  fs.appendFileSync(file(h), '{broken\n');
  const r = run(h, ['report']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /jsonl:2/);
});
