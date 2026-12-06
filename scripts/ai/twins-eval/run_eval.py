"""Trap-twin eval: run the production generator on authored seeds, then grade EVERY generated twin.

For each seed it replays backend/app/services/twins.py step by step (generate -> shape/similarity screen -> shuffle ->
blind solve) so every raw twin gets a stage outcome, then a separate judge call (same provider, high effort, sees the
twin's own answer) grades each raw twin that has a gradable shape. Reported numbers:
  Z = correct / all raw twins (no gate)      Y = correct / twins that pass the gate      kept = passed / raw

Bounded and paid: one generation + at most one blind solve + one judge call per seed, never retried, stops on a
provider error. Writes results incrementally (JSONL) and skips seeds already in the results file, so a rerun never pays
twice for the same seed. Reads OPENAI_API_KEY from backend/.env without printing it. No database, no learner data,
no usage ledger (the provider is built without a budget guard or usage recorder).

Usage (from the repo root, with the backend venv):
  .venv/Scripts/python.exe scripts/ai/twins-eval/run_eval.py --split dev
  .venv/Scripts/python.exe scripts/ai/twins-eval/run_eval.py --split test
  .venv/Scripts/python.exe scripts/ai/twins-eval/run_eval.py --split test --report
"""
import argparse
import asyncio
import contextvars
import json
import os
import random
import statistics
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
os.chdir(ROOT / "backend")  # Settings reads backend/.env

from app.core.config import Settings  # noqa: E402
from app.integrations.openai_provider import OpenAIProvider  # noqa: E402
from app.services import twins as T  # noqa: E402

JUDGE_EFFORT = "high"
JUDGE_VERSION = 3
JUDGE_PROMPT = """You are a strict TOEIC Reading item reviewer. Each item is a NEW practice question meant to test a
given grammar/vocabulary trap. Judge each item on its own, as a careful TOEIC teacher writing the answer key:
- option_valid: for each of the 4 options, true if it is correct in the blank by the standard below, false
  otherwise. If two options would both be accepted by that standard, mark both true (the item is then ambiguous).
- trap_match: true if at least 2 of the 3 wrong options are wrong because of the stated trap (see the trap
  description), rather than for an unrelated reason.
- natural: true if the sentence reads like a natural business/workplace sentence (no broken English, no nonsense).
- why_correct: true if the Vietnamese explanation is factually right about why the keyed option fits.
- note: at most 25 words, only when something is false or more than one option is true; else "".
""" + T.TOEIC_STANDARD + """
Return only the JSON, items in the same order."""
JUDGE_SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["items"],
    "properties": {"items": {"type": "array", "maxItems": 2, "items": {
        "type": "object", "additionalProperties": False,
        "required": ["option_valid", "trap_match", "natural", "why_correct", "note"],
        "properties": {
            "option_valid": {"type": "array", "minItems": 4, "maxItems": 4, "items": {"type": "boolean"}},
            "trap_match": {"type": "boolean"}, "natural": {"type": "boolean"}, "why_correct": {"type": "boolean"},
            "note": {"type": "string", "maxLength": 200},
        }}}},
}

call_tag: contextvars.ContextVar[str] = contextvars.ContextVar("call_tag", default="")
usage_log: list[dict] = []


async def capture_usage(response: httpx.Response) -> None:
    await response.aread()
    try:
        usage = response.json().get("usage") or {}
    except ValueError:
        usage = {}
    usage_log.append({"tag": call_tag.get(), "status": response.status_code,
                      "input": usage.get("input_tokens", 0), "output": usage.get("output_tokens", 0),
                      "reasoning": (usage.get("output_tokens_details") or {}).get("reasoning_tokens", 0)})


def screen_with_reasons(raw_twins, question: str, options: list[str]) -> list[tuple[dict, dict | None, str]]:
    """Same checks as twins.screen, but every raw twin keeps its outcome: (raw, shaped or None, reason)."""
    original = {T._tidy(o).lower() for o in options}
    out, kept = [], []
    for raw in raw_twins if isinstance(raw_twins, list) else []:
        twin = T.shape(raw)
        if twin is None:
            out.append((raw, None, "shape"))
        elif T.too_similar(twin["sentence"], question):
            out.append((raw, twin, "similar_to_original"))
        elif {o.lower() for o in twin["options"]} == original:
            out.append((raw, twin, "same_options"))
        elif any(T.too_similar(twin["sentence"], k["sentence"]) for k in kept):
            out.append((raw, twin, "similar_to_other_twin"))
        elif len(kept) == 2:
            out.append((raw, twin, "extra"))
        else:
            kept.append(twin)
            out.append((raw, twin, "screen_ok"))
    return out


