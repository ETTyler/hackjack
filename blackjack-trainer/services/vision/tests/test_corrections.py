import pytest

from hackjack_vision.corrections import Correction, append_corrections, load_corrections
from hackjack_vision.detector import Box


def test_corrections_round_trip(tmp_path):
    path = tmp_path / "corrections.jsonl"
    c = [Correction("frame-1.png", "8H", "3H", Box(1, 2, 3, 4)), Correction("frame-2.png", None, "KS", Box(5, 6, 7, 8))]
    append_corrections(path, c[:1])
    append_corrections(path, c[1:])
    assert load_corrections(path) == c


def test_corrections_reject_unknown_labels():
    with pytest.raises(ValueError):
        Correction("f.png", None, "ZZ", Box(0, 0, 1, 1))
