import pytest

from hackjack_vision.detector import Box, Detection
from hackjack_vision.metrics import drift_free_share, iou, running_counts, score_frame, score_frames, shoe_drift

A = Box(0, 0, 10, 10)


def test_iou():
    assert iou(A, A) == 1
    assert iou(A, Box(20, 20, 30, 30)) == 0
    assert iou(A, Box(5, 0, 15, 10)) == pytest.approx(50 / 150)


def test_score_counts_hits_misses_and_wrong_labels():
    truth = [("AS", A), ("7H", Box(20, 0, 30, 10))]
    predicted = [
        Detection("AS", 0.9, Box(1, 0, 11, 10)),  # hit
        Detection("8H", 0.8, Box(20, 0, 30, 10)),  # right place, wrong card: false positive, and 7H is missed
        Detection("KD", 0.4, Box(50, 50, 60, 60)),  # nothing there
    ]
    s = score_frame(predicted, truth)
    assert (s.true_positives, s.false_positives, s.false_negatives) == (1, 2, 1)
    assert s.precision == pytest.approx(1 / 3)
    assert s.recall == pytest.approx(1 / 2)


def test_each_true_card_matches_once():
    s = score_frame([Detection("AS", 0.9, A), Detection("AS", 0.8, A)], [("AS", A)])
    assert (s.true_positives, s.false_positives) == (1, 1)


def test_scores_add_up_across_frames():
    s = score_frames([([Detection("AS", 0.9, A)], [("AS", A)]), ([], [("2C", A)])])
    assert (s.true_positives, s.false_negatives) == (1, 1)


def test_count_drift():
    assert running_counts(["2S", "KD", "5H"]) == [1, 0, 1]
    assert shoe_drift(["2S", "KD", "5H"], ["2S", "KD", "5H"]) == 0
    assert shoe_drift(["2S", "KD", "5H"], ["2S", "5H"]) == 1  # missed a ten: count reads one too high
    assert drift_free_share([(["2S"], ["2S"]), (["2S"], ["KD"]), (["7C"], [])]) == pytest.approx(2 / 3)
