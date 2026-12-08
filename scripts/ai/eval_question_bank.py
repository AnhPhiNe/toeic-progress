"""Score the AI on real banked questions (public.ai_question_bank).

Label for each question: the printed key when the learner gave one, otherwise the answer most learners kept on
their saved cards. Questions with neither are skipped.

  Report what the live AI answered (free, reads the database only):
    python scripts/ai/eval_question_bank.py
  Re-run a model on the labelled questions (costs OpenAI credit; the printed key is NOT shown to the model):
    python scripts/ai/eval_question_bank.py --rerun --model gpt-6-luna --effort high --limit 30

Run from the repo root with the backend venv; reads backend/.env (Supabase secret key, OpenAI key).
"""
import argparse
import asyncio
import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
os.chdir(ROOT / "backend")  # Settings reads backend/.env

import httpx  # noqa: E402

from app.core.config import Settings  # noqa: E402
from app.integrations.gateway import Gateway  # noqa: E402
from app.integrations.openai_provider import OpenAIProvider  # noqa: E402
from app.schemas.models import PageExplanationInput  # noqa: E402


def label(row: dict) -> tuple[str, str]:
    if row.get("printed_answer"):
        return row["printed_answer"], "đề in"
    if row.get("learner_answer"):
        return row["learner_answer"], "người học"
    return "", ""


def table(title: str, scores: dict) -> None:
    print(f"\n{title}")
    for name, (right, total) in sorted(scores.items()):
        print(f"  {name:<40} {right:>4}/{total:<4} {100 * right / total:5.1f}%")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rerun", action="store_true")
    parser.add_argument("--model")
    parser.add_argument("--effort", choices=["low", "medium", "high"])
    parser.add_argument("--limit", type=int, default=30)
    parser.add_argument("--part", type=int)
    args = parser.parse_args()

    settings = Settings()
    async with httpx.AsyncClient(timeout=120) as client:
        gateway = Gateway(settings, client)
        response = await client.post(f"{settings.supabase_url.rstrip('/')}/rest/v1/rpc/question_bank_export",
                                     headers=gateway.admin_headers(), json={"p_limit": 20000})
        response.raise_for_status()
        rows = [row for row in response.json() if not args.part or row["part"] == args.part]
        labelled = [(row, *label(row)) for row in rows if label(row)[0]]
        print(f"Kho: {len(rows)} câu, {len(labelled)} câu có nhãn "
              f"({sum(1 for _, _, s in labelled if s == 'đề in')} đề in, {sum(1 for _, _, s in labelled if s == 'người học')} người học).")

        if not args.rerun:
            by_part, by_model = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0])
            wrong = []
            for row, answer, source in labelled:
                if not row.get("ai_answer"):
                    continue
                ok = row["ai_answer"] == answer
                for bucket, key in ((by_part, f"Part {row['part']}"), (by_model, f"{row['model']} {row['effort']} · prompt {row['prompt_version']}")):
                    bucket[key][0] += ok
                    bucket[key][1] += 1
                if not ok:
                    wrong.append((row, answer, source))
            table("AI đang chạy thật, theo Part:", by_part)
            table("Theo model và phiên bản prompt:", by_model)
            print(f"\nCâu AI khác nhãn ({len(wrong)}):")
            for row, answer, source in wrong[:20]:
                print(f"  P{row['part']} AI={row['ai_answer']} nhãn={answer} ({source}): {row['question'][:90]}")
            return

        model = args.model or settings.openai_model
        effort = args.effort or settings.openai_reasoning_effort
        provider = OpenAIProvider(settings.model_copy(update={
            "openai_model": model, "openai_reasoning_effort": effort,
            "openai_part7_model": model, "openai_part7_effort": effort,
        }), client)
        right = total = 0
        for row, answer, source in labelled[:args.limit]:
            item = PageExplanationInput(part=row["part"], question=row["question"], options=row["options"],
                                        context=row["context"], userChoiceState="UNKNOWN", userChoice="", userReason="",
                                        sourceAnswer="")
            try:
                draft = await provider.generate(item.as_text(), "eval", source_options=item.options, pin_question=True,
                                                endpoint="eval")
                got = (re.match(r"^\(([A-D])\)", draft.correctAnswer or "") or [None, ""])[1]
            except Exception as error:  # noqa: BLE001
                got = f"lỗi: {str(getattr(error, 'detail', error))[:60]}"
            total += 1
            right += got == answer
            print(f"  {'✓' if got == answer else '✗'} P{row['part']} {got or '-'} / {answer} ({source}) {row['question'][:70]}", flush=True)
        print(f"\n{model} {effort}: {right}/{total} đúng" + (f" ({100 * right / total:.1f}%)" if total else ""))
        print(json.dumps({"model": model, "effort": effort, "right": right, "total": total}))


if __name__ == "__main__":
    asyncio.run(main())
