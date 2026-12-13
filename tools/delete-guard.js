#!/usr/bin/env node
// Claude Code PreToolUse hook on Bash and PowerShell: deny a recursive delete whose target is not a literal, printed path.
// An agent once ran a recursive delete on a mangled path and wiped part of C:\. The rule: never recursive-delete a glob,
// an unprinted path, a drive root, the home folder, or a possibly empty variable. Print the literal path, then delete that literal path.
// Recursive deletes: rm -r/-R/-rf/--recursive, rmdir|rd /s, del|erase /s, Remove-Item -Recurse (and its aliases), find -delete,
// find -exec rm, xargs rm -r, robocopy /MIR|/PURGE, [IO.Directory]::Delete(p, $true), shutil.rmtree, fs.rmSync(p, {recursive: true}).
// Nested shells are read too: bash|sh -c, cmd /c, powershell|pwsh -Command|-EncodedCommand, eval, Invoke-Expression, $(...), (...), `...`.
// A target is refused when it holds a glob (* ? [ {), a variable or substitution ($X ${X} $(..) `..` %X% $env:X, PowerShell (..)),
// is a drive root or bare drive (C: C:/ C:\ /c /c/ / /mnt/c \\?\C:\ //server/share), a drive-relative path (C:foo), ~ or the home
// folder itself (any <drive>/Users/<name>, /home/<name>), . or .., an empty string, or in Bash an unquoted backslash (bash eats it).
// A recursive delete with no explicit target (targets from a pipe or xargs) is refused too.
// Input that is not JSON exits 2 (Claude Code blocks the call and shows stderr). Other tools and an empty command are allowed.
// usage (hook):  {"hooks":{"PreToolUse":[{"matcher":"Bash|PowerShell","hooks":[{"type":"command","command":"node <repo>/tools/delete-guard.js"}]}]}}
// usage (check): node --test tools/delete-guard.test.js
const os = require('os');

// ---------- tokenizing ----------
// Split a command line into segments (on && || | ; & newline outside quotes) of tokens.
// token: { raw, value, quoted, bareBackslash }. segment: { tokens, piped } (piped: its input comes from a | before it).
function parse(command, dialect) {
  const segments = [];
  let tokens = [], tok = null, piped = false;
  const startTok = () => { if (!tok) tok = { raw: '', value: '', quoted: false, bareBackslash: false }; };
  const endTok = () => { if (tok) { tokens.push(tok); tok = null; } };
  const endSeg = nextPiped => { endTok(); if (tokens.length) segments.push({ tokens, piped }); tokens = []; piped = nextPiped; };
  const s = command;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (c === ' ' || c === '\t' || c === '\r') { endTok(); continue; }
    if (c === '\n') { endSeg(false); continue; }
    if (c === ';') { endSeg(false); continue; }
    if (c === '|') { if (n === '|') { i++; endSeg(false); } else endSeg(true); continue; }
    if (c === '&') {
      const prev = tok ? tok.raw.slice(-1) : '';
      if (prev === '>' || prev === '<') { tok.raw += c; tok.value += c; continue; } // 2>&1
      if (n === '&') i++;
      endSeg(false); continue;
    }
    startTok();
    if (c === "'" && dialect !== 'cmd') {
      let j = i + 1, v = '';
      for (; j < s.length; j++) {
        if (s[j] === "'") { if (dialect === 'ps' && s[j + 1] === "'") { v += "'"; j++; continue; } break; }
        v += s[j];
      }
      tok.raw += s.slice(i, j + 1); tok.value += v; tok.quoted = true; i = j; continue;
    }
    if (c === '"') {
      let j = i + 1, v = '';
      for (; j < s.length && s[j] !== '"'; j++) {
        if (dialect === 'bash' && s[j] === '\\' && '"\\$`'.includes(s[j + 1])) { v += s[++j]; continue; }
        if (dialect === 'ps' && s[j] === '`' && j + 1 < s.length) { v += s[++j]; continue; }
        v += s[j];
      }
      tok.raw += s.slice(i, j + 1); tok.value += v; tok.quoted = true; i = j; continue;
    }
    if (dialect === 'bash' && c === '\\' && n !== undefined) {
      if (n === '\n') { i++; endTok(); continue; }
      tok.raw += c + n; tok.value += n; tok.bareBackslash = true; i++; continue;
    }
    if ((dialect === 'ps' && c === '`') || (dialect === 'cmd' && c === '^')) {
      if (n === '\n' || n === undefined) { i++; endTok(); continue; }
      tok.raw += c + n; tok.value += n; i++; continue;
    }
    tok.raw += c; tok.value += c;
  }
  endSeg(false);
  return segments;
}

