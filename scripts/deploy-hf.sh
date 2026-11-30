#!/usr/bin/env bash
# Publish backend/ to the Hugging Face Space (Docker SDK). Replaces everything in the Space except .gitattributes.
# Needs a Hugging Face write token in HF_TOKEN (never commit it). Usage: HF_TOKEN=... bash scripts/deploy-hf.sh
set -euo pipefail
SPACE="${HF_SPACE:-AnhFeee/toeictracker}"
: "${HF_TOKEN:?Set HF_TOKEN to a Hugging Face write token first}"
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
