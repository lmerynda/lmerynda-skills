#!/usr/bin/env sh
# Run install.sh against a throwaway HOME and repo copy: it installs every skill, removes one deleted
# from the repo, and keeps skills it did not install. usage: sh tools/test-install.sh  (exit 1 on failure)
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/repo" "$tmp/home"
cp -R "$root/install.sh" "$root/core" "$root/skills" "$root/agents" "$tmp/repo/"
fail() { echo "FAIL: $1"; exit 1; }
count=$(ls -d "$tmp/repo"/skills/*/ | wc -l | tr -d ' ')

HOME="$tmp/home" sh "$tmp/repo/install.sh" > /dev/null
for dest in "$tmp/home/.claude/skills" "$tmp/home/.codex/skills"; do
  [ "$(wc -l < "$dest/.lmerynda-skills" | tr -d ' ')" = "$count" ] || fail "$dest list has not $count skills"
  mkdir "$dest/someone-elses-skill"
done
[ -d "$tmp/home/.claude/skills/tdd" ] || fail "tdd not installed"

rm -rf "$tmp/repo/skills/tdd"
out=$(HOME="$tmp/home" sh "$tmp/repo/install.sh")
for dest in "$tmp/home/.claude/skills" "$tmp/home/.codex/skills"; do
  [ ! -e "$dest/tdd" ] || fail "$dest/tdd survived its deletion from the repo"
  [ -d "$dest/someone-elses-skill" ] || fail "$dest/someone-elses-skill was removed"
  ! grep -qx tdd "$dest/.lmerynda-skills" || fail "$dest list still names tdd"
  [ -d "$dest/how" ] || fail "$dest/how missing after reinstall"
done
echo "$out" | grep -q "removed .*tdd" || fail "install did not report the removal"
echo "install: ok ($count skills, deletion removed, foreign skill kept)"