// Contents of every $(...), (...) and `...` span, so a delete nested inside one is read as its own command.
function innerSpans(s) {
  const out = [];
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') stack.push(i);
    else if (s[i] === ')' && stack.length) { const a = stack.pop(); out.push(s.slice(a + 1, i)); }
  }
  const ticks = s.match(/`[^`]+`/g) || [];
  for (const t of ticks) out.push(t.slice(1, -1));
  return out;
}

// ---------- targets ----------
const HOME = os.homedir().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

function normalize(value) {
  let v = value.replace(/\\/g, '/');
  v = v.replace(/^\/\/[?.]\//, '');                         // \\?\C:\x  \\.\C:\x
  v = v.replace(/^\/\/\?\/unc\//i, '//');                   // \\?\UNC\server\share
  const unc = v.startsWith('//');
  v = (unc ? '//' : '') + v.slice(unc ? 2 : 0).replace(/\/{2,}/g, '/');
  if (v.length > 1) v = v.replace(/\/+$/, '');
  if (/^[^()]*\)$/.test(v)) v = v.slice(0, -1);             // trailing ) of a subshell: (cd x && rm -rf y)
  return v;
}

// Why this delete target is unsafe, or '' when it is a literal path.
function unsafe(t, dialect) {
  const raw = t.raw, value = t.value;
  if (/\$|`|%[^%\s]+%/.test(raw)) return 'it holds a variable or command substitution, which may be empty or not what you think';
  if (/\(/.test(raw) && !t.quoted) return 'it holds a command substitution or expression, so the path is computed, not printed';
  if (dialect === 'bash' && t.bareBackslash) return 'it has an unquoted backslash, which bash removes (C:\\x\\y becomes C:xy); quote the path or use forward slashes';
  const v = normalize(value);
  const bare = v.replace(/^\/\/[?.]\//, '');
  if (/[*?[\]{}]/.test(bare)) return 'it is a glob or brace pattern, so the matched paths were never printed';
  if (v === '') return 'it is an empty path';
  const low = v.toLowerCase();
  if (/^[a-z]:$/.test(low) || /^[a-z]:\/$/.test(low) || low === '/' || /^\/[a-z]$/.test(low) || /^\/(mnt|cygdrive)(\/[a-z])?$/.test(low)) return 'it is a drive root';
  if (/^\/\/[^/]+(\/[^/]+)?$/.test(low)) return 'it is a network share root';
  if (/^[a-z]:[^/]/.test(low)) return 'it is a drive-relative path (C:foo resolves against that drive\'s current folder)';
  if (/^~[^/]*$/.test(low)) return 'it is the home folder';
  if (low === HOME || /^(([a-z]:|\/[a-z]|\/mnt\/[a-z]|\/cygdrive\/[a-z])\/users|\/users|\/home)(\/[^/]+)?$/.test(low) || low === '/root') return 'it is the home folder or the folder that holds home folders';
  if (/^(\.\.?)(\/\.\.?)*$/.test(v)) return 'it is the current or a parent folder, whose real path was never printed';
  return '';
}

// ---------- commands ----------
const RM_FAMILY = new Set(['rm', 'remove-item', 'ri', 'rmdir', 'rd', 'del', 'erase']);
const PS_VALUE_PARAMS = /^-(path|literalpath|lp|pspath|filter|include|exclude)$/i;
const PS_OTHER_VALUE_PARAMS = /^-(credential|stream)$/i;
const WRAPPERS = new Set(['sudo', 'doas', 'command', 'builtin', 'exec', 'nice', 'nohup', 'time', 'env', 'stdbuf', '&', '.']);

const cmdName = v => v.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '').replace(/^[({]+/, '');
const isRedirect = v => /^\d*(>>?|<)/.test(v) || /^&>/.test(v);

// Returns a list of { target, reason } problems for one command line in one dialect.
function analyze(command, dialect, depth = 0) {
  if (depth > 6 || !command || !command.trim()) return [];
  const problems = [];
  for (const span of innerSpans(command)) problems.push(...analyze(span, dialect, depth + 1));
  problems.push(...codeDeletes(command));
  for (const seg of parse(command, dialect)) problems.push(...analyzeSegment(seg, dialect, depth));
  return problems;
}

function analyzeSegment(seg, dialect, depth) {
  let toks = seg.tokens.filter(t => !['(', ')', '{', '}', '!'].includes(t.raw));
  // drop redirections (and the file after a bare > or 2>)
  const kept = [];
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].quoted && isRedirect(toks[i].raw)) { if (/^\d*(>>?|<)$/.test(toks[i].raw)) i++; continue; }
    kept.push(toks[i]);
  }
  toks = kept;
  let fromXargs = false;
  // skip env assignments and wrappers
  for (;;) {
    if (!toks.length) return [];
    const name = cmdName(toks[0].value);
    if (/^[A-Za-z_]\w*=/.test(toks[0].raw) && !toks[0].quoted) { toks = toks.slice(1); continue; }
    if (WRAPPERS.has(name)) { toks = toks.slice(1); while (toks.length && /^-/.test(toks[0].value)) toks = toks.slice(1); continue; }
    if (name === 'timeout') { toks = toks.slice(1); while (toks.length && /^-/.test(toks[0].value)) toks = toks.slice(1); toks = toks.slice(1); continue; }
    if (name === 'xargs') {
      fromXargs = true; toks = toks.slice(1);
      while (toks.length && /^-/.test(toks[0].value)) { const f = toks[0].value; toks = toks.slice(1); if (/^-[InPdLsaE]$/.test(f)) toks = toks.slice(1); }
      continue;
    }
    break;
  }
  const name = cmdName(toks[0].value);
  const args = toks.slice(1);

  // nested shells
  if (['bash', 'sh', 'zsh', 'dash', 'ksh'].includes(name)) {
    const i = args.findIndex(t => /^-[a-z]*c[a-z]*$/.test(t.value));
    return i >= 0 && args[i + 1] ? analyze(args[i + 1].value, 'bash', depth + 1) : [];
  }
  if (name === 'eval') return analyze(args.map(t => t.value).join(' '), dialect, depth + 1);
  if (name === 'cmd') {
    const i = args.findIndex(t => /^\/{1,2}[ck]$/i.test(t.value));
    if (i < 0) return [];
    const inner = args.slice(i + 1);
    const text = inner.length === 1 ? inner[0].value : inner.map(t => (/\s/.test(t.value) ? `"${t.value}"` : t.value)).join(' ');
    const found = analyze(text, 'cmd', depth + 1);
    if (dialect === 'bash' && inner.some(t => t.bareBackslash) && hasDelete(text, 'cmd')) found.push({ target: text, reason: 'the cmd line has an unquoted backslash, which bash removes before cmd sees it; quote the path' });
    return found;
  }
  if (['powershell', 'pwsh'].includes(name)) {
    const e = args.findIndex(t => /^-(e|ec|enc|encodedcommand)$/i.test(t.value));
    if (e >= 0 && args[e + 1]) {
      let text = '';
      try { text = Buffer.from(args[e + 1].value, 'base64').toString('utf16le'); } catch {}
      return analyze(text, 'ps', depth + 1);
    }
    const i = args.findIndex(t => /^-(c|command)$/i.test(t.value));
    if (i < 0) return [];
    const inner = args.slice(i + 1);
    return analyze(inner.length === 1 ? inner[0].value : inner.map(t => t.value).join(' '), 'ps', depth + 1);
  }
  if (['invoke-expression', 'iex'].includes(name)) return analyze(args.map(t => t.value).join(' '), 'ps', depth + 1);

  if (name === 'find') return findDelete(args, dialect);
  if (name === 'robocopy') {
    if (!args.some(t => /^\/{1,2}(mir|purge)$/i.test(t.value))) return [];
    const paths = args.filter(t => !/^\/{1,2}\w/.test(t.value));
    return check(paths[1] ? [paths[1]] : [], dialect, 'robocopy /MIR');
  }
  if (!RM_FAMILY.has(name)) return [];

  const { recursive, targets } = rmArgs(name, args, dialect);
  if (!recursive) {
    // PowerShell: Remove-Item fed from a pipe (Get-ChildItem -Recurse | Remove-Item) deletes paths nobody printed
    if (!targets.length && seg.piped && dialect === 'ps') return [{ target: '(pipeline input)', reason: 'its targets come from a pipe, so they were never printed' }];
    return [];
  }
  if (fromXargs) return [{ target: '(xargs input)', reason: 'its targets come from xargs, so they were never printed' }];
  return check(targets, dialect, name);
}

