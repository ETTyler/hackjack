"""The detection service: detections for one image over HTTP, or for a stream of frames over a WebSocket.

Run it with `python -m hackjack_vision` (http://127.0.0.1:8000). Set HACKJACK_WEIGHTS to a trained YOLO
model to use Ultralytics; without it the service runs with no model and returns no detections.
"""

from __future__ import annotations

import io
import os

from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from PIL import Image, UnidentifiedImageError

from .cards import LABELS
from .detector import Detector, FixedDetector, UltralyticsDetector


def default_detector() -> Detector:
    weights = os.environ.get("HACKJACK_WEIGHTS")
    return UltralyticsDetector(weights) if weights else FixedDetector()


def decode(data: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError) as error:
        raise ValueError("not an image") from error
    return image.convert("RGB")


def create_app(detector: Detector | None = None) -> FastAPI:
    detector = detector or default_detector()
    app = FastAPI(title="HackJack vision", version="0.1.0")

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "detector": type(detector).__name__, "labels": len(LABELS)}

    @app.post("/detect")
    async def detect(image: UploadFile = File(...)) -> dict:
        try:
            frame = decode(await image.read())
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        return {"detections": [d.to_dict() for d in detector.detect(frame)]}

    @app.websocket("/stream")
    async def stream(socket: WebSocket) -> None:
        """Each binary message is one frame (PNG or JPEG); each reply is that frame's detections."""
        await socket.accept()
        frame_number = 0
        try:
            while True:
                data = await socket.receive_bytes()
                frame_number += 1
                try:
                    frame = decode(data)
                except ValueError as error:
                    await socket.send_json({"frame": frame_number, "error": str(error)})
                    continue
                detections = [d.to_dict() for d in detector.detect(frame)]
                await socket.send_json({"frame": frame_number, "detections": detections})
        except WebSocketDisconnect:
            return

    return app
