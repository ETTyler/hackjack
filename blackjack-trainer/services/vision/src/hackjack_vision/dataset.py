"""Labelled frames: the manifest written by the practice-table capture script, and export to YOLO format.

A manifest is a JSON list of frames:
  {"image": "frame-00001.png", "width": 900, "height": 560, "cards": [{"label": "AS", "box": [x1, y1, x2, y2]}]}
Image paths are relative to the manifest's folder; boxes are in pixels.
"""

from __future__ import annotations

import json
import shutil
from dataclasses import dataclass
from pathlib import Path

from .cards import CLASS_INDEX, LABELS
from .detector import Box


@dataclass(frozen=True)
class LabelledFrame:
    image: Path
    width: int
    height: int
    cards: tuple[tuple[str, Box], ...]


def load_manifest(path: str | Path) -> list[LabelledFrame]:
    path = Path(path)
    frames = []
    for raw in json.loads(path.read_text(encoding="utf-8")):
        cards = []
        for card in raw["cards"]:
            if card["label"] not in CLASS_INDEX:
                raise ValueError(f"unknown card label {card['label']!r} in {raw['image']}")
            cards.append((card["label"], Box(*card["box"])))
        frames.append(LabelledFrame(path.parent / raw["image"], int(raw["width"]), int(raw["height"]), tuple(cards)))
    return frames


def yolo_lines(frame: LabelledFrame) -> list[str]:
    """One line per card: class index, then centre x, centre y, width, height as fractions of the image."""
    lines = []
    for label, box in frame.cards:
        cx = (box.x1 + box.x2) / 2 / frame.width
        cy = (box.y1 + box.y2) / 2 / frame.height
        w = (box.x2 - box.x1) / frame.width
        h = (box.y2 - box.y1) / frame.height
        lines.append(f"{CLASS_INDEX[label]} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}")
    return lines


def export_yolo(frames: list[LabelledFrame], out_dir: str | Path, split: str = "train") -> Path:
    """Copy images and write YOLO label files under out_dir/{images,labels}/split, plus data.yaml."""
    out = Path(out_dir)
    images, labels = out / "images" / split, out / "labels" / split
    images.mkdir(parents=True, exist_ok=True)
    labels.mkdir(parents=True, exist_ok=True)
    for frame in frames:
        shutil.copy2(frame.image, images / frame.image.name)
        (labels / f"{frame.image.stem}.txt").write_text("\n".join(yolo_lines(frame)) + "\n", encoding="utf-8")
    names = "\n".join(f"  {i}: {label}" for i, label in enumerate(LABELS))
    data_yaml = out / "data.yaml"
    data_yaml.write_text(f"path: {out.resolve().as_posix()}\ntrain: images/train\nval: images/val\nnames:\n{names}\n", encoding="utf-8")
    return data_yaml
