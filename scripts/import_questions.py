"""Convert the 79-page December 2026 THB car question bank to static site data."""
import argparse
import bisect
import json
import re
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (
    "https://ws.thb.gov.tw/Download.ashx?"
    "u=LzAwMS9VcGxvYWQvNDM2L3JlbGZpbGUvMTI4MjMvMzAwMDQzLzNlNTY4MzA4LTcxZjctNDMzZC04NDg5LTVjYTZmYTQ0ODY5MS5wZGY%3d"
    "&n=5rG96LuK562G6Kmm6aGM5bqrX%2bWFrOWRijExNS4wNi45LnBkZg%3d%3d&icon=..pdf"
)
CHOICE = re.compile(r"[（(]\s*([123１２３])\s*[）)]")


def join_spans(spans):
    """Keep words split across physical lines together without inserting CJK spaces."""
    text = ""
    for span in spans:
        piece = span["text"]
        if text and piece and re.search(r"[a-zA-Z]$", text) and re.match(r"[a-zA-Z]", piece):
            text += " "
        text += piece
    return re.sub(r"\s+", " ", text).strip()


def read_rows(document):
    rows = []
    for page in document:
        # The leftmost black horizontal borders identify the printed table rows.
        borders = sorted({
            round(drawing["rect"].y0, 1)
            for drawing in page.get_drawings()
            if drawing.get("fill") == (0, 0, 0) and drawing["rect"].height <= 0.6
            and drawing["rect"].width > 15 and abs(drawing["rect"].x0 - 57.1) < 0.2
        })
        page_rows = [[] for _ in range(len(borders) - 1)]
        page_images = [[] for _ in page_rows]
        for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]:
            for line in block["lines"]:
                for span in line["spans"]:
                    index = bisect.bisect_right(borders, span["origin"][1]) - 1
                    if 0 <= index < len(page_rows):
                        page_rows[index].append(span)
        for image in page.get_image_info():
            _, top, _, bottom = image["bbox"]
            index = bisect.bisect_right(borders, (top + bottom) / 2) - 1
            assert 0 <= index < len(page_rows), (page.number + 1, image)
            page_images[index].append((page.number, image))

        for index, (spans, images) in enumerate(zip(page_rows, page_images)):
            nonblank = [span for span in spans if span["text"].strip()]
            if not nonblank and not images:
                continue
            number = next((span for span in nonblank if span["bbox"][0] < 95
                           and re.fullmatch(r"[0-9]{1,4}", span["text"].strip())), None)
            if number:
                answer = min(
                    (span for span in nonblank if span["bbox"][0] < 131
                     and CHOICE.fullmatch(span["text"].strip())),
                    key=lambda span: span["bbox"][0],
                )
                content = [span for span in spans if span["bbox"][0] > answer["bbox"][0]]
                rows.append({
                    "id": int(number["text"]), "page": page.number + 1,
                    "answer": int(CHOICE.fullmatch(answer["text"].strip())[1]) - 1,
                    "content": content, "images": images,
                })
            elif index == 0 and borders[0] < 57 and (
                (nonblank and all(span["bbox"][0] >= 118 for span in nonblank)) or images
            ):
                rows[-1]["content"].extend(spans)
                rows[-1]["images"].extend(images)
            else:
                assert not images and any(span["text"].strip() in {"題號", "分類"} for span in spans), (
                    page.number + 1, join_spans(spans),
                )
    return rows


def convert(document):
    rows = read_rows(document)
    assert [row["id"] for row in rows] == list(range(1, 1091))
    questions = []
    for row in rows:
        text = join_spans(row.pop("content"))
        images = row.pop("images")
        matches = list(CHOICE.finditer(text))
        sequences = [(one, two, three) for one, two, three in zip(matches, matches[1:], matches[2:])
                     if [int(marker[1]) for marker in (one, two, three)] == [1, 2, 3]]
        assert len(sequences) == 1, (row["id"], text)
        one, two, three = sequences[0]
        row["prompt"] = text[:one.start()].strip()
        row["options"] = [
            text[one.end():two.start()].strip(), text[two.end():three.start()].strip(),
            text[three.end():].strip(),
        ]
        if images:
            paths = []
            for index, (page_index, image) in enumerate(sorted(images, key=lambda pair: pair[1]["bbox"][0]), 1):
                name = f"{row['id']:04d}-{index}.png"
                path = ROOT / "data" / "images" / name
                path.parent.mkdir(parents=True, exist_ok=True)
                rectangle = pymupdf.Rect(image["bbox"])
                # Crop the displayed figure to retain the PDF's orientation, mask and colors.
                scale = min(4, max(2, image["width"] / rectangle.width))
                document[page_index].get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=rectangle).save(path)
                paths.append(f"data/images/{name}")
            if len(paths) == 3 and all(not option.strip("。．. ") for option in row["options"]):
                row["optionImages"] = paths
                row["options"] = ["", "", ""]
            else:
                row["images"] = paths
                if len(paths) == 3 and row["prompt"].startswith("圖1"):
                    row["prompt"] = re.sub(r"^圖1\s*圖2\s*圖3\s*", "", row["prompt"])
        assert all(row["options"]) or "optionImages" in row, (row["id"], text)
        assert row["prompt"] or row.get("images"), row["id"]
        questions.append(row)
    return questions


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    args = parser.parse_args()
    with pymupdf.open(args.pdf) as document:
        assert len(document) == 79, "Expected the 79-page Traditional Chinese edition."
        questions = convert(document)
    payload = {"source": SOURCE, "revision": "2026-12-02", "questions": questions}
    output = ROOT / "data" / "questions.js"
    with output.open("w", encoding="utf-8") as file:
        file.write("globalThis.QUESTION_BANK = {\n")
        file.write(f'  "source": {json.dumps(payload["source"])},\n')
        file.write(f'  "revision": "{payload["revision"]}",\n  "questions": [\n')
        file.write(",\n".join("    " + json.dumps(question, ensure_ascii=False) for question in questions))
        file.write("\n  ]\n};\n")
    print(f"Imported {len(questions)} questions and "
          f"{sum(len(q.get('images', q.get('optionImages', []))) for q in questions)} figures.")


if __name__ == "__main__":
    main()
