// node --test tools/delete-guard.test.js
// Command strings only: nothing here runs a delete.
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { judge } = require('./delete-guard.js');

const hook = (input) => spawnSync(process.execPath, [path.join(__dirname, 'delete-guard.js')], { input, encoding: 'utf8' });
const blocked = (tool, cmd) => assert.notEqual(judge(tool, cmd), '', `${tool} should block: ${cmd}`);
const allowed = (tool, cmd) => assert.equal(judge(tool, cmd), '', `${tool} should allow: ${cmd}`);

test('Bash: a recursive delete of a glob is blocked, in every flag spelling', () => {
  for (const cmd of ['rm -rf *', 'rm -r ./*', 'rm -fr build/*', 'rm -R dist?', 'rm --recursive out[0-9]', 'rm -r -f -- *.tmp',
    'rm -rf C:/gwtmp/*', 'rm -rf {a,b}', "rm -rf '*'", 'rm -rfv /c/Users/me/tmp/*', 'sudo rm -rf /var/tmp/x*', '/usr/bin/rm -rf a*', 'rm.exe -rf a*'])
    blocked('Bash', cmd);
});

test('Bash: drive roots, bare drives and the filesystem root are blocked', () => {
  for (const cmd of ['rm -rf C:/', 'rm -rf "C:\\\\"', "rm -rf 'C:\\'", 'rm -rf C:', 'rm -rf /c', 'rm -rf /c/', 'rm -rf /', 'rm -rf //',
    'rm -rf /mnt/c', 'rm -rf /cygdrive/d/', "rm -rf '\\\\?\\C:\\'", 'rm -rf D:/'])
    blocked('Bash', cmd);
});

test('Bash: home folder, variables and substitutions are blocked', () => {
  const home = os.homedir().replace(/\\/g, '/');
  for (const cmd of ['rm -rf ~', 'rm -rf ~/', 'rm -rf $HOME', 'rm -rf "$HOME"', 'rm -rf %USERPROFILE%', `rm -rf '${home}'`, `rm -rf '${home}/'`,
    'rm -rf C:/Users/someone', 'rm -rf /c/Users/someone/', 'rm -rf /home/someone', 'rm -rf C:/Users',
    'rm -rf $X', 'rm -rf "$X"', 'rm -rf ${X}', 'rm -rf "${dir:?}/build"', 'rm -rf $(pwd)', 'rm -rf "$(git rev-parse --show-toplevel)/out"',
    'rm -rf `pwd`/x', "rm -rf '$X'", 'rm -rf $env:TEMP', 'rm -rf "$1"'])
    blocked('Bash', cmd);
});

test('Bash: mangled and relative-to-nowhere paths are blocked', () => {
  for (const cmd of ['rm -rf C:\\gwtmp\\x', 'rm -rf C:gwtmp', 'rm -rf .', 'rm -rf ..', 'rm -rf ./', 'rm -rf ../..', 'rm -rf ""', 'rm -rf', 'rm -rf (x)', 'rm -r -f /'])
    blocked('Bash', cmd);
});

test('Bash: ordinary literal-path deletes are allowed', () => {
  for (const cmd of ['rm -rf C:/Projects/foo/build', "rm -rf 'C:\\Projects\\foo\\build'", 'rm -rf "F:/projects/my app/dist"', 'rm -rf node_modules',
    'rm -rf ../sibling/build', 'rm -rf "C:/Program Files (x86)/x"', 'git commit -F msg.txt', 'rm -rf ~/scratch/old', 'rm -rf /tmp/claude-x', 'cmd //c rmdir node_modules', 'cmd //c rmdir /s /q "C:\\Projects\\foo\\build"',
    'rm file.txt', 'rm *.log', 'rm -f "$X"', 'rmdir empty', 'git clean -xdf', 'git rm -r --cached build', 'echo rm -rf *', "rm -rf '\\\\?\\C:\\Projects\\deep\\build'",
    'ls -la && echo done', ''])
    allowed('Bash', cmd);
});

test('non-ASCII literal paths are allowed, non-ASCII globs blocked', () => {
  allowed('Bash', 'rm -rf F:/projects/żółw/build');
  allowed('Bash', "rm -rf 'F:/projects/日本語 フォルダ/out'");
  allowed('PowerShell', "Remove-Item -LiteralPath 'F:\\projects\\żółw\\build' -Recurse -Force");
  blocked('Bash', 'rm -rf F:/projects/żółw/*');
});

test('chains: one bad delete anywhere blocks the whole command', () => {
  for (const cmd of ['cd /f/x && rm -rf *', 'ls; rm -rf $T', 'true || rm -rf /', 'echo hi | rm -rf ~', 'mkdir a & rm -rf C:/',
    'ls\nrm -rf *', '(cd build && rm -rf *)', '{ rm -rf "$D"; }', 'echo $(rm -rf *)', 'X=1 rm -rf $X', 'ls 2>&1 && rm -rf .'])
    blocked('Bash', cmd);
  allowed('Bash', 'cd /f/x && rm -rf /f/x/build && ls 2>&1 | head');
  allowed('Bash', '(cd /f/x && rm -rf /f/x/build)');
});

