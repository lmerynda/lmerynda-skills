// node --test tools/find-old-root.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, 'find-old-root.js'), ...args], { encoding: 'utf8' });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'old-root-'));

test('a file given on the command line is scanned, not walked as a folder', () => {
  const d = tmp();
  const f = path.join(d, 'CLAUDE.md');
  fs.writeFileSync(f, String.raw`see C:\Projects\Old-Name\docs — zażółć` + '\n');
  const r = run('C:/projects/old-name', f);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /CLAUDE\.md:1/);
  assert.match(r.stdout, /1 reference\(s\)/);
});

test('folders and files mixed; a clean file exits 0', () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, 'sub'));
  fs.writeFileSync(path.join(d, 'sub', 'a.txt'), 'x\n/c/Projects/old-name/y\n');
  const clean = path.join(d, 'clean.md');
  fs.writeFileSync(clean, 'nothing here\n');
  const r = run(String.raw`C:\Projects\old-name`, path.join(d, 'sub'), clean);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /a\.txt:2/);
  assert.equal(run(String.raw`C:\Projects\old-name`, clean).status, 0);
});

test('no old root is a usage error (exit 2)', () => {
  assert.equal(run().status, 2);
});

test('a path that does not exist is a usage error (exit 2), not a crash', () => {
  const r = run('C:/projects/old-name', path.join(tmp(), 'missing.md'));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no such file or folder/);
  assert.doesNotMatch(r.stderr, /node:fs/);
});
