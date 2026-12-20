// Port selected pstack skills and playbooks into lmerynda-skills, swapping Cursor specifics for Claude Code and Codex.
// usage: node tools/port-pstack.js <pstack/skills dir> <lmerynda-skills repo>
const fs = require('fs'), path = require('path');
const [src, repo] = process.argv.slice(2);

// Principle skills that core/steering.md already states as rules. Not ported; FIXES below rewrite references to them.
const DROPPED = new Set(['principle-encode-lessons-in-structure', 'principle-laziness-protocol', 'principle-migrate-callers-then-delete-legacy-apis',
  'principle-never-block-on-the-human', 'principle-outcome-oriented-execution', 'principle-prove-it-works', 'principle-subtract-before-you-add']);
const SKILLS = ['architect', 'arena', 'automate-me', 'benchmark-checklist', 'blast-radius', 'bro', 'correct', 'create-verification-skill',
  'figure-it-out', 'how', 'in-your-own-words', 'interrogate', 'ketchup', 'maintain-verification-skill', 'recall', 'reflect',
  'sharpen', 'show-me-your-work', 'statechart', 'swarm', 'tdd', 'reframe', 'no-prose',
  ...fs.readdirSync(src).filter(d => d.startsWith('principle-') && !DROPPED.has(d))];
// statechart's test corpus is 376 files that every install would copy twice. Run it from a pstack clone.
const SKIP = /[\\/]statechart[\\/]scripts[\\/]test[\\/]/;
const PLAYBOOKS = ['authoring-a-skill', 'autonomous-run', 'bug-fix', 'eval', 'feature', 'hillclimb', 'investigation', 'pause-safely',
  'perf-issue', 'prototype', 'refactoring', 'runtime-forensics', 'session-pickup', 'trace-forensics'];

