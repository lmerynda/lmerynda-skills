// node --test tools/extract.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

// extract.js reads transcripts under the home folder, so each test gets its own fake home.
function home(sessions) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-'));
  const dir = path.join(h, '.claude', 'projects', 'demo');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, prompts] of Object.entries(sessions)) {
    const events = [];
    prompts.forEach((text, i) => {
      events.push({ type: 'user', entrypoint: 'cli', cwd: 'C:/work/demo', timestamp: `2026-01-01T00:0${i}:00Z`, message: { content: text } });
      events.push({ type: 'assistant', timestamp: `2026-01-01T00:0${i}:30Z`, message: { content: [{ type: 'text', text: `answer ${i}` }] } });
    });
    fs.writeFileSync(path.join(dir, `${id}.jsonl`), events.map(e => JSON.stringify(e)).join('\n'));
  }
  return h;
}

function run(h) {
  const out = path.join(h, 'batch.jsonl');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'extract.js'), '--out', out],
    { encoding: 'utf8', env: { ...process.env, HOME: h, USERPROFILE: h } });
  assert.equal(r.status, 0, r.stderr);
  const rows = fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  return { rows, log: r.stdout };
}

test('a session opened by a hand-over brief is skipped; a typed session is kept', () => {
  const h = home({
    handover: ['[lmerynda-handover] The bot stopped at step 3; resume from the saved plan.', 'carry on'],
    typed: ['zażółć: fix the dock routine', 'now mine water'],
  });
  const { rows, log } = run(h);
  assert.deepEqual([...new Set(rows.map(r => r.session))], ['typed']);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].prev, 'answer 0');
  assert.match(log, /1 sweep\/digest runs/);
});

test('sweep and digest markers are still skipped', () => {
  const h = home({ sweep: ['[lmerynda-sweep] run it', 'x'], digest: ['[lmerynda-digest] run it', 'y'] });
  const { rows, log } = run(h);
  assert.equal(rows.length, 0);
  assert.match(log, /2 sweep\/digest runs/);
});

test('the marker only counts on the opening prompt', () => {
  const h = home({ later: ['plain first prompt', 'quoting [lmerynda-handover] later'] });
  assert.equal(run(h).rows.length, 2);
});