# The first shipped gate, kept here as the baseline the current one is compared with.
V1_SOLVE_PROMPT = """You are a careful TOEIC Reading expert. For each question, choose the single option that correctly
fills the blank (_____). If no option fits, or more than one fits equally well, answer NONE.
Return only the JSON: answers in the same order as the questions."""
V1_SOLVE_SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["answers"],
    "properties": {"answers": {"type": "array", "maxItems": 2,
                               "items": {"type": "string", "enum": [*T.LETTERS, "NONE"]}}},
}


def blind_of(rows: list[dict]) -> dict:
    return {"questions": [{"sentence": r["twin"]["sentence"],
                           "options": dict(zip(T.LETTERS, r["twin"]["options"], strict=True))} for r in rows]}


async def run_seed(provider: OpenAIProvider, key: str, seed: dict) -> dict:
    rng = random.Random(seed["id"])
    source = {"part": seed["part"], "trap": seed["trap"], "trapDescription": T.TRAP_HINTS[seed["trap"]],
              "question": seed["question"], "options": dict(zip(T.LETTERS, seed["options"], strict=True)),
              "correctAnswer": seed["answer"], "whyWrong": ""}
    started = time.monotonic()
    call_tag.set(f"{seed['id']}:gen")
    written = await T._ask(provider, key, T._payload(provider, T.PROMPT, source, "trap_twins", T.SCHEMA, 1600),
                           "twins", None, None)
    rows = []
    for raw, twin, reason in screen_with_reasons(written.get("twins"), seed["question"], seed["options"]):
        rows.append({"raw": raw, "twin": T.shuffle(twin, rng) if twin else None, "screen": reason})
    for r in rows:
        r["passed"] = r["passed_v1"] = False
    # Production gate (v2, backend/app/services/twins.py): the old same-options rule is gone, so those twins go on.
    candidates = [r for r in rows if r["screen"] in ("screen_ok", "same_options")]
    if candidates:
        call_tag.set(f"{seed['id']}:check")
        checked = await T._ask(provider, key, T._payload(provider, T.SOLVE_PROMPT, blind_of(candidates), "trap_twins_check",
                                                        T.SOLVE_SCHEMA, 1200), "twins_check", None, None)
        items = checked.get("questions") if isinstance(checked.get("questions"), list) else []
        for i, r in enumerate(candidates):
            r["fits"] = items[i].get("fits") if i < len(items) and isinstance(items[i], dict) else None
            r["passed"] = i < len(items) and len(items) == len(candidates) and T.only_key_fits(items[i], r["twin"]["answer"])
    latency = time.monotonic() - started  # what a learner waits for: generation + production check

    # Baseline (v1, the first shipped gate): same-options rule + one blind answer that must equal the key.
    v1 = [r for r in rows if r["screen"] == "screen_ok"]
    if v1:
        call_tag.set(f"{seed['id']}:check_v1")
        solved = await T._ask(provider, key, T._payload(provider, V1_SOLVE_PROMPT, blind_of(v1), "trap_twins_check_v1",
                                                       V1_SOLVE_SCHEMA, 800), "twins_check", None, None)
        answers = solved.get("answers") if isinstance(solved.get("answers"), list) else []
        for i, r in enumerate(v1):
            r["solved_v1"] = answers[i] if i < len(answers) else None
            r["passed_v1"] = r["solved_v1"] == r["twin"]["answer"]

    await judge(provider, key, seed, rows)
    return {"id": seed["id"], "trap": seed["trap"], "part": seed["part"], "latency_s": round(latency, 2), "twins": rows}


async def judge(provider: OpenAIProvider, key: str, seed: dict, rows: list[dict]) -> None:
    """Grade every raw twin with a gradable shape; sets r["judge"] and r["correct"] in place."""
    for r in rows:
        r.pop("judge", None)
        r["correct"] = False
    gradable = [r for r in rows if r["twin"]]
    if gradable:
        items = [{"trap": seed["trap"], "trapDescription": T.TRAP_HINTS[seed["trap"]], "sentence": r["twin"]["sentence"],
                  "options": dict(zip(T.LETTERS, r["twin"]["options"], strict=True)), "keyedAnswer": r["twin"]["answer"],
                  "why": r["twin"]["why"]} for r in gradable]
        payload = T._payload(provider, JUDGE_PROMPT, {"items": items}, "twin_judge", JUDGE_SCHEMA, 4000)
        payload["reasoning"] = {"effort": JUDGE_EFFORT}
        call_tag.set(f"{seed['id']}:judge")
        judged = json.loads(await provider._respond(key, payload, 90, endpoint="twins_judge", cost=1))
        for r, j in zip(gradable, judged.get("items") or [], strict=False):
            valid = j["option_valid"]
            r["judge"] = j
            r["correct"] = (sum(valid) == 1 and valid[T.LETTERS.index(r["twin"]["answer"])]
                            and j["trap_match"] and j["natural"])


