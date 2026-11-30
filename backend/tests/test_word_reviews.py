import json

from app.schemas.models import Mistake

BASE = {
    "id": "m1", "part": 5, "category": "OTHER", "status": "NEEDS_REVIEW", "questionContext": "q", "userMistake": "",
    "correctAnswer": "", "tags": [], "createdAt": "2026-11-29T08:00:00+00:00",
}


def test_word_reviews_round_trip_and_stay_bounded():
    card = Mistake.model_validate_json(json.dumps({**BASE, "wordReviews": [
        {"word": "postpone", "stage": 2, "next": "2026-12-02", "reviews": 3},
        {"word": "board", "known": True},
    ]}))
    assert card.wordReviews[0].next.isoformat() == "2026-12-02"
    assert card.wordReviews[1].known and card.wordReviews[1].next is None
    dumped = card.model_dump(mode="json")
    assert dumped["wordReviews"][0] == {"word": "postpone", "stage": 2, "next": "2026-12-02", "known": False, "reviews": 3, "info": None}


def test_word_reviews_reject_unknown_fields_and_bad_stage():
    import pytest
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        Mistake.model_validate_json(json.dumps({**BASE, "wordReviews": [{"word": "x", "stage": 99}]}))
    with pytest.raises(ValidationError):
        Mistake.model_validate_json(json.dumps({**BASE, "wordReviews": [{"word": "x", "secret": 1}]}))