function check(targets, dialect, verb) {
  if (!targets.length) return [{ target: `(${verb} with no path)`, reason: 'it names no literal path; its targets come from a pipe or default to the current folder' }];
  return targets.map(t => ({ target: t.raw, reason: unsafe(t, dialect) })).filter(p => p.reason);
}

function rmArgs(name, args, dialect) {
  let recursive = false, endOpts = false;
  const targets = [];
  const cmdStyle = ['rmdir', 'rd', 'del', 'erase'].includes(name);
  for (let i = 0; i < args.length; i++) {
    const t = args[i], v = t.value;
    if (!endOpts && v === '--') { endOpts = true; continue; }
    if (!endOpts && /^\/{1,2}[a-z](:\S*)?$/i.test(v) && cmdStyle) { if (/^\/{1,2}s$/i.test(v)) recursive = true; continue; }
    if (!endOpts && v.startsWith('-') && v.length > 1 && !t.quoted) {
      const low = v.toLowerCase().replace(/:.*$/, '');
      if (low === '--recursive' || /^-r(e(c(u(r(s(e)?)?)?)?)?)?$/.test(low)) { if (!/:\$?false$/i.test(v)) recursive = true; continue; }
      if (/^-[a-z]+$/i.test(v) && /^-[a-z]{1,4}$/i.test(v) && /r/i.test(v) && !/^-(force|for|fo)$/i.test(v)) { recursive = true; continue; }
      if (dialect !== 'bash' && (PS_VALUE_PARAMS.test(low))) {
        const val = v.includes(':') ? { ...t, raw: v.slice(v.indexOf(':') + 1), value: v.slice(v.indexOf(':') + 1) } : args[++i];
        if (val) targets.push(...splitComma(val, dialect));
        continue;
      }
      if (dialect !== 'bash' && PS_OTHER_VALUE_PARAMS.test(low)) { i++; continue; }
      continue;
    }
    targets.push(...(dialect === 'ps' ? splitComma(t, dialect) : [t]));
  }
  return { recursive, targets };
}

