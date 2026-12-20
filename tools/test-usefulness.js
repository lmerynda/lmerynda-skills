#!/usr/bin/env node
// Log what unit tests were worth in a conversation, and report it by project and task difficulty.
// Data: ~/.lmerynda-skills/test-usefulness.jsonl, append-only and local. The last row for a session and task wins,
// so recording again with updated totals corrects the earlier row.
// usage: node tools/test-usefulness.js add --task "<what was built or fixed>" --difficulty easy|medium|hard
//          --runs N --caught N --false-alarms N --missed N --written N --verdict useful|neutral|wasteful --why "<one line>"
//          [--project <name>] [--session <id>]
//        node tools/test-usefulness.js report
// --runs: unit test commands run. --caught: real bugs in the code a unit test exposed.
// --false-alarms: failures where the test was wrong or stale, not the code.
// --missed: bugs found some other way (live check, user) while the unit tests passed. --written: tests added or changed.
// project defaults to the current git repo's name (a worktree counts as its main repo); session to the running agent's id.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

const FILE = path.join(os.homedir(), '.lmerynda-skills', 'test-usefulness.jsonl');
const COUNTS = ['runs', 'caught', 'false-alarms', 'missed', 'written'];
const LEVELS = ['easy', 'medium', 'hard'];
const VERDICTS = ['useful', 'neutral', 'wasteful'];
const TEXTS = ['task', 'difficulty', 'verdict', 'why', 'project', 'session'];
const die = msg => { console.error(msg); process.exit(2); };

function repoName() {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  if (r.status !== 0) return '';
  const dir = r.stdout.trim();
  return path.basename(path.basename(dir) === '.git' ? path.dirname(dir) : dir).replace(/\.git$/, '');
}

function add(args) {
  const o = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, '');
    if (!args[i].startsWith('--') || ![...COUNTS, ...TEXTS].includes(key)) die(`unknown argument: ${args[i]}`);
    if (args[i + 1] === undefined) die(`${args[i]} needs a value`);
    o[key] = args[i + 1].trim();
  }
  o.project = o.project || repoName();
  o.session = o.session || process.env.CLAUDE_CODE_SESSION_ID || process.env.CODEX_THREAD_ID;
  for (const key of [...TEXTS, ...COUNTS]) if (!o[key]) die(`missing --${key}`);
  if (!LEVELS.includes(o.difficulty)) die(`--difficulty must be ${LEVELS.join(', ')}`);
  if (!VERDICTS.includes(o.verdict)) die(`--verdict must be ${VERDICTS.join(', ')}`);
  for (const key of COUNTS) {
    if (!/^\d+$/.test(o[key])) die(`--${key} must be a whole number, 0 or more`);
    o[key] = Number(o[key]);
  }
  if (o.runs === 0) die('--runs is 0: log only conversations that ran unit tests');
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.appendFileSync(FILE, JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n');
  console.log(`Unit tests: ${o.verdict}. ${o.runs} runs, ${o.caught} real bugs caught, ${o['false-alarms']} false alarms, ${o.missed} bugs missed, ${o.written} tests written (${o.project}, ${o.difficulty}). ${o.why}`);
}

function report() {
  const latest = new Map();
  if (fs.existsSync(FILE)) {
    fs.readFileSync(FILE, 'utf8').split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      let row;
      try { row = JSON.parse(line); } catch { die(`${FILE}:${i + 1}: not valid JSON`); }
      latest.set(JSON.stringify([row.session, row.task]), row);
    });
  }
  if (!latest.size) return console.log('no test usefulness logged yet');
  const groups = new Map();
  for (const row of latest.values()) {
    const key = JSON.stringify([row.project, row.difficulty]);
    const g = groups.get(key) || { project: row.project, difficulty: row.difficulty, tasks: 0 };
    g.tasks++;
    for (const f of COUNTS) g[f] = (g[f] || 0) + row[f];
    g[row.verdict] = (g[row.verdict] || 0) + 1;
    groups.set(key, g);
  }
  const cols = ['project', 'difficulty', 'tasks', ...COUNTS, ...VERDICTS];
  console.log(cols.join('\t'));
  [...groups.values()]
    .sort((a, b) => a.project.localeCompare(b.project) || LEVELS.indexOf(a.difficulty) - LEVELS.indexOf(b.difficulty))
    .forEach(g => console.log(cols.map(c => g[c] ?? 0).join('\t')));
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'add') add(rest);
else if (cmd === 'report' && !rest.length) report();
else die('usage: node tools/test-usefulness.js add --task ... | report   (fields in the file header)');
