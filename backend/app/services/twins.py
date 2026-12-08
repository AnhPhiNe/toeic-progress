"""Trap twins ("câu tương tự theo bẫy"): two NEW Part 5-style questions that test the same trap as a saved mistake.

TOEIC never repeats a question, but it repeats traps. One call writes two twins; a second, blind call marks every
option that fits (sentence + options only) and a twin is kept only when exactly its keyed option fits. Twins that break
the shape rules or stay too close to the original are dropped before that. Not charged as a Sóc use: the route bounds it by
the per-account AI minute limit and the provider budget, like the word card "Xem thêm".
"""
import json
import random
import re
from collections import OrderedDict

from fastapi import HTTPException

from app.integrations import ai_trace
from app.schemas.models import TRAP_CODES

LETTERS = ("A", "B", "C", "D")
BLANK = "_____"
SENTENCE_MAX = 300
OPTION_MAX = 80
WHY_MAX = 300
# Overlap of content words (Jaccard) at or above this is a paraphrase, not a new question.
SIMILAR = 0.5
# A same-trap twin makes no sense for these: "other" has no shared trap, and a sentence-insert needs a passage.
# The two lead-in traps are off until they pass the eval: on the 2026-12-06 test set only 16/24 of their twins were
# correct (the blank sentence gave the answer away, or two options fitted), against 96% for Part 5 (docs/TWINS_EVAL.md).
NO_TWIN_TRAPS = ("OTHER", "SENTENCE_INSERT", "CONTEXT_TENSE", "REFERENCE")
TWIN_TRAPS = tuple(code for code in TRAP_CODES if code not in NO_TWIN_TRAPS)
CACHE_SIZE = 500
_cache: "OrderedDict[str, list[dict]]" = OrderedDict()

# How the four options of a twin must embody each trap (the distractors are the point of a twin).
TRAP_HINTS = {
    "WORD_FORM": "4 forms of ONE word family (noun / verb / adjective / adverb); the blank's position decides the form.",
    "VERB_TENSE": "4 tenses of ONE verb; a time expression in the sentence decides the tense.",
    "VOICE": "active and passive forms of ONE verb; whether the subject does or receives the action decides.",
    "VERB_FORM": "to-infinitive / -ing / past participle / base form of ONE verb; the word before the blank decides.",
    "AGREEMENT": "singular and plural verb forms; the real subject (often separated from the verb) decides.",
    "PRONOUN": "subject / object / possessive / reflexive forms of ONE pronoun; the blank's role decides.",
    "RELATIVE": "who / whom / whose / which / that / where style options; the antecedent and the clause decide.",
    "CONJ_VS_PREP": "a conjunction and a preposition with the same meaning (e.g. although / despite) plus two others; "
                    "a clause or a noun phrase after the blank decides.",
    "LINKER_MEANING": "4 linking words of the same type with different logic (contrast, result, addition, time); "
                      "the meaning relation between the two ideas decides.",
    "PREPOSITION": "4 prepositions of time or place (by / until / on / in / at / within ...); the phrase decides.",
    "COMPARISON": "positive / comparative / superlative forms of ONE adjective or adverb; 'than', 'the', 'most' decide.",
    "QUANTIFIER": "4 quantifiers or determiners (each / every / all / few / little / other / another ...); "
                  "countable vs uncountable and singular vs plural decide.",
    "PAIRED_PARALLEL": "the partner word of a paired conjunction (both...and, either...or, neither...nor, not only..."
                       "but also) or a parallel form; the first half in the sentence decides.",
    "CONDITIONAL_INVERSION": "conditional, inverted (Should / Had / Were) or subjunctive forms; the clause structure "
                             "decides.",
    "WORD_MEANING": "4 words of the SAME part of speech with different meanings; only one fits the context.",
    "COLLOCATION": "4 words or prepositions where only one forms the fixed business collocation "
                   "(comply with, in charge of, take part in ...).",
    "LOOKALIKE": "4 words that look or sound alike but differ in meaning or use (rise / raise, affect / effect ...).",
    "CONTEXT_TENSE": "4 tenses of ONE verb; write a short lead-in sentence BEFORE the sentence with the blank, and "
                     "only that lead-in decides the tense.",
    "REFERENCE": "4 reference words (this / these / such / it / they ...); write a short lead-in sentence BEFORE the "
                 "sentence with the blank, and what it mentions decides.",
}

# One definition of "correct", shared word for word by the writer, the check and the eval judge.
TOEIC_STANDARD = """An option is CORRECT only if the official TOEIC answer key would accept it: formal written English
in a business / workplace setting, judged on grammar (word form, tense, verb form, agreement, pronoun, clause
structure), vocabulary (word meaning, fixed collocations) and meaning in context (logic of the sentence and of any
lead-in sentence). Spoken or casual usage, regional or dialect usage, and strained readings that need extra context
do NOT make an option correct. The wrong options must be clearly wrong by this standard."""

