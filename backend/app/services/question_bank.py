"""Anonymous bank of real questions the AI explained (for later model/prompt evaluation).

Stores the question, options, passage, Part, the printed key when given, the AI's own answer and which
model/prompt produced it. Never the account, the learner's choice or reason, or images.
"""
import hashlib
import re

from app.schemas.models import MistakeDraft
from app.services.toeic_prompt import OPENAI_TOEIC_PROMPT

PROMPT_VERSION = hashlib.sha256(OPENAI_TOEIC_PROMPT.encode()).hexdigest()[:12]
_LETTER = re.compile(r"^\s*\(([A-D])\)")


def _fold(text: str | None) -> str:
    return " ".join((text or "").split()).lower()


def question_key(part: int, question: str, options: list[str], context: str) -> str:
    raw = "\x1f".join([str(part), _fold(question), *(_fold(option) for option in options), _fold(context)])
    return hashlib.sha256(raw.encode()).hexdigest()


def _letter(answer: str | None) -> str:
    match = _LETTER.match(answer or "")
    return match[1] if match else ""


def bank_record(draft: MistakeDraft, *, source_answer: str | None, model: str, effort: str,
                endpoint: str, has_images: bool) -> dict | None:
    """The row to bank for one explained question, or None when there is nothing worth keeping."""
    # Only drafts with a separated question: the combined text of older paths can carry the learner's own notes.
    question = (draft.question or "").strip()
    if not question or not isinstance(draft.part, int):
        return None
    options = list(draft.options or [])[:4]
    context = draft.context or ""
    chosen = _letter(draft.correctAnswer)
    printed = (source_answer or "").strip().upper()[:1]
    if not printed and draft.answerSource == "PROVIDED":
        printed = chosen
    if printed not in ("A", "B", "C", "D"):
        printed = ""
    # PROVIDED keeps the printed key as correctAnswer; the AI's own pick is the doubt letter when it disagreed.
    ai_answer = "" if draft.answerSource == "MISSING" else (draft.answerDoubt or chosen)
    return {
        "question_key": question_key(draft.part, question, options, context),
        "part": draft.part, "question": question, "options": options, "context": context,
        "printed_answer": printed, "ai_answer": ai_answer, "answer_source": draft.answerSource,
        "answer_doubt": draft.answerDoubt or "", "model": model, "effort": effort,
        "prompt_version": PROMPT_VERSION, "endpoint": endpoint, "has_images": has_images,
    }