function splitComma(t, dialect) {
  if (dialect !== 'ps' || t.quoted && !/,/.test(t.raw.replace(/(['"]).*?\1/g, ''))) return [t];
  return t.raw.split(',').filter(Boolean).map(r => {
    const q = /^(['"])(.*)\1$/.exec(r);
    return { raw: r, value: q ? q[2] : r, quoted: !!q, bareBackslash: false };
  });
}

function findDelete(args, dialect) {
  const execs = args.findIndex(t => /^-(exec|execdir|ok|okdir)$/.test(t.value) && args[args.indexOf(t) + 1] && RM_FAMILY.has(cmdName(args[args.indexOf(t) + 1].value)));
  if (!args.some(t => t.value === '-delete') && execs < 0) return [];
  const starts = [];
  for (const t of args) { if (/^[-(!]/.test(t.value) && !t.quoted) break; starts.push(t); }
  return check(starts, dialect, 'find -delete');
}

// Recursive deletes written as code: [IO.Directory]::Delete(p, $true), shutil.rmtree(p), fs.rmSync(p, {recursive: true}).
function codeDeletes(command) {
  const out = [];
  const pats = [
    /\[(?:System\.)?IO\.Directory\]::Delete\s*\(\s*([^,()]+?)\s*,\s*\$true/gi,
    /\brmtree\s*\(\s*([^,()]+?)\s*[,)]/g,
    /\b(?:rmSync|rmdirSync|rm|rmdir)\s*\(\s*([^,()]+?)\s*,\s*\{[^}]*recursive\s*:\s*true/g,
    /\bDirectory\.Delete\s*\(\s*([^,()]+?)\s*,\s*true/g,
  ];
  for (const re of pats) {
    for (const m of command.matchAll(re)) {
      const arg = m[1].trim();
      const lit = /^(['"])(.*)\1$/.exec(arg);
      if (!lit) { out.push({ target: arg, reason: 'the path is a variable or expression in code, so it was never printed' }); continue; }
      const reason = unsafe({ raw: lit[2], value: lit[2].replace(/\\\\/g, '\\'), quoted: true, bareBackslash: false }, 'code');
      if (reason) out.push({ target: arg, reason });
    }
  }
  return out;
}

function hasDelete(text, dialect) {
  return parse(text, dialect).some(s => s.tokens.length && RM_FAMILY.has(cmdName(s.tokens[0].value)));
}

// Public: the reason to deny this tool call, or '' to allow it.
function judge(toolName, command) {
  const dialect = toolName === 'PowerShell' ? 'ps' : 'bash';
  const problems = analyze(command || '', dialect);
  if (!problems.length) return '';
  const list = [...new Map(problems.map(p => [p.target + p.reason, p])).values()].map(p => `\`${p.target}\` (${p.reason})`).join('; ');
  const example = dialect === 'ps'
    ? "Get-Item -LiteralPath 'C:\\full\\path\\build'; then Remove-Item -LiteralPath 'C:\\full\\path\\build' -Recurse -Force"
    : "ls -d -- 'C:/full/path/build'; then rm -rf -- 'C:/full/path/build'";
  return `Recursive delete blocked by delete-guard: ${list}. Never recursive-delete a glob, an unprinted path, a drive root, the home folder or a possibly empty variable. Print the literal absolute path first, read it, then delete exactly that literal path, quoted (in Bash with forward slashes): ${example}. Delete several folders by listing each literal path.`;
}

module.exports = { judge };

if (require.main === module) {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', d => (input += d)).on('end', () => {
    let hook;
    try { hook = JSON.parse(input); } catch {
      process.stderr.write('delete-guard: hook input is not JSON, so the command could not be checked; blocked.\n');
      process.exit(2);
    }
    if (!hook || (hook.tool_name !== 'Bash' && hook.tool_name !== 'PowerShell')) return;
    const command = hook.tool_input && hook.tool_input.command;
    if (command !== undefined && typeof command !== 'string') {
      process.stderr.write('delete-guard: tool_input.command is not a string; blocked.\n');
      process.exit(2);
    }
    const reason = judge(hook.tool_name, command);
    if (!reason) return;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
  });
}
