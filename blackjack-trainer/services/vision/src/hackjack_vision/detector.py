"""Detectors turn an image into card detections. The service only depends on the `Detector` protocol,
so the model can be swapped (Ultralytics YOLO, another library, or a fixed answer in tests)."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Protocol, Sequence

from PIL import Image

from .cards import CLASS_INDEX, LABELS


@dataclass(frozen=True)
class Box:
    """Bounding box in pixels: left, top, right, bottom."""

    x1: float
    y1: float
    x2: float
    y2: float

    @property
    def area(self) -> float:
        return max(0.0, self.x2 - self.x1) * max(0.0, self.y2 - self.y1)


@dataclass(frozen=True)
class Detection:
    label: str
    confidence: float
    box: Box

    def __post_init__(self) -> None:
        if self.label not in CLASS_INDEX:
            raise ValueError(f"unknown card label: {self.label!r}")

    def to_dict(self) -> dict:
        return asdict(self)


class Detector(Protocol):
    def detect(self, image: Image.Image) -> list[Detection]: ...


class FixedDetector:
    """Returns the same detections for every image. For tests and for wiring up clients."""

    def __init__(self, detections: Sequence[Detection] = ()) -> None:
        self.detections = list(detections)

    def detect(self, image: Image.Image) -> list[Detection]:
        return list(self.detections)


class UltralyticsDetector:
    """A YOLO model trained on the 52 card labels, loaded with Ultralytics.

    Needs the optional dependency: `pip install -e ".[yolo]"` (AGPL-3.0, installs PyTorch).
    The model's class names must be the labels in `cards.LABELS`.
    """

    def __init__(self, weights: str | Path, min_confidence: float = 0.5) -> None:
        try:
            from ultralytics import YOLO  # noqa: PLC0415 - optional dependency
        except ImportError as error:  # pragma: no cover - depends on the environment
            raise RuntimeError('Ultralytics is not installed: pip install -e ".[yolo]"') from error
        self.model = YOLO(str(weights))
        self.min_confidence = min_confidence

    def detect(self, image: Image.Image) -> list[Detection]:  # pragma: no cover - needs a trained model
        result = self.model.predict(image, verbose=False)[0]
        names = result.names
        out: list[Detection] = []
        for xyxy, conf, cls in zip(result.boxes.xyxy.tolist(), result.boxes.conf.tolist(), result.boxes.cls.tolist()):
            label = names[int(cls)]
            if conf >= self.min_confidence and label in CLASS_INDEX:
                out.append(Detection(label, float(conf), Box(*xyxy)))
        return out


__all__ = ["Box", "Detection", "Detector", "FixedDetector", "LABELS", "UltralyticsDetector"]
