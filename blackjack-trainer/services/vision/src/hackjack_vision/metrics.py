"""Accuracy metrics for phase 4: detection precision and recall, and count drift.

Count drift is what matters for counting: the running count from detected cards minus the true running
count. A shoe is drift-free when the two agree at the end; the phase 5 target is drift-free in 95% of shoes.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Sequence

from .cards import hi_lo_tag
from .detector import Box, Detection


def iou(a: Box, b: Box) -> float:
    """Intersection over union of two boxes, 0 to 1."""
    w = min(a.x2, b.x2) - max(a.x1, b.x1)
    h = min(a.y2, b.y2) - max(a.y1, b.y1)
    inter = max(0.0, w) * max(0.0, h)
    union = a.area + b.area - inter
    return inter / union if union > 0 else 0.0


@dataclass
class Score:
    true_positives: int = 0
    false_positives: int = 0
    false_negatives: int = 0

    @property
    def precision(self) -> float:
        found = self.true_positives + self.false_positives
        return self.true_positives / found if found else 1.0

    @property
    def recall(self) -> float:
        actual = self.true_positives + self.false_negatives
        return self.true_positives / actual if actual else 1.0

    def __add__(self, other: Score) -> Score:
        return Score(
            self.true_positives + other.true_positives,
            self.false_positives + other.false_positives,
            self.false_negatives + other.false_negatives,
        )


def score_frame(predicted: Sequence[Detection], truth: Sequence[tuple[str, Box]], min_iou: float = 0.5) -> Score:
    """Match predictions to true cards, most confident first. A match needs the same label and IoU >= min_iou."""
    unmatched = list(truth)
    score = Score()
    for det in sorted(predicted, key=lambda d: d.confidence, reverse=True):
        best, best_iou = None, min_iou
        for i, (label, box) in enumerate(unmatched):
            overlap = iou(det.box, box)
            if label == det.label and overlap >= best_iou:
                best, best_iou = i, overlap
        if best is None:
            score.false_positives += 1
        else:
            unmatched.pop(best)
            score.true_positives += 1
    score.false_negatives += len(unmatched)
    return score


def score_frames(frames: Iterable[tuple[Sequence[Detection], Sequence[tuple[str, Box]]]], min_iou: float = 0.5) -> Score:
    total = Score()
    for predicted, truth in frames:
        total = total + score_frame(predicted, truth, min_iou)
    return total


def running_counts(cards: Iterable[str]) -> list[int]:
    """Hi-Lo running count after each card."""
    out, rc = [], 0
    for label in cards:
        rc += hi_lo_tag(label)
        out.append(rc)
    return out


def shoe_drift(true_cards: Sequence[str], seen_cards: Sequence[str]) -> int:
    """Running count from the cards the vision pipeline saw, minus the true running count, at the end of a shoe."""
    return sum(hi_lo_tag(c) for c in seen_cards) - sum(hi_lo_tag(c) for c in true_cards)


def drift_free_share(shoes: Iterable[tuple[Sequence[str], Sequence[str]]]) -> float:
    """Share of shoes, 0 to 1, whose final running count matched the truth."""
    results = [shoe_drift(true, seen) == 0 for true, seen in shoes]
    return sum(results) / len(results) if results else 1.0
