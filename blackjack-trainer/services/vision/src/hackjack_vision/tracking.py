"""Phase 5 skeleton: turning per-frame detections into card events.

A camera sees the same card in many frames, and briefly loses or misreads cards. The tracker's job is to
report each physical card exactly once, when it has been seen reliably, so the running count never counts
a card twice or misses one. Planned approach: match detections across frames by box overlap, confirm a card
after it is seen with the same label in several consecutive frames, and treat a card as gone when it leaves.
"""

from __future__ import annotations

from typing import Protocol, Sequence

from .detector import Detection


class CardTracker(Protocol):
    def update(self, detections: Sequence[Detection]) -> list[str]:
        """Feed one frame's detections; return labels of cards confirmed as new in this frame."""
        ...

    def reset(self) -> None:
        """Start a new round or shoe."""
        ...
