"""Build the editable A4 Word manual from the chapter files and reviewed evidence."""

import json
import re
from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output"
GREEN = "164638"
GRAY = "46554E"
TABLE_NAMES = {
    "If you need to": "Where to start by responsibility",
    "Operation": "Permitted operations by role or platform",
    "Record": "Mission and flight state transitions",
    "Workspace": "Equipment and calibration workspaces",
    "Evidence": "Scientific evidence checks before reporting",
    "Symptom": "Troubleshooting and recovery",
    "Term": "Operational and scientific terminology",
}


def node(tag, **attributes):
    element = OxmlElement(f"w:{tag}")
    for key, value in attributes.items():
        element.set(qn(f"w:{key}"), str(value))
    return element


def field(paragraph, instruction, cached=""):
    entry = node("fldSimple", instr=instruction)
    if cached:
        run = node("r")
        content = node("t")
        content.text = str(cached)
        run.append(content)
        entry.append(run)
    paragraph._p.append(entry)


def styled_text(paragraph, text):
    for index, part in enumerate(re.split(r"\*\*(.*?)\*\*", text)):
        if part:
            paragraph.add_run(part).bold = bool(index % 2)


def tabular(doc, rows, title=None):
    caption = doc.add_paragraph(style="Caption")
    caption.paragraph_format.keep_with_next = True
    caption.add_run("Table ")
    field(caption, "SEQ Table \\* ARABIC", "1")
    caption.add_run(". " + (title or TABLE_NAMES[rows[0][0]]) + ".")
    table = doc.add_table(rows=0, cols=len(rows[0]))
    table.style = "Light Shading Accent 1"
    for index, values in enumerate(rows):
        row = table.add_row()
        row._tr.get_or_add_trPr().append(node("cantSplit"))
        if index == 0:
            row._tr.get_or_add_trPr().append(node("tblHeader"))
        for cell, value in zip(row.cells, values):
            paragraph = cell.paragraphs[0]
            paragraph.style = doc.styles["Manual Table"]
            styled_text(paragraph, value)
            if not index:
                paragraph.paragraph_format.keep_with_next = True
                for run in paragraph.runs:
                    run.bold = True
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(2)
    spacer.paragraph_format.line_spacing = Pt(3)


def format_document(doc):
    section = doc.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(21)
    section.top_margin = Mm(20)
    section.bottom_margin = Mm(19)
    section.header_distance = section.footer_distance = Mm(9)
    section.different_first_page_header_footer = True
    for name in ["Normal", "Title", "Subtitle", "Heading 1", "Heading 2", "Heading 3", "Caption",
                 "Header", "Footer", "List Bullet", "List Number"]:
        doc.styles[name].font.name = "Aptos"
    normal = doc.styles["Normal"]
    normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.1
    for name, size in [("Title", 34), ("Subtitle", 16), ("Heading 1", 25), ("Heading 2", 15), ("Heading 3", 11)]:
        style = doc.styles[name]
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string(GREEN)
        style.paragraph_format.keep_with_next = True
        style.paragraph_format.space_after = Pt(7)
    for border in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr/w:bottom"):
        border.set(qn("w:val"), "nil")
    for name, size in [("Manual Table", 10), ("Figure Details", 9)]:
        style = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        style.base_style = normal
        style.font.size = Pt(size)
        style.paragraph_format.space_before = Pt(3)
        style.paragraph_format.space_after = Pt(3)
    cap = doc.styles["Caption"]
    cap.font.size = Pt(10)
    cap.font.italic = False
    cap.font.color.rgb = RGBColor.from_string(GREEN)
    cap.paragraph_format.space_before = Pt(3)
    header = section.header.paragraphs[0]
    header.add_run("MANGROSCAN   /   USER AND OPERATIONS MANUAL").font.size = Pt(9)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    field(footer, "PAGE", "1")
    doc.settings.element.append(node("updateFields", val="true"))
    doc.core_properties.title = "MangroScan User and Operations Manual"
    doc.core_properties.subject = "Institutional survey operations and scientific evidence"
    doc.core_properties.author = "MangroScan"


def new_list(doc):
    numbering = doc.part.numbering_part.element
    abstract_id = max(int(x.get(qn("w:abstractNumId"))) for x in numbering.findall(qn("w:abstractNum"))) + 1
    num_id = max(int(x.get(qn("w:numId"))) for x in numbering.findall(qn("w:num"))) + 1
    abstract = node("abstractNum", abstractNumId=abstract_id)
    level = node("lvl", ilvl=0)
    for tag, value in [("start", 1), ("numFmt", "decimal"), ("lvlText", "%1.")]:
        level.append(node(tag, val=value))
    pp = node("pPr")
    pp.append(node("ind", left=430, hanging=345))
    level.append(pp)
    abstract.append(level)
    numbering.insert(len(numbering.findall(qn("w:abstractNum"))), abstract)
    num = node("num", numId=num_id)
    num.append(node("abstractNumId", val=abstract_id))
    numbering.append(num)
    return num_id