function rules(skill, inPlaybook) {
  const ref = inPlaybook ? 'references' : '../lmerynda-mode/references';
  const roles = `\`${ref}/model-roles.md\``, harness = `\`${ref}/harness.md\``;
  return [
    [/the `([^`]+)` line in (?:the )?`?(?:~\/\.cursor\/rules\/)?pstack-models\.mdc`?(?: rule)?/g, `the \`$1\` line in ${roles}`],
    [/If the rule or (?:that|the) line is missing/g, 'If that line is missing'],
    [/,? or to the default if the rule or the line is missing/g, ', or to the default if the line is missing'],
    [/ Families go by prefix.*?before the first hyphen\./g, ` Families are Claude (\`opus\`, \`sonnet\`, \`haiku\`) and Codex (\`codex\`), per ${roles}.`],
    [/If that line is missing, use `claude-opus-5-5-[a-z]+-fast`/g, 'If that line is missing, use `sonnet`'],
    [/your configured ([a-z-]+(?:, [a-z-]+)?) model \(default `[^`]+`\)/g, `the \`$1\` model in ${roles}`],
    [/(Every spawn is a|one) Task subagent/g, '$1 subagent'],
    [/`subagent_type: generalPurpose`/g, '`subagent_type: general-purpose`'],
    [/`subagent_type`: `generalPurpose`/g, '`subagent_type`: `general-purpose`'],
    [/`generalPurpose`/g, '`general-purpose`'],
    [/ and `readonly: true`/g, ''],
    [/, agent mode \(`readonly: false`\)/g, ''],
    [/,? and readonly strips MCPs/g, ''],
    [/(One message, three|One) `Task` calls?/g, (m, a) => a === 'One' ? 'One subagent call' : 'One message, three subagent calls'],
    [/the `Task` response body/g, 'the subagent result'],
    [/a `Task` prompt naming its path/g, 'a subagent prompt naming its path'],
    [/the Task tool/g, 'the subagent tool'],
    [/Cursor's built-in `create-skill` skill/g, 'the **skill-creator** skill'],
    [/ \(Cursor's built-in for authoring SKILL\.md files\)/g, ''],
    [/Cursor's built-in `create-skill`/g, '**skill-creator**'],
    [/create-skill/g, 'skill-creator'],
    [/Cursor's `\/loop` command(?: \(a built-in, not a pstack skill\))?/g, `the harness's loop or wakeup (${harness})`],
    [/the active workspace's `agent-transcripts\/` directory \(the system prompt names (?:this|the) path\)/g, `this project's transcripts (${harness})`],
    [/the active workspace's `agent-transcripts\/` directory \(the system prompt names the path\. Do not glob across `~\/\.cursor\/projects\/\*\/`, that crosses workspace boundaries and reads private chats from unrelated projects\)/g,
      `this project's transcripts (${harness}). Never read another project's transcripts, that reads private chats from unrelated work`],
    [/the `agent-transcripts\/` directory the system prompt names/g, `this project's transcripts (${harness})`],
    [/(Do not|Don't) glob across `~\/\.cursor\/projects\/\*\/`/g, '$1 read other projects\' transcripts'],
    [/`~\/\.cursor\/plugins\/`/g, '`~/.codex/skills/`'],
    [/`?~\/\.cursor\/skills\//g, m => m.startsWith('`') ? '`~/.claude/skills/' : '~/.claude/skills/'],
    [/`?\.cursor\/skills\//g, m => m.startsWith('`') ? '`.claude/skills/' : '.claude/skills/'],
    [/the (?:matching |relevant )?control skill(?: \(Non-negotiables\))?/g, 'the **live-verification** skill'],
    [/\*\*poteto-mode\*\*/g, '**lmerynda-mode**'],
    [/via poteto-mode/g, 'via lmerynda-mode'],
    [/AskQuestion/g, 'AskUserQuestion'],
    [/Run \*\*Opening a PR\*\*/g, 'Run **Landing**'],
    [/in their own PR\./g, 'in their own commit.'],
    [/in its own PR\./g, 'in its own commit.'],
  ];
}

// Exact edits for lines the generic rules can't express: dropped skills (why, unslop), the PR flow, cloud agents.
const GIT_HISTORY = 'the history (`git log -S`, `git blame`, linked issues and plan docs)';
const FIXES = {
  'arena/SKILL.md': [
    [', by default `claude-fable-5-2-high`, `claude-opus-5-5-high-fast`, and `gemini-4-neon-xhigh`.', ', by default `opus` and `codex`.'],
    [', by default `claude-opus-5-5-high-fast`, `gemini-4-neon-xhigh`.', ', by default `codex` and `opus`.'],
    ["The judge is never from the parent's vendor, and Fable counts as Claude for that check, so use the first entry from another vendor.",
      "The judge is never from the parent's family, so use the first entry from another family."],
  ],
  'automate-me/SKILL.md': [
    ['via skill-creator + unslop,', 'via skill-creator,'],
    ['This skill orchestrates three others: an inline mining pass (see step 1), **skill-creator** (authoring), and the **unslop** skill (prose discipline).',
      'This skill orchestrates two others: an inline mining pass (see step 1) and **skill-creator** (authoring).'],
    ["Locate the active workspace's transcripts before fanning out. The system prompt names the workspace's `agent-transcripts/` directory. Use only that path. Don't read other projects' transcripts. That crosses workspace boundaries and reads private chats from unrelated projects.",
      "Locate the transcripts before fanning out, per `../lmerynda-mode/references/harness.md`. A personal mode skill covers every project, so mine Claude Code and Codex history across projects, but keep private content out of the skill text. `node tools/extract.js` in the lmerynda-skills repo pulls the human prompts from both into one TSV."],
    ["The user's rules are not the same as poteto-mode's.", "The user's rules are not the same as poteto's."],
    ['Apply the **unslop** skill and `skill-creator`\'s writing guidelines to every line.', "Apply `skill-creator`'s writing guidelines to every line."],
    ['Work in a worktree off main. Commit and open a PR. Don\'t push to main directly.', 'Work in the lmerynda-skills repo. Commit locally and push only when the user says push.'],
  ],
  'benchmark-checklist/SKILL.md': [
    ["a PR's before and after", "a change's before and after"],
    ['Keep a PR body to one primary number. Put the runs, range, and limiter evidence in a linked artifact or notes file.',
      'Keep a commit message or report to one primary number. Put the runs, range, and limiter evidence in a notes file.'],
  ],
  'blast-radius/SKILL.md': [
    ["Companion to `how` and `why`. `how` tells you what the code does. `why` tells you why it's shaped that way.", "Companion to `how`, which tells you what the code does."],
    ['Pull the PR and its commits.', 'Pull its commits and any linked issue with `git log` and `gh`.'],
    ['Write it through `unslop`, cite real code,', 'Write it plainly, cite real code,'],
  ],
  'figure-it-out/SKILL.md': [['so the reviewer can read it in the PR.', 'so the reviewer can read it next to the commits.']],
  'how/SKILL.md': [[' Use why for motivation."', ' For motivation, read the git history."']],
  'recall/SKILL.md': [
    ['That second record lives in source control, the issue tracker, chat and issue channels, long-form docs, and error tracking.',
      'That second record lives in source control, the issue tracker, plan docs, and whatever chat or error tracking the project has.'],
    ['Transcripts live at `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl`, where `<slug>` is the workspace path with the leading slash dropped and each "/" turned into "-" (so `/Users/you/proj` becomes `Users-you-proj`). Every line is one chat message.',
      'Transcript locations for Claude Code and Codex are in `../lmerynda-mode/references/harness.md`. Every line is one event.'],
    ['Spawn one investigator subagent per source, in agent mode because readonly strips MCP access, and ask each',
      'Spawn one investigator subagent per source (`git log` and reverts, `gh` issues, plan docs, any connected tracker), and ask each'],
    ['Skip an unavailable MCP and say so.', 'Skip an unavailable source and say so.'],
    ['Write the brief through the **unslop** skill, cite chat findings', 'Write the brief plainly, cite chat findings'],
  ],
  'principle-type-system-discipline/SKILL.md': [['\n\nFor TypeScript syntax, see the **typescript-best-practices** skill.', '']],
  'lmerynda-mode/playbooks/eval.md': [[' runs on `claude-opus-5-5-medium-fast`.', ' runs on `haiku`.']],
  'reflect/SKILL.md': [
    ['Never edit a skill under `plugins/cache/`. Before approval, show its destination, `.claude/skills/<skill>/` or `~/.claude/skills/<skill>/`. After approval, copy the skill folder there and edit the copy. Never open a PR or push.',
      'Never edit the installed copies under `~/.claude/skills/` or `~/.codex/skills/`. Edit the skill in the lmerynda-skills repo (or the project repo for a project skill), then reinstall with `install.sh`. Never push.'],
  ],
  'show-me-your-work/SKILL.md': [[' (the **unslop** skill applies to log text too)', '']],
  'statechart/SKILL.md': [['The first TLA+ run installs TLC and Java with mise and needs network access.',
    'The first TLA+ run installs TLC and Java with mise and needs network access. Without mise, set `TLA2TOOLS` to a `tla2tools.jar` (URL and checksum in `TLC_TOOL` in `scripts/run.ts`; this machine keeps it at `~/.lmerynda-skills/tools/tla2tools.jar`) and have Java on PATH or in `JAVA`. On Windows, run the launcher from Git Bash, and pass `--out` a folder that does not exist yet: an existing empty one fails with EPERM.']],
  'statechart/scripts/package.json': [
    ['"@cursor-skill/statechart"', '"statechart"'],
    [',\n  "scripts": {\n    "test": "node --disable-warning=ExperimentalWarning --test test/*.test.ts"\n  },\n  "devDependencies": {\n    "fast-check": "4.5.3"\n  }', ''],
  ],
  'no-prose/SKILL.md': [
    ['including `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, `.claude/skills/**`, and architecture or spec docs.', 'including `AGENTS.md`, `CLAUDE.md`, `.claude/skills/**`, `core/steering.md`, and architecture or spec docs.'],
    ['Apply the **principle-encode-lessons-in-structure** skill before ablating any prose.', 'Apply the steering Corrections rule (a rule that keeps failing gets a structural guard) before ablating any prose.'],
    ['Follow the [Eval playbook](../poteto-mode/playbooks/eval.md)', 'Follow the [Eval playbook](../lmerynda-mode/playbooks/eval.md)'],
    ['description: "Audit unstructured agent-facing prose, replace enforceable rules with code, types, lints, and tests, and prune remaining text by blinded ablation. Use for /no-prose."', 'description: "Audit unstructured agent-facing prose, replace enforceable rules with code, types, lints, and tests, and prune remaining text by blinded ablation. Use for /no-prose, or when a steering file, rule set or skill has grown long enough that agents may not follow it."'],
  ],
  'swarm/SKILL.md': [
    ['`environment: "cloud"`, `run_in_background: true`, and the step 3 model, left unset for `auto` or `inherit-parent`. Use `environment: "local"` only when the worker needs access to something on the user\'s computer.',
      '`run_in_background: true`, and the step 3 model, left unset for `auto` or `inherit-parent`. Workers that write get their own git worktree.'],
    ['When a worker must start from a non-default pushed branch, pass `cloud_base_branch`.', 'When a worker must start from another branch, create its worktree from that branch.'],
  ],
  'lmerynda-mode/playbooks/bug-fix.md': [['and the **why** skill for regression history', `and ${GIT_HISTORY} for regression history`]],
  'lmerynda-mode/playbooks/investigation.md': [
    ['For motivation questions, also route through the **why** skill.', `For motivation questions, also read ${GIT_HISTORY}.`],
    ['4. Apply the **unslop** skill to the reply.', '4. Write the reply per the mode\'s reply rules.'],
    ['No PR, no babysit, no `architect`', 'No commit, no `architect`'],
  ],
  'lmerynda-mode/playbooks/pause-safely.md': [
    ['No PR and no push unless you already had one out.', 'No push.'],
    ['and gotchas. For the compaction trigger', "and gotchas. List every process the work depends on with its exact start command (or the project's restart-all script), not just that it is running. For the compaction trigger"],
  ],
  'lmerynda-mode/playbooks/perf-issue.md': [['5. Cite the measurement in the PR.', '5. Cite the measurement in the commit message.']],
  'lmerynda-mode/playbooks/hillclimb.md': [['Run **Landing** with the accepted commits stacked in the order they landed.', 'Run **Landing** with the accepted commits in the order they landed.']],
};

// References to the DROPPED principle skills, rewritten to plain text or to the live-verification skill.
for (const [file, from, to] of [
  ["arena/SKILL.md", "per the **prove-it-works** principle skill", "per the **live-verification** skill"],
  ["arena/SKILL.md", "prefer the cleaner boundary or smaller API, per the Laziness Protocol.", "prefer the cleaner boundary or smaller API."],
  ["figure-it-out/SKILL.md", "as a falsifiable predicate (the **prove-it-works** principle skill).", "as a falsifiable predicate, checked on the real thing (the **live-verification** skill)."],
  ["figure-it-out/SKILL.md", "Reversible work proceeds (the **never-block-on-the-human** principle skill), but", "Reversible work proceeds without asking, but"],
  ["figure-it-out/SKILL.md", " is over-engineering (the **laziness-protocol** principle skill).", " is over-engineering."],
  ["figure-it-out/SKILL.md", " a check, or a script (the **encode-lessons-in-structure** principle skill).", " a check, or a script."],
  ["lmerynda-mode/playbooks/authoring-a-skill.md", "Point at structural sources (types, READMEs, config) per the **encode-lessons-in-structure** principle skill.", "Point at structural sources (types, READMEs, config)."],
  ["lmerynda-mode/playbooks/hillclimb.md", "never claim a win from code inspection (the **prove-it-works** principle skill).", "never claim a win from code inspection."],
  ["lmerynda-mode/playbooks/hillclimb.md", "keep a simplification that holds the number (the **laziness-protocol** principle skill).", "keep a simplification that holds the number."],
  ["lmerynda-mode/playbooks/refactoring.md", " before introducing the new shape (**principle-subtract-before-you-add**).", " before introducing the new shape."],
  ["lmerynda-mode/playbooks/refactoring.md", "reaches the target shape ships (**principle-laziness-protocol**).", "reaches the target shape ships."],
  ["lmerynda-mode/playbooks/refactoring.md", "delete the old API in the same wave (**principle-migrate-callers-then-delete-legacy-apis**).", "delete the old API in the same wave."],
  ["lmerynda-mode/playbooks/refactoring.md", "not \"it compiles\" (**principle-prove-it-works**).", "not \"it compiles\"."],
  ["lmerynda-mode/playbooks/session-pickup.md", "(the **principle-prove-it-works** skill)", "(the **live-verification** skill)"],
  ["lmerynda-mode/playbooks/feature.md", "and Laziness Protocol does not override it", "and \"remove before adding\" does not override it"],
  ["lmerynda-mode/playbooks/prototype.md", "The one playbook where the Laziness Protocol's \"smallest change\" and the verification bar invert.", "The one playbook where \"smallest change\" and the verification bar invert."],
  ["show-me-your-work/SKILL.md", " over hand-made one-offs (the **encode-lessons-in-structure** principle skill).", " over hand-made one-offs."],
]) (FIXES[file] ||= []).push([from, to]);

// Descriptions that named only a slash command, extended with the situation, so the agent loads them unasked.
for (const [file, from, to] of [
  ["bro/SKILL.md","description: Restate the last message in plain human language, with no jargon.","description: \"Restate the last message in plain human language, with no jargon. Use for /bro, 'bro', 'in plain words', or when the user says they don't follow.\""],
  ["correct/SKILL.md","Repeat this each time the operator corrects you. Use for /correct.\"","Repeat this each time the operator corrects you. Use for /correct, or when the user corrects the same mistake a second time in one repo.\""],
  ["in-your-own-words/SKILL.md","Use for /in-your-own-words.\"","Use for /in-your-own-words, or before a large or ambiguous task where a wrong read of the goal would waste the run.\""],
  ["ketchup/SKILL.md","Use for /ketchup.\"","Use for /ketchup, or when the user comes back to a chat after a long stretch of autonomous work.\""],
  ["reframe/SKILL.md","Use for /reframe.\"","Use for /reframe, or when the user describes what they are building in home-made words and the field has established ones.\""],
  ["sharpen/SKILL.md","Use for /sharpen.\"","Use for /sharpen, or when a task as written would get a shallow answer.\""],
  ["reflect/SKILL.md","description: Mine the active transcript for durable learnings and route each to a concrete edit on an existing skill. Use when the user says reflect.","description: Mine the active transcript for durable learnings and route each to a concrete edit on an existing skill. Use when the user says reflect, or when corrections in this session should change an existing skill."],
  ["maintain-verification-skill/SKILL.md","Use for /maintain-verification-skill or \\\"audit the verify skill\\\".\"","Use for /maintain-verification-skill, \\\"audit the verify skill\\\", or when a project's verification skill no longer matches its features.\""],
]) (FIXES[file] ||= []).push([from, to]);

const leftovers = [];
function port(file, dest, skill, inPlaybook) {
  let t = fs.readFileSync(file, 'utf8');
  if (/\.(md|tsv|sh|txt)$/.test(file)) for (const [re, to] of rules(skill, inPlaybook)) t = t.replace(re, to);
  for (const [from, to] of FIXES[path.relative(path.join(repo, 'skills'), dest).replace(/\\/g, '/')] || []) {
    if (!t.includes(from)) throw new Error(`fix not found in ${dest}: ${from.slice(0, 80)}`);
    t = t.replace(from, to);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, t);
  t.split('\n').forEach((l, i) => {
    if (/cursor|composer|grok|poteto|pstack-models|unslop|\*\*why\*\*|`why`|Opening a PR|technical-writing|environment: "|babysit|\bPR\b|claude-|gemini|fable|typescript-best|no-comments|\bteach\b|\bwhy for\b/i.test(l))
      leftovers.push(`${path.relative(repo, dest)}:${i + 1}: ${l.slice(0, 160)}`);
  });
}

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
}

for (const s of SKILLS) {
  const out = path.join(repo, 'skills', s);
  fs.rmSync(out, { recursive: true, force: true });
  for (const f of walk(path.join(src, s)).filter(f => !SKIP.test(f))) port(f, path.join(out, path.relative(path.join(src, s), f)), s, false);
  // pstack marks most skills user-only. Here every skill is loadable by the agent, so drop the flag.
  const skillMd = path.join(out, 'SKILL.md');
  fs.writeFileSync(skillMd, fs.readFileSync(skillMd, 'utf8').replace(/^disable-model-invocation: true\n/m, ''));
}
for (const p of PLAYBOOKS) port(path.join(src, 'poteto-mode', 'playbooks', p + '.md'), path.join(repo, 'skills', 'lmerynda-mode', 'playbooks', p + '.md'), 'lmerynda-mode', true);


console.log(SKILLS.length, 'skills,', PLAYBOOKS.length, 'playbooks');
console.log(leftovers.join('\n'));
