# services/vision

Card recognition for the trainer (phase 4 onwards): a FastAPI service that returns card detections for one
image over HTTP or for a stream of frames over a WebSocket, plus dataset tools and accuracy metrics.

## Setup

Python 3.12 or newer.

```bash
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"
.venv/Scripts/python -m pytest
.venv/Scripts/python -m hackjack_vision        # http://127.0.0.1:8000/health
```

Without a model the service runs and returns no detections. To use a trained YOLO model, install the optional
extra and point `HACKJACK_WEIGHTS` at the weights file:

```bash
.venv/Scripts/python -m pip install -e ".[yolo]"   # Ultralytics: AGPL-3.0, installs PyTorch (~2 GB)
```

## Endpoints

- `GET /health` detector in use and number of labels.
- `POST /detect` multipart `image` field, returns `{"detections": [{label, confidence, box}]}`.
- `WS /stream` send each frame as binary PNG or JPEG; each reply is `{"frame": n, "detections": [...]}`, or `{"frame": n, "error": ...}`.

## Modules

| Module | What it does |
|---|---|
| `cards.py` | The 52 labels (`AS`, `TD`, …), class indexes and Hi-Lo tags, matching the TypeScript engine |
| `detector.py` | The `Detector` interface, a fixed detector for tests, and the optional Ultralytics detector |
| `app.py` | The FastAPI service |
| `dataset.py` | Reads the capture manifest and exports YOLO training data (`images/`, `labels/`, `data.yaml`) |
| `metrics.py` | Precision and recall by box overlap, and count drift per shoe |
| `tracking.py` | Phase 5 skeleton: the card tracker interface |
| `corrections.py` | Phase 5: tap-to-correct records saved as JSON lines |

## Synthetic frames

The practice table labels every face-up card with its engine label. With the web app running (`npm run web`),
`npm run capture -- --rounds 50` from `blackjack-trainer/` plays rounds in Edge and writes frames plus
`manifest.json` to `services/vision/data/synthetic/` (ignored by git). Then:

```python
from hackjack_vision.dataset import load_manifest, export_yolo
export_yolo(load_manifest("data/synthetic/manifest.json"), "data/yolo")
```
