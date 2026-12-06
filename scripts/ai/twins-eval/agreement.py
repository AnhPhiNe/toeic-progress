"""Agreement between the OpenAI judge (results/human-check-key.json) and a graded check sheet.

Usage: python scripts/ai/twins-eval/agreement.py human-check-prefilled.csv   (or the sheet a person graded)
A row counts only when ban_cham is Dung or Sai. Prints agreement, Cohen's kappa and every disagreement.
"""
import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main() -> None:
    sheet = HERE / (sys.argv[1] if len(sys.argv) > 1 else "human-check.csv")
    key = {row["so"]: row for row in json.loads((HERE / "results" / "human-check-key.json").read_text())}
    pairs, rows = [], {}
    with sheet.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            verdict = row["ban_cham (Dung/Sai)"].strip().lower()
            if verdict not in ("dung", "sai"):
                continue
            number = int(row["so"])
            rows[number] = row
            pairs.append((number, verdict == "dung", key[number]["judge_correct"]))
    if not pairs:
        sys.exit("No graded rows (fill ban_cham with Dung or Sai).")
    n = len(pairs)
    agree = sum(a == b for _, a, b in pairs)
    p_sheet = sum(a for _, a, _ in pairs) / n
    p_judge = sum(b for _, _, b in pairs) / n
    expected = p_sheet * p_judge + (1 - p_sheet) * (1 - p_judge)
    kappa = (agree / n - expected) / (1 - expected) if expected < 1 else float("nan")
    print(f"Graded rows: {n}")
    print(f"Sheet says correct: {sum(a for _, a, _ in pairs)}/{n}; judge says correct: {sum(b for _, _, b in pairs)}/{n}")
    print(f"Agreement: {agree}/{n} = {100 * agree / n:.1f}%  (Cohen's kappa {kappa:.2f})")
    for number, sheet_ok, judge_ok in pairs:
        if sheet_ok != judge_ok:
            row = rows[number]
            print(f"  #{number} sheet {'Dung' if sheet_ok else 'Sai'} vs judge {'Dung' if judge_ok else 'Sai'}: "
                  f"{row['cau'][:90]} | {row['A']} / {row['B']} / {row['C']} / {row['D']} -> {row['dap_an_AI']} | {row['ghi_chu']}")


if __name__ == "__main__":
    main()
