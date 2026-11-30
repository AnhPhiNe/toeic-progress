"""Word card "Xem thêm" (design/previews/extras-v1): TOEIC paraphrases, word family and collocations written once by AI,
plus IPA from an open dictionary (never written by AI). Results are cached per process by word + meaning."""
import json
import re
from collections import OrderedDict

import httpx
from fastapi import HTTPException

from app.schemas.models import FamilyWord, WordInfo

DICTIONARY = "https://api.dictionaryapi.dev/api/v2/entries/en/"
CACHE_SIZE = 500
_cache: "OrderedDict[str, WordInfo]" = OrderedDict()

PROMPT = """Bạn soạn phần "Xem thêm" cho một thẻ từ vựng ôn thi TOEIC Listening & Reading, cho người Việt.
Đầu vào: từ/cụm tiếng Anh, nghĩa tiếng Việt trong câu, và câu gốc người học gặp trong đề.
Trả JSON đúng schema:
- base: dạng gốc để tra từ điển (động từ nguyên mẫu, danh từ số ít; cụm thì giữ nguyên cụm). Đã là dạng gốc thì lặp lại.
- synonyms: 0–3 từ/cụm mà đề TOEIC hay dùng để diễn đạt lại ĐÚNG nghĩa này trong câu (paraphrase), cùng từ loại,
  thông dụng trong tiếng Anh công sở. Không lặp lại chính từ đó, không đưa từ hiếm hay sai sắc thái. Không có thì [].
- family: 0–3 từ cùng họ hay gặp trong TOEIC (kể cả dạng gốc nếu khác từ đã cho), mỗi mục word, pos (n/v/adj/adv),
  meaning tiếng Việt ngắn (tối đa 6 chữ). Bỏ dạng hiếm. Cụm từ hoặc không có họ từ đáng học thì [].
- collocations: 0–3 cụm hay đi kèm trong TOEIC (business English), viết ngắn kiểu 'postpone a meeting',
  'be postponed until further notice'. Không bịa cụm hiếm. Không có thì [].
Chỉ trả kết quả, không giải thích."""

SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["base", "synonyms", "family", "collocations"],
    "properties": {
        "base": {"type": "string", "maxLength": 80},
        "synonyms": {"type": "array", "maxItems": 3, "items": {"type": "string", "maxLength": 40}},
        "family": {"type": "array", "maxItems": 3, "items": {
            "type": "object", "additionalProperties": False, "required": ["word", "pos", "meaning"],
            "properties": {"word": {"type": "string", "maxLength": 40}, "pos": {"type": "string", "enum": ["n", "v", "adj", "adv"]},
                           "meaning": {"type": "string", "maxLength": 60}}}},
        "collocations": {"type": "array", "maxItems": 3, "items": {"type": "string", "maxLength": 80}},
    },
}


def cache_key(word: str, meaning: str) -> str:
    return f"{word.strip().lower()}\0{meaning.strip().lower()}"


def clean(raw: dict, word: str, ipa: str) -> WordInfo:
    """Bound and tidy the model's output: no blanks, no repeats, never the word itself as its own synonym."""
    own = word.strip().lower()
    seen: set[str] = {own}

    def keep(items, limit: int, size: int) -> list[str]:
        out = []
        for item in items or []:
            text = re.sub(r"\s+", " ", str(item)).strip()[:size]
            if text and text.lower() not in seen:
                seen.add(text.lower())
                out.append(text)
            if len(out) == limit:
                break
        return out

    synonyms = keep(raw.get("synonyms"), 3, 40)
    family, family_seen = [], set()
    for item in raw.get("family") or []:
        text = re.sub(r"\s+", " ", str(item.get("word", ""))).strip()[:40]
        if text and text.lower() not in family_seen:
            family_seen.add(text.lower())
            pos = item.get("pos") if item.get("pos") in ("n", "v", "adj", "adv") else ""
            family.append(FamilyWord(word=text, pos=pos, meaning=str(item.get("meaning", "")).strip()[:60]))
        if len(family) == 3:
            break
    seen = set()
    collocations = keep(raw.get("collocations"), 3, 80)
    base = re.sub(r"\s+", " ", str(raw.get("base", ""))).strip()[:80]
    return WordInfo(ipa=ipa[:60], base=base if base.lower() != own else "", synonyms=synonyms, family=family, collocations=collocations)


def ipa_from_entries(entries) -> str:
    """The first IPA written in a dictionaryapi.dev answer (US or UK, whichever comes first), or ''."""
    if not isinstance(entries, list):
        return ""
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        texts = [entry.get("phonetic")] + [p.get("text") for p in entry.get("phonetics") or [] if isinstance(p, dict)]
        for text in texts:
            if isinstance(text, str) and re.fullmatch(r"/[^/\n]{1,50}/|\[[^\]\n]{1,50}\]", text.strip()):
                return text.strip()
    return ""


async def lookup_ipa(client: httpx.AsyncClient, word: str) -> str:
    """IPA of a single word from the open dictionary; '' for phrases, unknown words or any failure."""
    word = word.strip().lower()
    if not re.fullmatch(r"[a-z][a-z'-]{0,39}", word):
        return ""
    try:
        response = await client.get(DICTIONARY + word, timeout=6)
    except httpx.HTTPError:
        return ""
    if not response.is_success:
        return ""
    try:
        return ipa_from_entries(response.json())
    except ValueError:
        return ""


async def word_info(provider, client: httpx.AsyncClient, word: str, meaning: str, sentence: str, *,
                    owner_id: str | None = None, plan: str | None = None) -> WordInfo:
    key = cache_key(word, meaning)
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    api_key = provider.settings.openai_api_key.get_secret_value().strip()
    if not api_key:
        raise HTTPException(503, "AI chưa có key OpenAI được cấu hình.")
    payload = {
        "model": provider.settings.openai_model,
        "instructions": PROMPT,
        "input": [{"role": "user", "content": [{"type": "input_text", "text": json.dumps(
            {"word": word, "meaning": meaning, "sentence": sentence}, ensure_ascii=False)}]}],
        "reasoning": {"effort": "low"},
        "text": {"format": {"type": "json_schema", "name": "word_info", "strict": True, "schema": SCHEMA}},
        "max_output_tokens": 1200,
        "store": False,
        "service_tier": "default",
    }
    try:
        text = await provider._respond(api_key, payload, 40, endpoint="word_info", owner_id=owner_id, plan=plan, cost=1)
        raw = json.loads(text)
    except ValueError as error:
        raise HTTPException(503, "Sóc chưa soạn được phần này. Thử lại sau nhé.") from error
    ipa = await lookup_ipa(client, word)
    if not ipa and isinstance(raw, dict) and raw.get("base"):
        ipa = await lookup_ipa(client, str(raw["base"]))
    info = clean(raw if isinstance(raw, dict) else {}, word, ipa)
    _cache[key] = info
    while len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return info
