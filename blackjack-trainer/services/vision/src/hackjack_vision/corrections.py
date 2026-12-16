"""Phase 5: tap-to-correct records. When the player fixes a misread card, the correction is saved so it
can become training data. Records are appended as JSON lines."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

from .cards import CLASS_INDEX
from .detector import Box


@dataclass(frozen=True)
class Correction:
    frame: str
    """Image file of the frame the correction belongs to."""
    detected: str | None
    """What the model said, or None when it missed the card."""
    corrected: str
    box: Box

    def __post_init__(self) -> None:
        for label in (self.detected, self.corrected):
            if label is not None and label not in CLASS_INDEX:
                raise ValueError(f"unknown card label: {label!r}")


def append_corrections(path: str | Path, corrections: list[Correction]) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        for c in corrections:
            f.write(json.dumps(asdict(c)) + "\n")


def load_corrections(path: str | Path) -> list[Correction]:
    out = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if line.strip():
            raw = json.loads(line)
            out.append(Correction(raw["frame"], raw["detected"], raw["corrected"], Box(**raw["box"])))
    return out