def add_exhibit(doc, asset, index):
    path = ROOT / asset["annotated"]
    if not path.is_file():
        raise FileNotFoundError(path)
    with Image.open(path) as image:
        max_height = {"research-autonomous": 117, "research-manual": 120}.get(
            asset["id"], 128 if asset["id"].startswith("ipad-") else 136
        )
        width = min(166, asset.get("max_height_mm", max_height) * image.width / image.height)
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.keep_with_next = True
    paragraph.paragraph_format.space_before = Pt(7)
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    drawing = paragraph.add_run().add_picture(str(path), width=Mm(width))
    drawing._inline.docPr.set("descr", asset.get("alt", asset["caption"]))
    caption = doc.add_paragraph(style="Caption")
    caption.add_run("Figure ")
    field(caption, "SEQ Figure \\* ARABIC", index)
    caption.add_run(". " + asset["caption"])
    for number, marker in enumerate(asset.get("markers", []), 1):
        if number == 1:
            caption.paragraph_format.keep_with_next = True
        line = doc.add_paragraph(style="Figure Details")
        line.add_run(f"{number}. ").bold = True
        line.add_run(marker["label"])
        line.paragraph_format.keep_with_next = number < len(asset["markers"])


def front_matter(doc, chapter_count):
    def start(title):
        doc.add_paragraph(title, "Title").paragraph_format.page_break_before = True

    logo = ROOT.parents[1] / "public/logos/MangroScan Logo Cropped.png"
    if logo.is_file():
        brand = doc.add_picture(str(logo), width=Mm(73))
        brand._inline.docPr.set("descr", "MangroScan wordmark")
    title = doc.add_paragraph("MangroScan", "Title")
    title.paragraph_format.space_before = Pt(40)
    doc.add_paragraph("User and Operations Manual", "Subtitle")
    doc.add_paragraph("Web portal and Drone Operator tablet application")
    doc.add_paragraph("Version 1.0   /   13 December 2026")
    doc.add_paragraph("Prepared for institutional users and system evaluators")
    start("About this manual")
    doc.add_paragraph("Use this manual to plan surveys, collect field evidence, review scientific results and publish authorized reports.")
    doc.add_paragraph("Audience. Administrators, researchers, environmental specialists, drone operators, trainers and evaluators.")
    doc.add_paragraph("Application revisions", "Heading 2")
    tabular(doc, [["Component", "Revision"], ["Web portal", "f0c5cae"], ["Laravel API source", "8c3bed6"], ["Expo field app", "9ff1bc6"], ["AI and spatial service", "bdfa77c"]], "Application revisions")
    doc.add_paragraph("Revision history", "Heading 2")
    tabular(doc, [["Version", "Date", "Description"], ["1.0", "13 December 2026", f"First institutional edition. {chapter_count} chapters."]], "Revision history")
    doc.add_paragraph("Illustrations use reviewed training, development and reference records. Each figure identifies its evidence context.")
    start("Contents")
    field(doc.add_paragraph(), r'TOC \o "1-2" \h \z \u', "Update this field to display the contents.")
    start("List of figures")
    field(doc.add_paragraph(), r'TOC \h \z \c "Figure"', "Update this field to display the figures.")
    start("List of tables")
    field(doc.add_paragraph(), r'TOC \h \z \c "Table"', "Update this field to display the tables.")


def render_chapter(doc, text, assets, figure_no):
    lines = text.splitlines()
    index = 0
    num_id = None
    while index < len(lines):
        line = lines[index].strip()
        index += 1
        if line.startswith("|"):
            rows = []
            while line.startswith("|"):
                row = [cell.strip() for cell in line.strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", cell) for cell in row):
                    rows.append(row)
                line = lines[index].strip() if index < len(lines) else ""
                if line.startswith("|"):
                    index += 1
            title = None
            if rows[0][0] == "Operation":
                title = "Role and permission matrix" if "Administrator" in rows[0] else "Operator controls by platform"
            tabular(doc, rows, title)
        elif match := re.fullmatch(r"\{\{(?:figure|diagram):([\w-]+)\}\}", line):
            asset = assets.get(match[1])
            if asset:
                figure_no += 1
                add_exhibit(doc, asset, figure_no)
            else:
                raise ValueError(f"Illustration missing from the manifest for {match[1]}")
        elif match := re.fullmatch(r"(#{1,3})\s+(.+)", line):
            heading = doc.add_heading(match[2], len(match[1]))
            if len(match[1]) == 1:
                heading.paragraph_format.page_break_before = True
        elif match := re.fullmatch(r"\d+\.\s+(.+)", line):
            if num_id is None:
                num_id = new_list(doc)
            paragraph = doc.add_paragraph(style="List Number")
            properties = paragraph._p.get_or_add_pPr().get_or_add_numPr()
            properties.append(node("ilvl", val=0))
            properties.append(node("numId", val=num_id))
            styled_text(paragraph, match[1])
            continue
        elif line:
            styled_text(doc.add_paragraph(), line)
        if line:
            num_id = None
    return figure_no


def main():
    OUT.mkdir(exist_ok=True)
    manifest = ROOT / "screenshot-manifest.json"
    assets = {item["id"]: item for item in json.loads(manifest.read_text(encoding="utf-8"))} if manifest.is_file() else {}
    diagram_manifest = ROOT / "diagrams/manifest.json"
    if diagram_manifest.is_file():
        assets.update({item["id"]: item for item in json.loads(diagram_manifest.read_text(encoding="utf-8"))})
    chapters = sorted((ROOT / "content").glob("*.md"))
    doc = Document()
    format_document(doc)
    front_matter(doc, len(chapters))
    figure_count = 0
    for chapter in chapters:
        figure_count = render_chapter(doc, chapter.read_text(encoding="utf-8"), assets, figure_count)
    path = OUT / "MangroScan_User_and_Operations_Manual.docx"
    doc.save(path)
    print(f"Created {path.name} with {len(chapters)} chapters and {figure_count} figures.")


if __name__ == "__main__":
    main()
