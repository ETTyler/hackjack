import io

from fastapi.testclient import TestClient
from PIL import Image

from hackjack_vision.app import create_app
from hackjack_vision.detector import Box, Detection, FixedDetector

DETECTIONS = [Detection("AS", 0.97, Box(10, 20, 50, 80))]


def png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), "green").save(buf, format="PNG")
    return buf.getvalue()


def client() -> TestClient:
    return TestClient(create_app(FixedDetector(DETECTIONS)))


def test_health():
    assert client().get("/health").json() == {"status": "ok", "detector": "FixedDetector", "labels": 52}


def test_detect_returns_detections():
    res = client().post("/detect", files={"image": ("frame.png", png(), "image/png")})
    assert res.status_code == 200
    assert res.json()["detections"][0]["label"] == "AS"


def test_detect_rejects_non_images():
    res = client().post("/detect", files={"image": ("frame.png", b"not an image", "image/png")})
    assert res.status_code == 400


def test_stream_answers_each_frame():
    with client().websocket_connect("/stream") as ws:
        ws.send_bytes(png())
        first = ws.receive_json()
        ws.send_bytes(b"junk")
        second = ws.receive_json()
    assert first["frame"] == 1 and first["detections"][0]["box"] == {"x1": 10, "y1": 20, "x2": 50, "y2": 80}
    assert second == {"frame": 2, "error": "not an image"}