def pct(a: int, b: int) -> str:
    return f"{100 * a / b:.1f}% ({a}/{b})" if b else "n/a"


def wilson(a: int, b: int) -> str:
    if not b:
        return "n/a"
    z, p = 1.96, a / b
    centre = (p + z * z / (2 * b)) / (1 + z * z / b)
    half = z * ((p * (1 - p) / b + z * z / (4 * b * b)) ** 0.5) / (1 + z * z / b)
    return f"[{100 * (centre - half):.1f}%, {100 * (centre + half):.1f}%]"


def report(results_path: Path, usage_path: Path) -> str:
    seeds = [json.loads(line) for line in results_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    raw = [t for s in seeds for t in s["twins"]]
    wrong_all = sum(not t["correct"] for t in raw)
    correct_all = len(raw) - wrong_all
    lines = [f"Seeds: {len(seeds)}, raw twins: {len(raw)}",
             f"Z   correct without any gate : {pct(correct_all, len(raw))} 95% CI {wilson(correct_all, len(raw))}"]
    for label, field in (("Y   correct after gate (prod)", "passed"), ("Yv1 correct after old gate v1", "passed_v1")):
        kept = [t for t in raw if t.get(field)]
        dropped = [t for t in raw if not t.get(field)]
        good = sum(t["correct"] for t in kept)
        lines += [f"{label}: {pct(good, len(kept))} 95% CI {wilson(good, len(kept))}",
                  f"      kept {pct(len(kept), len(raw))}; cards with >=1 twin "
                  f"{pct(sum(any(t.get(field) for t in s['twins']) for s in seeds), len(seeds))}; "
                  f"caught {pct(sum(not t['correct'] for t in dropped), wrong_all)} of wrong twins; "
                  f"dropped {sum(t['correct'] for t in dropped)} correct ones"]
    reasons: dict[str, int] = {}
    for t in raw:
        if not t["passed"]:
            reason = t["screen"] if t["screen"] not in ("screen_ok", "same_options") else "check_not_only_key"
            reasons[reason] = reasons.get(reason, 0) + 1
    lines.append("    prod rejection reasons: " + (", ".join(f"{k} {v}" for k, v in sorted(reasons.items(), key=lambda kv: -kv[1])) or "none"))
    why_ok = [t["judge"]["why_correct"] for t in raw if t["passed"] and "judge" in t]
    lines.append(f"    'why' correct (delivered): {pct(sum(why_ok), len(why_ok))}")
    lat = sorted(s["latency_s"] for s in seeds)
    if lat:
        p95 = lat[min(len(lat) - 1, round(0.95 * (len(lat) - 1)))]
        lines.append(f"Latency per card (generate + prod check): p50 {statistics.median(lat):.1f}s, p95 {p95:.1f}s")
    if usage_path.exists():
        usage = [json.loads(line) for line in usage_path.read_text(encoding="utf-8").splitlines() if line.strip()]
        prod = [u for u in usage if u["tag"].endswith((":gen", ":check"))]
        if prod:
            lines.append(f"Production tokens per card: input {sum(u['input'] for u in prod) / len(seeds):.0f}, "
                         f"output {sum(u['output'] for u in prod) / len(seeds):.0f} "
                         f"(reasoning {sum(u['reasoning'] for u in prod) / len(seeds):.0f})")
        lines.append("All tokens this file (incl. judge and v1 baseline): input "
                     f"{sum(u['input'] for u in usage)}, output {sum(u['output'] for u in usage)}")
    by_trap: dict[str, list[int]] = {}
    for s in seeds:
        for t in s["twins"]:
            row = by_trap.setdefault(s["trap"], [0, 0, 0, 0])
            row[0] += 1; row[1] += t["correct"]; row[2] += t["passed"]; row[3] += t["passed"] and t["correct"]
    lines.append("\nPer trap (small samples, indicative only): raw | correct raw | delivered | correct delivered")
    for trap, (n, c, p, cp) in sorted(by_trap.items()):
        lines.append(f"  {trap:<22} {n:>3} | {c:>3} | {p:>3} | {cp:>3}")
    by_part: dict[int, list[int]] = {}
    for s in seeds:
        for t in s["twins"]:
            row = by_part.setdefault(s["part"], [0, 0, 0, 0])
            row[0] += 1; row[1] += t["correct"]; row[2] += t["passed"]; row[3] += t["passed"] and t["correct"]
    lines.append("Per part: raw | correct raw | delivered | correct delivered")
    for part, (n, c, p, cp) in sorted(by_part.items()):
        lines.append(f"  Part {part}  {n:>3} | {c:>3} | {p:>3} | {cp:>3}")
    return "\n".join(lines)

async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", choices=["dev", "test"], required=True)
    parser.add_argument("--report", action="store_true", help="only print the metrics of an existing run")
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--rejudge", action="store_true", help="grade the stored twins again (no new generation)")
    args = parser.parse_args()
    out_dir = HERE / "results"
    out_dir.mkdir(exist_ok=True)
    results_path, usage_path = out_dir / f"{args.split}.jsonl", out_dir / f"{args.split}-usage.jsonl"
    if args.report:
        print(report(results_path, usage_path))
        return

    if args.rejudge:
        await rejudge(results_path, usage_path, args.concurrency)
        print(report(results_path, usage_path))
        return

    seeds = [s for s in json.loads((HERE / "seeds.json").read_text(encoding="utf-8"))["seeds"] if s["split"] == args.split]
    done = set()
    if results_path.exists():
        done = {json.loads(line)["id"] for line in results_path.read_text(encoding="utf-8").splitlines() if line.strip()}
    todo = [s for s in seeds if s["id"] not in done]
    print(f"{args.split}: {len(seeds)} seeds, {len(done)} already done, {len(todo)} to run")
    if not todo:
        print(report(results_path, usage_path))
        return

    settings = Settings()
    key = settings.openai_api_key.get_secret_value().strip()
    if not key:
        sys.exit("No OPENAI_API_KEY in backend/.env")
    print(f"model {settings.openai_model}, generator effort low, judge effort {JUDGE_EFFORT}")
    gate = asyncio.Semaphore(args.concurrency)
    failed: list[str] = []
    async with httpx.AsyncClient(event_hooks={"response": [capture_usage]}) as client:
        provider = OpenAIProvider(settings, client)

        async def one(seed: dict) -> None:
            if failed:
                return
            async with gate:
                if failed:
                    return
                try:
                    result = await run_seed(provider, key, seed)
                except Exception as error:  # noqa: BLE001 - stop the paid run on any provider failure
                    failed.append(f"{seed['id']}: {type(error).__name__}: {str(error)[:200]}")
                    return
                with results_path.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(result, ensure_ascii=False) + "\n")
                print(f"  {seed['id']} {seed['trap']:<22} raw {len(result['twins'])} "
                      f"passed {sum(t['passed'] for t in result['twins'])} "
                      f"correct {sum(t['correct'] for t in result['twins'])}  {result['latency_s']}s", flush=True)

        await asyncio.gather(*(one(s) for s in todo))
    with usage_path.open("a", encoding="utf-8") as f:
        for u in usage_log:
            f.write(json.dumps(u) + "\n")
    if failed:
        print("STOPPED on provider failure (not retried):", *failed, sep="\n  ")
    print()
    print(report(results_path, usage_path))


async def rejudge(results_path: Path, usage_path: Path, concurrency: int) -> None:
    """Re-grade stored twins with the current judge; the previous file is kept as <name>.judge-old.jsonl."""
    stored = [json.loads(line) for line in results_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    results_path.replace(results_path.with_suffix(".judge-old.jsonl"))
    seeds = {s["id"]: s for s in json.loads((HERE / "seeds.json").read_text(encoding="utf-8"))["seeds"]}
    settings = Settings()
    key = settings.openai_api_key.get_secret_value().strip()
    gate = asyncio.Semaphore(concurrency)
    async with httpx.AsyncClient(event_hooks={"response": [capture_usage]}) as client:
        provider = OpenAIProvider(settings, client)

        async def one(result: dict) -> None:
            async with gate:
                await judge(provider, key, seeds[result["id"]], result["twins"])

        await asyncio.gather(*(one(r) for r in stored))
    with results_path.open("w", encoding="utf-8") as f:
        for result in stored:
            f.write(json.dumps(result, ensure_ascii=False) + "\n")
    with usage_path.open("a", encoding="utf-8") as f:
        for u in usage_log:
            f.write(json.dumps(u) + "\n")


if __name__ == "__main__":
    asyncio.run(main())
