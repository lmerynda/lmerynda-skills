// node --test tools/extract-started-by-session.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

// extract.js reads transcripts under the home folder, so each test gets its own fake home.
// sessions: { id: { prompts: [...], via?: 'subprocess' | 'launch' | 'compact' } }
function home(sessions) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-sub-'));
  const dir = path.join(h, '.claude', 'projects', 'demo');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, { prompts, via }] of Object.entries(sessions)) {
    const events = [];
    if (via) events.push({ type: 'derived-from', v: 1, sessionId: id, sessions: [{ type: 'claude_code_session', id: 'parent', via, started: id }] });
    prompts.forEach((text, i) => {
      events.push({ type: 'user', entrypoint: 'claude-desktop', cwd: 'C:/work/demo', timestamp: `2026-01-01T00:0${i}:00Z`, message: { content: text } });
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

test('a session another session spawned is skipped, even with several prompts and no role brief', () => {
  const h = home({
    seat: { via: 'subprocess', prompts: ['Open the image sheet.jpg and score it out of 10.', 'zażółć: and the second sheet'] },
    typed: { prompts: ['fix the dock routine', 'now mine water'] },
  });
  const { rows, log } = run(h);
  assert.deepEqual([...new Set(rows.map(r => r.session))], ['typed']);
  assert.equal(rows.length, 2);
  assert.match(log, /1 agent-started/);
});

test('sessions launched or compacted by the person are kept', () => {
  const h = home({
    launched: { via: 'launch', prompts: ['run the nightly check'] },
    compacted: { via: 'compact', prompts: ['carry on with step 2', 'and step 3'] },
  });
  const { rows, log } = run(h);
  assert.equal(rows.length, 3);
  assert.match(log, /0 agent-started/);
});

test('no sessions at all writes an empty batch', () => {
  const { rows, log } = run(home({}));
  assert.equal(rows.length, 0);
  assert.match(log, /^0 prompts from 0 sessions/);
});
