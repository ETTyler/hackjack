import pytest

from hackjack_vision.cards import CLASS_INDEX, LABELS, hi_lo_tag


def test_52_unique_labels_matching_the_engine_ranks_and_suits():
    assert len(LABELS) == 52 == len(set(LABELS))
    assert {"AS", "TD", "7H", "KC"} <= set(LABELS)
    assert CLASS_INDEX[LABELS[13]] == 13


def test_hi_lo_tags_balance_over_a_deck():
    assert sum(hi_lo_tag(label) for label in LABELS) == 0
    assert (hi_lo_tag("2S"), hi_lo_tag("6H"), hi_lo_tag("8D"), hi_lo_tag("KC"), hi_lo_tag("AS")) == (1, 1, 0, -1, -1)


def test_unknown_labels_are_rejected():
    with pytest.raises(ValueError):
        hi_lo_tag("1S")
