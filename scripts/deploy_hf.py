"""Publish backend/ to the Hugging Face Space (Docker SDK) in one commit.

Everything in the Space is replaced except .gitattributes. Uses the login saved by `hf auth login`
(or HF_TOKEN); the token is never printed. Usage: python scripts/deploy_hf.py [--space owner/name]
"""

import argparse
import subprocess
from pathlib import Path

from huggingface_hub import CommitOperationAdd, CommitOperationDelete, HfApi

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"


def local_files() -> dict[str, Path]:
    files = {"Dockerfile": BACKEND / "Dockerfile", "requirements.txt": BACKEND / "requirements.txt",
             "README.md": ROOT / "deploy" / "hf-space" / "README.md"}
    for path in sorted((BACKEND / "app").rglob("*")):
        if path.is_file() and "__pycache__" not in path.parts and path.suffix != ".pyc":
            files[path.relative_to(BACKEND).as_posix()] = path
    return files


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--space", default="AnhFeee/toeictracker")
    space = parser.parse_args().space
    api = HfApi()
    files = local_files()
    remote = set(api.list_repo_files(space, repo_type="space"))
    stale = sorted(remote - set(files) - {".gitattributes"})
    revision = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"],
                              capture_output=True, text=True, check=False).stdout.strip() or "local"
    operations = [CommitOperationDelete(path_in_repo=name) for name in stale]
    operations += [CommitOperationAdd(path_in_repo=name, path_or_fileobj=str(path)) for name, path in files.items()]
    info = api.create_commit(space, operations=operations, repo_type="space",
                             commit_message=f"Deploy backend {revision}")
    print(f"Pushed {len(files)} files, removed {len(stale)} old ones: {info.commit_url}")
    print(f"Build log: https://huggingface.co/spaces/{space}?logs=build")


if __name__ == "__main__":
    main()
