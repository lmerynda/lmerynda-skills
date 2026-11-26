#!/usr/bin/env sh
# Install the steering file, skills and agents for Claude Code and Codex.
# The steering file goes in a marked block, so anything else in CLAUDE.md or AGENTS.md is kept.
set -eu
root="$(cd "$(dirname "$0")" && pwd)"
begin='<!-- lmerynda-skills:steering:begin -->'
end='<!-- lmerynda-skills:steering:end -->'

# --check: change nothing; list steering and skills whose installed copy is missing, stale or left over
# from a skill this repo no longer has. Exit 1 on any drift. usage: sh install.sh --check
if [ "${1:-}" = "--check" ]; then
  drift=0
  for target in "$HOME/.claude/CLAUDE.md" "$HOME/.codex/AGENTS.md"; do
    installed="$(awk -v b="$begin" -v e="$end" '$0==e{skip=0} skip{print} $0==b{skip=1}' "$target" 2>/dev/null || true)"
    if [ "$installed" != "$(cat "$root/core/steering.md")" ]; then echo "stale steering: $target"; drift=1; fi
  done
  for dest in "$HOME/.claude/skills" "$HOME/.codex/skills"; do
    for skill in "$root"/skills/*/; do
      name="$(basename "$skill")"
      if [ ! -d "$dest/$name" ]; then echo "missing: $dest/$name"; drift=1
      elif ! diff -rq "$skill" "$dest/$name" >/dev/null 2>&1; then echo "stale: $dest/$name"; drift=1; fi
    done
    if [ -f "$dest/.lmerynda-skills" ]; then
      while IFS= read -r name; do
        if [ -n "$name" ] && [ ! -d "$root/skills/$name" ] && [ -d "$dest/$name" ]; then echo "left over: $dest/$name"; drift=1; fi
      done < "$dest/.lmerynda-skills"
    fi
  done
  [ "$drift" = 0 ] && echo "installed skills and steering match $root"
  exit "$drift"
fi

install_steering() {
  target="$1"
  mkdir -p "$(dirname "$target")"
  touch "$target"
  kept="$(awk -v b="$begin" -v e="$end" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$target")"
  {
    [ -n "$kept" ] && printf '%s\n\n' "$kept"
    printf '%s\n' "$begin"
    cat "$root/core/steering.md"
    printf '%s\n' "$end"
  } > "$target.tmp"
  mv "$target.tmp" "$target"
  echo "steering -> $target"
}

install_steering "$HOME/.claude/CLAUDE.md"
install_steering "$HOME/.codex/AGENTS.md"

# .lmerynda-skills in each skills folder lists what this repo installed there, so a skill deleted here is removed there too.
for dest in "$HOME/.claude/skills" "$HOME/.codex/skills"; do
  mkdir -p "$dest"
  manifest="$dest/.lmerynda-skills"
  if [ -f "$manifest" ]; then
    while IFS= read -r name; do
      if [ -n "$name" ] && [ ! -d "$root/skills/$name" ]; then
        rm -rf "${dest:?}/$name"
        echo "removed $dest/$name"
      fi
    done < "$manifest"
  fi
  : > "$manifest"
  for skill in "$root"/skills/*/; do
    name="$(basename "$skill")"
    rm -rf "${dest:?}/$name"
    mkdir -p "$dest/$name"
    cp -R "$skill". "$dest/$name/"
    echo "$name" >> "$manifest"
  done
  echo "skills -> $dest ($(ls -d "$root"/skills/*/ | wc -l | tr -d ' '))"
done

mkdir -p "$HOME/.claude/agents"
cp "$root"/agents/*.md "$HOME/.claude/agents/"
echo "agents -> $HOME/.claude/agents"
