"""Build the four role quick starts and the printable field reference."""

import importlib.util
import json
from pathlib import Path

from docx import Document

spec = importlib.util.spec_from_file_location("manual", Path(__file__).with_name("generate-manual.py"))
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)


def main():
    assets = {entry["id"]: entry for entry in json.loads(
        (manual.ROOT / "screenshot-manifest.json").read_text(encoding="utf-8")
    )}
    assets["ipad-preflight"]["max_height_mm"] = 95
    manual.OUT.mkdir(exist_ok=True)
    for source in sorted((manual.ROOT / "guides").glob("*.md")):
        title, content = source.read_text(encoding="utf-8").split("\n", 1)
        document = Document()
        manual.format_document(document)
        document.core_properties.title = title[2:]
        document.add_paragraph("MangroScan", "Subtitle")
        document.add_paragraph(title[2:], "Title")
        manual.render_chapter(document, content, assets, 0)
        document.save(manual.OUT / f"MangroScan_{source.stem}.docx")


if __name__ == "__main__":
    main()