test('nested shells, xargs, find and code are read', () => {
  for (const cmd of ['bash -c "rm -rf *"', "sh -lc 'rm -rf $D'", 'cmd //c "rmdir /s /q C:\\"', 'cmd /c rd /S /Q %TEMP%', 'cmd //c del /s /q *.obj',
    'cmd //c rmdir /s /q C:\\gwtmp', 'eval "rm -rf $X"', 'powershell -Command "Remove-Item * -Recurse"', 'pwsh -NoProfile -c "rm -r $env:TEMP"',
    `powershell -EncodedCommand ${Buffer.from('Remove-Item C:\\ -Recurse', 'utf16le').toString('base64')}`,
    'ls | xargs rm -rf', 'git ls-files -o | xargs -0 rm -r', 'find . -name "*.pyc" -delete', 'find -type d -name x -delete', 'find $D -delete',
    'find -exec rm -rf {} +', 'find "$D" -exec rm -rf {} +', 'robocopy empty C:/ /MIR', 'robocopy empty $D /PURGE',
    'python -c "import shutil; shutil.rmtree(p)"', 'node -e "fs.rmSync(dir, {recursive: true})"', 'node -e "fs.rmSync(\'C:/\', {recursive:true})"',
    'timeout 5 rm -rf *', 'nohup rm -rf ~ &'])
    blocked('Bash', cmd);
  for (const cmd of ['find /f/x/build -name "*.o" -delete', 'find /f/x/cache -mindepth 1 -exec rm -rf {} +', 'cmd //c rmdir /s /q "F:\\projects\\x\\node_modules"', 'bash -c "rm -rf /f/x/build"',
    "python -c \"import shutil; shutil.rmtree('F:/projects/x/build')\"", 'find . -name "*.js"', 'git ls-files | xargs rm', 'robocopy a b /E'])
    allowed('Bash', cmd);
});

test('PowerShell: recursive deletes of globs, roots, home and variables are blocked', () => {
  for (const cmd of ['Remove-Item * -Recurse', 'Remove-Item -Path C:\\gwtmp\\* -Recurse -Force', 'Remove-Item C:\\ -Recurse', "Remove-Item 'C:' -Recurse",
    'Remove-Item -LiteralPath $p -Recurse', 'Remove-Item $env:USERPROFILE -Recurse -Force', 'Remove-Item ~ -Recurse', 'Remove-Item "$HOME\\x" -Recurse',
    'Remove-Item (Join-Path $a "b") -Recurse', 'rm -r C:\\x\\*', 'ri -Recurse -Force C:\\x\\*', 'rd /s /q C:\\', 'del -Recurse $d', 'rmdir C:/ -Recurse',
    'Remove-Item C:\\x\\a,C:\\x\\* -Recurse', 'Remove-Item -Path:C:\\ -Recurse', 'Remove-Item C:\\x -Include *.log -Recurse',
    'Get-ChildItem C:\\x | Remove-Item -Recurse -Force', 'Get-ChildItem -Recurse C:\\x | Remove-Item', 'Remove-Item -Rec .', 'Remove-Item (Get-Item x) -Recurse', 'rm -Recurse -Force *', 'Remove-Item -Recurse -Force -Path C:\\x\\*',
    "Remove-Item '\\\\?\\C:\\' -Recurse", '[System.IO.Directory]::Delete($p, $true)', "[IO.Directory]::Delete('C:\\', $true)",
    'cd C:\\x; Remove-Item * -Recurse', 'Invoke-Expression "Remove-Item * -Recurse"', 'cmd /c "rd /s /q %USERPROFILE%"'])
    blocked('PowerShell', cmd);
});

test('PowerShell: literal-path deletes are allowed', () => {
  for (const cmd of ["Remove-Item -LiteralPath 'C:\\Projects\\foo\\build' -Recurse -Force", 'Remove-Item C:\\Projects\\foo\\build -Recurse -Confirm:$false',
    'Remove-Item -Path "F:\\projects\\x\\dist","F:\\projects\\x\\out" -Recurse', 'Remove-Item file.txt', "Remove-Item 'C:\\Program Files (x86)\\x' -Recurse", 'Remove-Item C:\\x\\* ',
    'Remove-Item C:\\x\\a -Recurse:$false', "[IO.Directory]::Delete('F:\\projects\\x\\build', $true)", 'cmd /c rmdir node_modules',
    "Remove-Item '\\\\?\\C:\\Projects\\deep\\build' -Recurse -Force", 'Get-ChildItem C:\\x -Recurse | Select-Object -First 5', ''])
    allowed('PowerShell', cmd);
});

test('the hook denies with a reason that names the safe alternative', () => {
  const r = hook(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'rm -rf C:/gwtmp/*' } }));
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, 'PreToolUse');
  assert.equal(out.permissionDecision, 'deny');
  assert.match(out.permissionDecisionReason, /C:\/gwtmp\/\*/);
  assert.match(out.permissionDecisionReason, /Print the literal absolute path first/);
  const ps = JSON.parse(hook(JSON.stringify({ tool_name: 'PowerShell', tool_input: { command: 'Remove-Item $p -Recurse' } })).stdout).hookSpecificOutput;
  assert.match(ps.permissionDecisionReason, /Get-Item -LiteralPath/);
});

test('the hook allows silently: literal path, other tools, empty command', () => {
  for (const input of [{ tool_name: 'Bash', tool_input: { command: 'rm -rf F:/projects/żółw/build' } }, { tool_name: 'Bash', tool_input: { command: '' } },
    { tool_name: 'Read', tool_input: { file_path: 'C:/' } }, { tool_name: 'Bash', tool_input: {} }]) {
    const r = hook(JSON.stringify(input));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  }
});

test('malformed hook input exits 2 with a message on stderr, never a crash', () => {
  for (const input of ['', 'not json', '{"tool_name": "Bash", ', JSON.stringify({ tool_name: 'Bash', tool_input: { command: 42 } })]) {
    const r = hook(input);
    assert.equal(r.status, 2, `input ${input}`);
    assert.match(r.stderr, /^delete-guard: /);
    assert.doesNotMatch(r.stderr, /at .*\.js:\d+/);
  }
  assert.equal(hook('null').status, 0);
});
