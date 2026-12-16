"""Card labels shared by the detector, the dataset tools and the metrics.

A label is rank + suit, e.g. "AS", "TD", "7H". Ranks and suits match the TypeScript engine
(`packages/engine/src/cards.ts`), upper-cased, so labels exported from the practice table match.
"""

RANKS = ("A", "2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K")
SUITS = ("C", "D", "H", "S")

#: Every card label, in a fixed order: the class index of a label is its position here.
LABELS: tuple[str, ...] = tuple(f"{rank}{suit}" for suit in SUITS for rank in RANKS)
CLASS_INDEX: dict[str, int] = {label: i for i, label in enumerate(LABELS)}


def rank_of(label: str) -> str:
    if label not in CLASS_INDEX:
        raise ValueError(f"unknown card label: {label!r}")
    return label[0]


def hi_lo_tag(label: str) -> int:
    """Hi-Lo value of a card: +1 for 2-6, 0 for 7-9, -1 for tens and aces."""
    rank = rank_of(label)
    if rank in "23456":
        return 1
    if rank in "789":
        return 0
    return -1
