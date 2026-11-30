#!/usr/bin/env bash
# Publish backend/ to the Hugging Face Space (Docker SDK). Replaces everything in the Space except .gitattributes.
# Uses the saved `hf auth login` token, or HF_TOKEN (never commit it). Usage: bash scripts/deploy-hf.sh
set -euo pipefail
SPACE="${HF_SPACE:-AnhFeee/toeictracker}"
# Falls back to the token saved by `hf auth login` on this machine.
HF_TOKEN="${HF_TOKEN:-$(cat "${HF_HOME:-$HOME/.cache/huggingface}/token" 2>/dev/null || true)}"
: "${HF_TOKEN:?Log in with `hf auth login` or set HF_TOKEN to a Hugging Face write token}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
AUTH=(-c "http.extraHeader=Authorization: Bearer ${HF_TOKEN}")

git "${AUTH[@]}" clone --quiet --depth 1 "https://huggingface.co/spaces/${SPACE}" "$WORK/space"
cd "$WORK/space"
git rm -rq --ignore-unmatch .
git checkout HEAD -- .gitattributes 2>/dev/null || true
cp "$ROOT/backend/Dockerfile" "$ROOT/backend/requirements.txt" .
cp -r "$ROOT/backend/app" ./app
find app -name __pycache__ -prune -exec rm -rf {} +
cp "$ROOT/deploy/hf-space/README.md" README.md
git add -A
if git diff --cached --quiet; then echo "Nothing changed in the Space."; exit 0; fi
git -c user.name="toeic-progress deploy" -c user.email="deploy@users.noreply.huggingface.co" \
  commit -qm "Deploy backend $(git -C "$ROOT" rev-parse --short HEAD)"
git "${AUTH[@]}" push -q origin HEAD:main
echo "Pushed to ${SPACE}. Build log: https://huggingface.co/spaces/${SPACE}?logs=build"
