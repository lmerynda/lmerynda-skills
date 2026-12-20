// node --test tools/extract-program-brief.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

// Builds a fake home with one Claude transcript per session, runs extract.js against it and returns the rows.
function extract(sessions) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-'));
  const dir = path.join(home, '.claude', 'projects', 'proj');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, { prompts, entrypoint = 'claude-desktop' }] of Object.entries(sessions)) {
    const events = prompts.flatMap((text, i) => [
      { type: 'user', entrypoint, cwd: path.join(home, 'work'), timestamp: `2026-12-01T10:0${i}:00Z`, message: { role: 'user', content: text } },
      { type: 'assistant', timestamp: `2026-12-01T10:0${i}:30Z`, message: { role: 'assistant', content: [{ type: 'text', text: `reply ${i}` }] } },
    ]);
    fs.writeFileSync(path.join(dir, `${id}.jsonl`), events.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  const out = path.join(home, 'batch.jsonl');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'extract.js'), '--out', out],
    { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
  assert.equal(r.status, 0, r.stderr);
  const text = fs.readFileSync(out, 'utf8').trim();
  return { rows: text ? text.split('\n').map(JSON.parse) : [], log: r.stdout };
}

const BRIEF = 'You are generating contextual prompt suggestions for a dashboard. Context below.';

test('a multi-prompt session whose every prompt is a program brief is skipped as agent-started', () => {
  const { rows, log } = extract({
    sdk: { entrypoint: 'sdk-ts', prompts: [BRIEF, BRIEF, BRIEF] },
    desk: { entrypoint: 'claude-desktop', prompts: ['You are naming this session. Reply with a title.', BRIEF] },
  });
  assert.deepEqual(rows, []);
  assert.match(log, /2 agent-started/);
});

test('one typed follow-up keeps the whole session', () => {
  const { rows } = extract({ mixed: { prompts: [BRIEF, 'ok, now make it zażółć gęślą jaźń'] } });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].text, 'ok, now make it zażółć gęślą jaźń');
});

test('ordinary typed sessions and empty sessions are untouched', () => {
  const { rows, log } = extract({
    typed: { prompts: ['fix the build', 'You are right, go on'] },
    empty: { prompts: [] },
  });
  assert.deepEqual(rows.map(r => r.text), ['fix the build', 'You are right, go on']);
  assert.match(log, /0 agent-started/);
});

test('a role brief on the first prompt still skips the session', () => {
  const { rows } = extract({ council: { prompts: ['You are a reviewer. Read the diff.', 'Also check tests.'] } });
  assert.deepEqual(rows, []);
});