PROMPT = """You write TOEIC Reading practice items for Vietnamese learners.
Input: one Part 5/6 question the learner got wrong (sentence with a blank, 4 options, correct letter), its trap code,
the trap description and, if given, a short Vietnamese note on why it was wrong.
Write exactly 2 NEW questions ("twins") that test the SAME trap, so the learner meets the same trap in new clothes.
Rules for each twin:
- sentence: one natural English sentence in a business / workplace context, at most 250 characters, with exactly one
  blank written as _____ (5 underscores). If the trap description asks for a lead-in sentence, write it first (still
  at most 250 characters in total). NEW content: a different topic, different nouns and verbs and a different
  structure from the original; never a paraphrase of it. The two twins differ from each other too.
- options: 4 short options (at most 4 words each), all different. The 3 wrong options must embody the SAME trap as
  the original question (see the trap description), not random words. Exactly one option is correct by the standard
  below; the other three must be clearly wrong in this sentence by that standard.
- answer: the letter (A-D) of the correct option in your options list.
- why: Vietnamese, 1-2 short sentences (at most 200 characters): name the trap in plain words and say why the right
  option fits. Quote the right option itself; never refer to it by its letter.
""" + TOEIC_STANDARD + """
Return only the JSON."""

# The check marks EVERY option that fits, not one answer: a single blind answer cannot say that two options fit, so it
# can pass an ambiguous item (measured in scripts/ai/twins-eval, docs/TWINS_EVAL.md).
SOLVE_PROMPT = """You are a careful TOEIC Reading expert checking new practice questions before learners see them.
For each question, mark each of the 4 options: true if it is correct in the blank (_____) by the standard below,
false otherwise. If two options would both be accepted by that standard, mark both true.
""" + TOEIC_STANDARD + """
Return only the JSON, questions in the same order."""

SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["twins"],
    "properties": {"twins": {"type": "array", "maxItems": 2, "items": {
        "type": "object", "additionalProperties": False, "required": ["sentence", "options", "answer", "why"],
        "properties": {
            "sentence": {"type": "string", "maxLength": SENTENCE_MAX},
            "options": {"type": "array", "minItems": 4, "maxItems": 4, "items": {"type": "string", "maxLength": OPTION_MAX}},
            "answer": {"type": "string", "enum": list(LETTERS)},
            "why": {"type": "string", "maxLength": WHY_MAX},
        }}}},
}

SOLVE_SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["questions"],
    "properties": {"questions": {"type": "array", "maxItems": 2, "items": {
        "type": "object", "additionalProperties": False, "required": ["fits"],
        "properties": {"fits": {"type": "array", "minItems": 4, "maxItems": 4, "items": {"type": "boolean"}}}}}},
}

STOPWORDS = frozenset(
    "the a an and or but of to in on at by for with from as is are was were be been being has have had will would "
    "shall should can could may might must do does did this that these those it its their our your his her they we "
    "you he she all any each every not no".split()
)
LETTER_REFERENCE = re.compile(r"\(\s*[A-D]\s*\)|\b(?:đáp án|phương án|chọn|câu|option|answer)\s+[A-D]\b", re.IGNORECASE)


def cache_key(owner_id: str | None, card_id: str, trap: str, question: str, options: list[str]) -> str:
    return "\0".join([owner_id or "", card_id, trap, question, *options])


def cached(key: str) -> list[dict] | None:
    if key not in _cache:
        return None
    _cache.move_to_end(key)
    return [dict(twin) for twin in _cache[key]]


def _tidy(value) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def content_words(text: str) -> set[str]:
    return {word for word in re.findall(r"[a-z0-9']+", text.lower().replace("_", " "))
            if len(word) > 2 and word not in STOPWORDS}


def too_similar(a: str, b: str) -> bool:
    """Content-word Jaccard overlap at or above SIMILAR: a paraphrase of the same sentence, not a new question."""
    left, right = content_words(a), content_words(b)
    if not left or not right:
        return False
    return len(left & right) / len(left | right) >= SIMILAR


def shape(raw) -> dict | None:
    """One twin in its final shape (blank normalized, text bounded), or None if it breaks a shape rule."""
    if not isinstance(raw, dict):
        return None
    sentence = re.sub(r"_{3,}", BLANK, _tidy(raw.get("sentence")))
    options = [_tidy(option) for option in raw.get("options") or []] if isinstance(raw.get("options"), list) else []
    answer, why = raw.get("answer"), _tidy(raw.get("why"))
    if not sentence or len(sentence) > SENTENCE_MAX or sentence.count(BLANK) != 1 or "_" in sentence.replace(BLANK, ""):
        return None
    if len(options) != 4 or any(not option or len(option) > OPTION_MAX or "_" in option for option in options):
        return None
    if len({option.lower() for option in options}) != 4:
        return None
    if answer not in LETTERS or not why or len(why) > WHY_MAX or LETTER_REFERENCE.search(why):
        return None
    return {"sentence": sentence, "options": options, "answer": answer, "why": why}


