#!/usr/bin/env bash
# Bring a wedged Docker/WSL container runtime back on a Windows dev machine.
# Usage: container-up.sh [timeout-seconds]   (default 180)
# Exits 0 once `docker info` answers, 1 with the failing step otherwise.
set -uo pipefail

limit="${1:-180}"

up() { timeout 20 docker info >/dev/null 2>&1; }

if up; then echo "docker: up"; exit 0; fi

echo "docker: not answering; shutting down WSL"
wsl.exe --shutdown || { echo "failed: wsl --shutdown" >&2; exit 1; }

desktop="/c/Program Files/Docker/Docker/Docker Desktop.exe"
if [ -x "$desktop" ]; then
	echo "docker: relaunching Docker Desktop"
	taskkill.exe //IM "Docker Desktop.exe" //F >/dev/null 2>&1 || true
	"$desktop" >/dev/null 2>&1 &
else
	echo "failed: Docker Desktop not found at $desktop" >&2
	exit 1
fi

start=$SECONDS
until up; do
	if (( SECONDS - start > limit )); then
		echo "failed: docker info still not answering after ${limit}s" >&2
		exit 1
	fi
	sleep 5
done
echo "docker: up after $((SECONDS - start))s"
