import json

from PIL import Image

from hackjack_vision.dataset import export_yolo, load_manifest, yolo_lines


def write_frame(tmp_path):
    Image.new("RGB", (200, 100), "green").save(tmp_path / "frame-00001.png")
    manifest = [{"image": "frame-00001.png", "width": 200, "height": 100, "cards": [{"label": "AC", "box": [10, 20, 50, 80]}]}]
    (tmp_path / "manifest.json").write_text(json.dumps(manifest))
    return tmp_path / "manifest.json"


def test_load_manifest_and_yolo_lines(tmp_path):
    frames = load_manifest(write_frame(tmp_path))
    assert len(frames) == 1 and frames[0].cards[0][0] == "AC"
    # AC is class 0 (labels run clubs, diamonds, hearts, spades); centre (30, 50) of 200x100 is (0.15, 0.5); size 40x60 is (0.2, 0.6).
    assert yolo_lines(frames[0]) == ["0 0.150000 0.500000 0.200000 0.600000"]


def test_export_yolo_writes_images_labels_and_data_yaml(tmp_path):
    frames = load_manifest(write_frame(tmp_path))
    data_yaml = export_yolo(frames, tmp_path / "yolo")
    assert (tmp_path / "yolo/images/train/frame-00001.png").exists()
    assert (tmp_path / "yolo/labels/train/frame-00001.txt").read_text().startswith("0 0.15")
    assert "51: KS" in data_yaml.read_text()
