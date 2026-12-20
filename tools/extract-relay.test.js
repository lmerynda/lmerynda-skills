// node --test tools/extract-relay.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

// Builds a fake home with one Claude transcript per session, runs extract.js against it and returns the rows.
function extract(sessions) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-'));
  const dir = path.join(home, '.claude', 'projects', 'proj');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, prompts] of Object.entries(sessions)) {
    const events = prompts.flatMap((text, i) => [
      { type: 'user', entrypoint: 't3-code', cwd: path.join(home, 'work'), timestamp: `2026-12-01T10:0${i}:00Z`, message: { role: 'user', content: text } },
      { type: 'assistant', timestamp: `2026-12-01T10:0${i}:30Z`, message: { role: 'assistant', content: [{ type: 'text', text: `reply ${i}` }] } },
    ]);
    fs.writeFileSync(path.join(dir, `${id}.jsonl`), events.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  const out = path.join(home, 'batch.jsonl');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'extract.js'), '--out', out],
    { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
  assert.equal(r.status, 0, r.stderr);
  const text = fs.readFileSync(out, 'utf8').trim();
  return text ? text.split('\n').map(JSON.parse) : [];
}

const RELAY = '[T3 Code: the agent in T3 thread "e7ea34e6" sent this message, not the user.] Repo: demo. Take over the merge.';

test('a relayed agent message is skipped and the typed prompts beside it are kept', () => {
  const rows = extract({ s: [RELAY, 'agree, go ahead — zażółć gęślą jaźń', 'now 10 items, not 9'] });
  assert.deepEqual(rows.map(r => r.text), ['agree, go ahead — zażółć gęślą jaźń', 'now 10 items, not 9']);
});

test('a session holding only a relay yields nothing; the header mid-prompt does not skip a typed prompt', () => {
  const rows = extract({ only: [RELAY], typed: ['why did it say [T3 Code: the agent ...] here?'] });
  assert.deepEqual(rows.map(r => r.text), ['why did it say [T3 Code: the agent ...] here?']);
});

test('empty home yields no rows', () => {
  assert.deepEqual(extract({}), []);
});

test('T3 Code notices about delegated tasks and launched threads are skipped; a typed prompt that mentions one is kept', () => {
  const rows = extract({ s: [
    'Delegated task node:delegated-task:command%3Amcp%3Af51e (Round 1) in child thread thread:delegated-task:f51e [completed]: Score 6.',
    'The thread you launched, [demo: Überprüfung [v2]](t3-thread://v2/d8e7/mcp:launch:62f9), ended: completed. Read it with t3_thread_read',
    'Delegated task 4 looks wrong, redo it',
    'The thread you launched, is it done?',
  ] });
  assert.deepEqual(rows.map(r => r.text), ['Delegated task 4 looks wrong, redo it', 'The thread you launched, is it done?']);
});
