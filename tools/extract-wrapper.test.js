// node --test tools/extract-wrapper.test.js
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
      { type: 'user', entrypoint: 'claude-desktop', cwd: path.join(home, 'work'), timestamp: `2026-12-01T10:0${i}:00Z`, message: { role: 'user', content: text } },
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

const MARK = '[CURRENT USER REQUEST -- respond to this]';
// Longer than the 1500-character cut, as the real wrapper is.
const wrap = (typed) => `[AGENT SYSTEM PROMPT]\n${'Rule. '.repeat(400)}\n[END AGENT SYSTEM PROMPT]\n[RUNTIME]\nx\n[REPLY FORMAT RULES]\ny\n${MARK}\n${typed}`;

test('a wrapped turn longer than the cut keeps only the typed request, non-ASCII intact', () => {
  const rows = extract({ s: [wrap('what is in this week? zażółć gęślą jaźń'), wrap('and the 10th, not the 9th')] });
  assert.deepEqual(rows.map(r => r.text), ['what is in this week? zażółć gęślą jaźń', 'and the 10th, not the 9th']);
});

test('an unwrapped prompt is unchanged, and a wrapper with nothing after the marker yields no row', () => {
  const rows = extract({ plain: ['fix the [RUNTIME] label'], empty: [wrap('   ')] });
  assert.deepEqual(rows.map(r => r.text), ['fix the [RUNTIME] label']);
});

test('empty home yields no rows', () => {
  assert.deepEqual(extract({}), []);
});
