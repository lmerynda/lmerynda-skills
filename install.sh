#!/usr/bin/env sh
# Install the steering file, skills and agents for Claude Code and Codex.
# The steering file goes in a marked block, so anything else in CLAUDE.md or AGENTS.md is kept.
set -eu
root="$(cd "$(dirname "$0")" && pwd)"
begin='<!-- lmerynda-skills:steering:begin -->'
end='<!-- lmerynda-skills:steering:end -->'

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
