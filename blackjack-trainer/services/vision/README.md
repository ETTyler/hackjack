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

## Training data: start from public datasets

Screenshots of the web table are too clean to teach a model to read a camera: one card design, perfect light,
no angle or blur. Labelled photos of real cards already exist, so training starts from those rather than from
hand-made data.

**1. Start from a public dataset**

The main candidate is Augmented Startups' [Playing Cards](https://universe.roboflow.com/augmented-startups/playing-cards-ow27d)
on Roboflow Universe: public domain, 10,100 images, the 52 cards as classes, exportable in YOLO format.
Its images are real card photos composited onto varied backgrounds, fanned and overlapping.

- Its boxes cover each card's **corner index** (rank and suit in the corner), not the whole card. That suits
  blackjack: in a fanned hand the corners stay visible, so a corner model reads overlapping cards. One card can
  be seen twice, once per corner; the tracker (phase 5) merges them.
- Its class names write tens as `10` (`10C`); ours use `T` (`TC`). Map them when importing.
- Downloading needs a free Roboflow account (yours), then export the latest version as YOLOv8.
- Other public sets exist with different licences (some CC BY 4.0, which needs attribution, or CC BY-NC 4.0,
  which bars commercial use). Check the licence on each page before mixing one in.

**2. Test on your own setup** (small, and it can't be skipped)

A model can score near-perfect on its own dataset and still miss on your deck, mat and lighting. Record a
couple of shoes dealt under the camera, pick 100–200 frames, and label the corners by hand (any tool that
exports YOLO format). These frames are never trained on: they are the honest test.

**3. Add your own cards only if needed**

If the model struggles on your deck, fine-tune it with a few hundred frames of your own cards. Phase 5's
tap-to-correct produces exactly that as you play: every fixed misread becomes a labelled example.

**4. Train and measure**

Train a small YOLO model on the dataset, then report precision and recall on your validation frames with
`hackjack_vision.metrics`.

## Test harness: engine-labelled table frames

The practice table labels every face-up card with its engine label, so its screenshots come with exact answers.
They are not training data; they test everything downstream of the model (the stream, the tracker, count
drift) where the truth is known. To match a corner-index model they will need corner boxes too: today they
box whole cards. With the web app running (`npm run web`), `npm run capture -- --rounds 50`
from `blackjack-trainer/` plays rounds in Edge and writes frames plus `manifest.json` to
`services/vision/data/synthetic/` (ignored by git). The manifest format:

```python
from hackjack_vision.dataset import load_manifest, export_yolo
export_yolo(load_manifest("data/synthetic/manifest.json"), "data/yolo")
```
