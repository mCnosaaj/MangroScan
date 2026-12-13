"""Verify the release files and render page contact sheets for editorial review."""

import csv
import hashlib
import json
import re
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree

import pymupdf
from docx import Document
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
STEM = "MangroScan_User_and_Operations_Manual"
WORD = ROOT / "output" / f"{STEM}.docx"
PDF = ROOT / "output" / f"{STEM}.pdf"
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
      "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"}


def rows(name):
    with (ROOT / name).open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source))


def read_json(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def check_word(screenshots, diagrams):
    doc = Document(WORD)
    chapters = sorted((ROOT / "content").glob("[0-9]*.md"))
    expected = [path.read_text(encoding="utf-8").splitlines()[0][2:] for path in chapters]
    assert [p.text for p in doc.paragraphs if p.style.name == "Heading 1"] == expected
    with zipfile.ZipFile(WORD) as archive:
        xml = ElementTree.fromstring(archive.read("word/document.xml"))
    field_name = f"{{{NS['w']}}}instr"
    instructions = [part.text or "" for part in xml.findall(".//w:instrText", NS)]
    instructions.extend(part.attrib[field_name] for part in xml.findall(".//w:fldSimple", NS))
    assert sum(bool(re.match(r"\s*TOC\b", instruction)) for instruction in instructions) == 3
    drawings = xml.findall(".//wp:docPr", NS)
    figure_count = len(screenshots) + len(diagrams)
    assert len(drawings) == figure_count + 1
    assert all(drawing.attrib.get("descr") for drawing in drawings)
    captions = [p.text for p in doc.paragraphs if p.style.name == "Caption"]
    assert [int(re.match(r"Figure (\d+)", caption)[1]) for caption in captions if caption.startswith("Figure ")] == list(range(1, figure_count + 1))
    assert [int(re.match(r"Table (\d+)", caption)[1]) for caption in captions if caption.startswith("Table ")] == list(range(1, len(doc.tables) + 1))
    assert not any("Illustration pending" in p.text for p in doc.paragraphs)
    return len(chapters), len(doc.tables)


def render_sheets(output):
    pages = pymupdf.open(PDF)
    tokens_to_check = ("Illustration pending", "Error! Bookmark not defined", "Update this field")
    assert pages.get_toc(), "Word must export navigation bookmarks"
    empty_content = []
    for start in range(0, len(pages), 12):
        sheet = Image.new("RGB", (960, 1240), "#e3e9e6")
        draw = ImageDraw.Draw(sheet)
        for index in range(start, min(start + 12, len(pages))):
            page = pages[index]
            text = page.get_text()
            assert not any(token in text for token in tokens_to_check), f"Unresolved field on page {index + 1}"
            assert 594 < page.rect.width < 597 and 840 < page.rect.height < 843, f"Expected A4 at page {index + 1}"
            substantive = [line for line in text.splitlines() if line.strip() and
                           not line.strip().isdigit() and "MANGROSCAN   /" not in line]
            if not substantive:
                empty_content.append(index + 1)
            pixmap = page.get_pixmap(matrix=pymupdf.Matrix(1.3, 1.3), alpha=False)
            filename = output / f"page-{index + 1:02}.png"
            pixmap.save(filename)
            thumb = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
            row, column = divmod(index - start, 4)
            x, y = 13 + column * 240, 7 + row * 411
            thumb.thumbnail((225, 360))
            sheet.paste(thumb, (x, y + 13))
            draw.text((x, y), str(index + 1), fill="#164638")
        sheet.save(output / f"overview-{start // 12 + 1}.jpg", quality=92)
    assert not empty_content, f"No readable content on pages {empty_content}"
    return len(pages)


def original_digest(entry):
    with (ROOT / entry["original"]).open("rb") as source:
        return hashlib.file_digest(source, "sha256").digest()


def main():
    screenshots = read_json("screenshot-manifest.json")
    diagrams = read_json("diagrams/manifest.json")
    for entry in screenshots:
        for key in ("original", "cropped", "annotated"):
            assert (ROOT / entry[key]).is_file(), entry[key]
    chapters, tables = check_word(screenshots, diagrams)
    output = ROOT / "rendered/final"
    output.mkdir(parents=True, exist_ok=True)
    pages = render_sheets(output)
    workflows = rows("workflow-verification.csv")
    stats = {
        "pages": pages, "chapters": chapters, "tables": tables,
        "route_declarations": len(rows("coverage-matrix.csv")),
        "workflow_modules": len({item["module"] for item in workflows}),
        "workflows": len(workflows),
        "workflow_statuses": dict(Counter(item["status"] for item in workflows)),
        "original_files": len({item["original"] for item in screenshots}),
        "distinct_originals": len({original_digest(item) for item in screenshots}),
        "annotated_screenshots": len(screenshots),
        "mobile_screenshots": sum(item["platform"] == "Expo Web" for item in screenshots),
        "diagrams": len(diagrams),
    }
    result = json.dumps(stats, indent=2) + "\n"
    (output / "summary.json").write_text(result, encoding="utf-8")
    print(result, end="")


if __name__ == "__main__":
    main()
