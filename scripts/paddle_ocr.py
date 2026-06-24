import json
import os
import sys
from contextlib import contextmanager
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

os.environ.setdefault("FLAGS_use_mkldnn", "0")
os.environ.setdefault("FLAGS_enable_pir_api", "0")
os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")


def fail(message: str, code: int = 1) -> None:
    print(json.dumps({"ok": False, "error": message}, ensure_ascii=False))
    raise SystemExit(code)


@contextmanager
def suppress_stdout():
    saved_fd = os.dup(1)
    devnull_fd = os.open(os.devnull, os.O_WRONLY)
    try:
        os.dup2(devnull_fd, 1)
        yield
    finally:
        os.dup2(saved_fd, 1)
        os.close(saved_fd)
        os.close(devnull_fd)


def build_ocr():
    try:
        from paddleocr import PaddleOCR
    except Exception as exc:
        fail(f"PaddleOCR is not installed: {exc}")

    errors = []
    for kwargs in (
        {
            "use_doc_orientation_classify": False,
            "use_doc_unwarping": False,
            "use_textline_orientation": False,
            "enable_mkldnn": False,
            "enable_hpi": False,
            "lang": "ch",
        },
        {
            "use_doc_orientation_classify": False,
            "use_doc_unwarping": False,
            "use_textline_orientation": True,
            "enable_mkldnn": False,
            "enable_hpi": False,
            "lang": "ch",
        },
        {"use_angle_cls": True, "lang": "ch"},
        {"lang": "ch"},
    ):
        try:
            return PaddleOCR(**kwargs)
        except Exception as exc:
            errors.append(str(exc))
    fail(f"Failed to initialize PaddleOCR: {'; '.join(errors)}")


def bbox_from_points(points):
    xs = [float(point[0]) for point in points]
    ys = [float(point[1]) for point in points]
    x0 = min(xs)
    y0 = min(ys)
    return {
        "x": x0,
        "y": y0,
        "width": max(xs) - x0,
        "height": max(ys) - y0,
    }


def parse_v2_line(line):
    if not isinstance(line, (list, tuple)) or len(line) < 2:
        return None
    box = line[0]
    payload = line[1]
    if not isinstance(payload, (list, tuple)) or len(payload) < 2:
        return None
    text = str(payload[0]).strip()
    if not text:
        return None
    return {
        "text": text,
        "confidence": float(payload[1]),
        "bbox": bbox_from_points(box),
    }


def parse_v3_result(result):
    if hasattr(result, "json"):
        data = result.json
    elif isinstance(result, dict):
        data = result
    else:
        return []

    if callable(data):
        data = data()

    if "res" in data and isinstance(data["res"], dict):
        data = data["res"]

    texts = data.get("rec_texts") or data.get("texts") or []
    scores = data.get("rec_scores") or data.get("scores") or []
    boxes = data.get("rec_boxes") or data.get("dt_polys") or data.get("boxes") or []

    parsed = []
    for index, text in enumerate(texts):
        text = str(text).strip()
        if not text:
            continue
        box = boxes[index] if index < len(boxes) else [[0, 0], [0, 0], [0, 0], [0, 0]]
        if box and len(box) == 4 and not isinstance(box[0], (list, tuple)):
            left, top, right, bottom = [float(value) for value in box]
            bbox = {"x": left, "y": top, "width": right - left, "height": bottom - top}
        else:
            bbox = bbox_from_points(box)
        parsed.append({
            "text": text,
            "confidence": float(scores[index]) if index < len(scores) else 0,
            "bbox": bbox,
        })
    return parsed


def flatten_v2(raw):
    if not raw:
        return []

    if isinstance(raw, list) and raw and isinstance(raw[0], list):
        first = raw[0]
        if first and isinstance(first[0], (list, tuple)) and len(first[0]) >= 2:
            maybe_line = parse_v2_line(first)
            if maybe_line:
                return [parse_v2_line(line) for line in raw if parse_v2_line(line)]
        return [parse_v2_line(line) for page in raw for line in (page or []) if parse_v2_line(line)]

    return []


def recognize(image_path: Path):
    with suppress_stdout():
        ocr = build_ocr()
        if hasattr(ocr, "predict"):
            raw = ocr.predict(str(image_path))
            parsed = []
            for result in raw:
                parsed.extend(parse_v3_result(result))
            return parsed
        if hasattr(ocr, "ocr"):
            raw = ocr.ocr(str(image_path), cls=True)
            return flatten_v2(raw)
    fail("Unsupported PaddleOCR API")


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--check":
        with suppress_stdout():
            build_ocr()
        print(json.dumps({"ok": True}, ensure_ascii=False))
        return

    if len(sys.argv) != 2:
        fail("Usage: paddle_ocr.py <image_path>")

    image_path = Path(sys.argv[1])
    if not image_path.exists():
        fail(f"Image not found: {image_path}")

    try:
        results = recognize(image_path)
        print(json.dumps({"ok": True, "results": results}, ensure_ascii=False))
    except Exception as exc:
        fail(str(exc))


if __name__ == "__main__":
    main()