def shuffle(twin: dict, rng: random.Random) -> dict:
    """Place the right option at a random letter, so answers do not cluster where the model likes to put them."""
    right = twin["options"][LETTERS.index(twin["answer"])]
    options = twin["options"][:]
    rng.shuffle(options)
    return {**twin, "options": options, "answer": LETTERS[options.index(right)]}


def screen(raw_twins, question: str, options: list[str]) -> list[dict]:
    """The twins that pass every local check: shape, not a paraphrase of the original or of each other. Reusing the
    original's option set is fine (closed-class traps such as pronouns or prepositions have few natural sets)."""
    kept: list[dict] = []
    for raw in raw_twins if isinstance(raw_twins, list) else []:
        twin = shape(raw)
        if twin is None or too_similar(twin["sentence"], question):
            continue
        if any(too_similar(twin["sentence"], other["sentence"]) for other in kept):
            continue
        kept.append(twin)
        if len(kept) == 2:
            break
    return kept


def _payload(provider, instructions: str, source: dict, name: str, schema: dict, max_tokens: int) -> dict:
    effort = getattr(provider.settings, "openai_twins_effort", "low")
    return {
        "model": provider.settings.openai_model,
        "instructions": instructions,
        "input": [{"role": "user", "content": [{"type": "input_text", "text": json.dumps(source, ensure_ascii=False)}]}],
        "reasoning": {"effort": effort},
        "text": {"format": {"type": "json_schema", "name": name, "strict": True, "schema": schema}},
        # Reasoning tokens count toward the cap: above low, Luna thinks ~1,000 tokens before writing (2026-12-08 test).
        "max_output_tokens": max_tokens if effort == "low" else max_tokens * 5 // 2,
        "store": False,
        "service_tier": "default",
    }


def only_key_fits(item, answer: str) -> bool:
    """Keep a twin only when the check finds exactly one fitting option and it is the keyed one."""
    fits = item.get("fits") if isinstance(item, dict) else None
    if not isinstance(fits, list) or len(fits) != 4 or not all(isinstance(fit, bool) for fit in fits):
        return False
    return sum(fits) == 1 and fits[LETTERS.index(answer)]


async def _ask(provider, api_key: str, payload: dict, endpoint: str, owner_id, plan, part=None) -> dict:
    try:
        with ai_trace.tag_parts(part):
            raw = json.loads(await provider._respond(api_key, payload, 40, endpoint=endpoint, owner_id=owner_id,
                                                     plan=plan, cost=1))
    except ValueError as error:
        raise HTTPException(503, "Sóc chưa soạn được câu tương tự. Thử lại sau nhé.") from error
    return raw if isinstance(raw, dict) else {}


async def make_twins(provider, *, card_id: str, part: int, trap: str, question: str, options: list[str],
                     correct: str, verdict: str = "", owner_id: str | None = None, plan: str | None = None,
                     rng: random.Random | None = None) -> list[dict]:
    """Up to two verified twins for one saved Part 5/6 mistake (cached per process by account + card + question)."""
    key = cache_key(owner_id, card_id, trap, question, options)
    if (hit := cached(key)) is not None:
        return hit
    api_key = provider.settings.openai_api_key.get_secret_value().strip()
    if not api_key:
        raise HTTPException(503, "AI chưa có key OpenAI được cấu hình.")
    source = {"part": part, "trap": trap, "trapDescription": TRAP_HINTS[trap], "question": question,
              "options": dict(zip(LETTERS, options, strict=True)), "correctAnswer": correct, "whyWrong": verdict}
    written = await _ask(provider, api_key, _payload(provider, PROMPT, source, "trap_twins", SCHEMA, 1600),
                         "twins", owner_id, plan, part)
    rng = rng or random.Random()
    candidates = [shuffle(twin, rng) for twin in screen(written.get("twins"), question, options)]
    if not candidates:
        return []
    blind = {"questions": [{"sentence": twin["sentence"], "options": dict(zip(LETTERS, twin["options"], strict=True))}
                           for twin in candidates]}
    solved = await _ask(provider, api_key, _payload(provider, SOLVE_PROMPT, blind, "trap_twins_check", SOLVE_SCHEMA, 1200),
                        "twins_check", owner_id, plan, part)
    checked = solved.get("questions")
    if not isinstance(checked, list) or len(checked) != len(candidates):
        return []
    twins = [twin for twin, item in zip(candidates, checked, strict=True) if only_key_fits(item, twin["answer"])]
    if twins:
        _cache[key] = [dict(twin) for twin in twins]
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return twins
