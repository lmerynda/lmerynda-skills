// usage: node --test tools/look.test.js   (needs Chrome or Edge, like the script it tests)
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const script = path.join(__dirname, '..', 'skills', 'visual-spec', 'scripts', 'look.mjs');
const page = (body, css = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Łódź</title>
<style>:root{color-scheme:light dark}body{margin:0;font:18px sans-serif;background:light-dark(#fff,#111);color:light-dark(#111,#eee)}${css}</style><body>${body}`;

/** Runs the script; [status, output]. */
const start = (...args) => new Promise((done) => {
  const child = spawn(process.execPath, [script, ...args]);
  let text = '';
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part) => { text += part; });
  child.on('close', (status) => done({ status, text }));
});

async function look(html, ...args) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-'));
  if (html !== null) fs.writeFileSync(path.join(dir, 'strona ż.html'), html);
  const out = path.join(dir, 'out');
  const run = await start(path.join(dir, 'strona ż.html'), '--out', out, ...args);
  return { ...run, shots: fs.existsSync(out) ? fs.readdirSync(out) : [] };
}

// Each run is its own browser, so they go side by side.
describe('look', { concurrency: 4 }, () => {

test('a sound page: exit 0, every 2K screen shot in both themes, phone sheets, a shot per state', async () => {
  const run = await look(page('<p id="p">Zażółć gęślą jaźń</p><div style="height:1500px"></div><p>The end</p>'), '--state', 'two=document.querySelector("#p").textContent = "Step = 2"');
  assert.equal(run.status, 0, run.text);
  assert.match(run.text, /"Łódź": 5 words, 2 screens at 2K, 2 on the phone/);
  for (const shot of ['2k-light-01.png', '2k-light-02.png', '2k-dark-02.png', 'phone-light-01.png', 'phone-dark-01.png', 'state-two-2k-light.png', 'state-two-phone-dark.png'])
    assert.ok(run.shots.includes(shot), `${shot} missing from ${run.shots}`);
});

test('each fault is named: cut, covered, small, faint and colliding text, sideways scroll, small buttons', async () => {
  const run = await look(page(`
    <div style="width:80px;overflow:hidden;white-space:nowrap" id="cut">Longer than its box allows</div>
    <div style="position:relative"><p id="under">Covered words here</p><div style="position:absolute;inset:0;background:#0a0">x</div></div>
    <p id="tiny" style="font-size:9px">Tiny words</p>
    <p id="faint" style="color:#777;background:#888">Faint words</p>
    <div id="wide" style="width:3000px">Wide</div>
    <h2 id="head" style="width:200px;height:24px;margin:0">A heading that wraps</h2><p id="runs" style="margin:0">Runs into its second line</p>
    <button id="thin" style="height:16px;padding:0">Go</button>
    <svg viewBox="0 0 1200 100" width="100%"><text id="one" x="10" y="50" font-size="30" fill="currentColor">First label</text><text x="60" y="55" font-size="30" fill="currentColor">Second label</text>
    <text id="off" x="1150" y="90" font-size="30" fill="currentColor">Leaves the drawing</text></svg>`));
  assert.equal(run.status, 1, run.text);
  for (const fault of [/cut off: #cut/, /covered: #under/, /small text: #tiny/, /faint text: #faint/, /page scrolls sideways/, /sticks out: #wide/, /hard to tap: #thin/, /labels collide: #one/, /texts collide: #head .*with "Runs into/, /cut by its drawing: #off/, /small text: #one .*phone/])
    assert.match(run.text, fault);
});

test('what is fine is left alone: a radio button laid over its label, outlined and hidden text, a tight headline, a list scrolled in its own box, text passing under a bar that stays', async () => {
  const run = await look(page(`
    <label style="position:relative;display:inline-block;height:40px">Pick me<input type="radio" style="position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0"></label>
    <p style="font-size:60px;margin:0;color:transparent;-webkit-text-stroke:2px light-dark(#036,#9cf)">9 of 9</p>
    <p style="font-size:60px;margin:0;color:light-dark(#fff,#111);-webkit-text-stroke:2px light-dark(#036,#9cf)">Hollow</p>
    <p style="font-size:90px;line-height:1;margin:0">Big <b>and</b> tight</p><p style="margin:0">Small below it</p>
    <script>onresize = () => { document.querySelector('label').title = 'x' }</script>
    <div style="width:9px;overflow:hidden;color:transparent">Collapsed</div>
    <div style="height:60px;overflow:auto"><p>One</p><p>Two</p><p>Three</p><p>Four</p></div><div style="height:80px;background:#0a0"></div>
    <div style="position:sticky;top:0;height:90px;background:light-dark(#111,#eee);color:light-dark(#fff,#111)">Bar</div>${'<p style="margin:0">Row</p>'.repeat(150)}`));
  assert.equal(run.status, 0, run.text);
});

test('a drawing that is readable at 2K but shrinks on the phone is reported for the phone only', async () => {
  const run = await look(page('<svg viewBox="0 0 1200 100" width="100%"><text id="label" x="10" y="50" font-size="16" fill="currentColor">Label</text></svg>'));
  assert.match(run.text, /small text: #label .*\[phone dark screen 1, phone light screen 1\]/);
});

test('script errors, missing files and requests to another address are reported', async () => {
  const run = await look(page('<p>Hi</p><img src="gone.png" alt=""><img src="http://localhost:9/x.png" alt=""><script>console.error("said so"); missing()</script>'));
  assert.equal(run.status, 1);
  for (const fault of [/did not load: .*gone\.png \(404\)/, /leaves the page's own address: http:\/\/localhost:9/, /console error: said so/, /script error: ReferenceError/]) assert.match(run.text, fault);
});

test('a state that fails, and a fault only a state reveals', async () => {
  const run = await look(page('<p id="p" hidden style="font-size:8px">Hidden until opened</p>'), '--state', 'bad=document.querySelector("#nope").click()', '--state', 'open=document.querySelector("#p").hidden = false');
  assert.equal(run.status, 1);
  assert.match(run.text, /--state bad failed: TypeError/);
  assert.match(run.text, /small text: #p .*state open/);
});

test('a part is opened by its address and seen to its end: its words, its screens, a fault below its first screen, one that opens nothing', async () => {
  const run = await look(page(`<p>Picture</p><div style="height:900px"></div><a href="#trial">Trial</a><section id="details" hidden><h2>The trial</h2><div style="height:2000px"></div><p id="deep" style="font-size:8px">Deep down</p></section><p>End</p>
    <script>const show = () => { details.hidden = location.hash !== '#trial'; if (!details.hidden) requestAnimationFrame(() => details.scrollIntoView()) }; onhashchange = show; show()</script>`), '--part', 'trial', '--part', 'gone');
  assert.equal(run.status, 1);
  assert.match(run.text, /"Łódź": 3 words, 1 screens at 2K, 2 on the phone/);
  assert.match(run.text, /#trial: 4 words, 2 screens at 2K, 3 on the phone/);
  assert.match(run.text, /small text: #deep .*#trial screen/);
  assert.match(run.text, /#gone opens nothing/);
  assert.doesNotMatch(run.text, /#deep .*#trial screen 1/, 'the first screen starts at the part');
  for (const shot of ['part-trial-2k-light-01.png', 'part-trial-2k-dark-02.png', 'part-trial-phone-light-01.png']) assert.ok(run.shots.includes(shot), `${shot} missing from ${run.shots}`);
});

test('one theme only is a note, not a problem', async () => {
  const run = await look(page('<p style="color:#eee">Night</p>', 'body{background:#111;color:#eee}'));
  assert.equal(run.status, 0, run.text);
  assert.match(run.text, /note: light and dark have the same background/);
});

test('usage errors exit 2: missing page, no --out, a state without a name, a part that is no id', async () => {
  assert.equal((await look(null)).status, 2);
  assert.equal((await start('x.html')).status, 2);
  assert.equal((await look(page('x'), '--state', 'document.title')).status, 2);
  assert.equal((await look(page('x'), '--part', 'a b')).status, 2);
});

});
