"""Render the documented operational workflows as print-resolution diagrams."""

import json
from pathlib import Path
from textwrap import wrap

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "diagrams"
INK = "#17392D"
MUTED = "#415C51"
LINE = "#829E90"
PALE = "#EEF5EF"

WORKFLOWS = {
    "system": ("MangroScan system and evidence flow", [
        ("Web and field app", "Enter plans, assignments, captures and reviews."),
        ("Laravel + PostgreSQL", "Authorize actions and retain the institutional record."),
        ("AI and spatial workers", "Run the appropriate job against the linked evidence."),
        ("Reviewed outputs", "Inspect the provenance before reporting or sharing."),
    ]),
    "roles": ("Standard cross-role responsibilities", [
        ("Administrator", "Review institutional access, equipment and settings."),
        ("Researcher", "Plan surveys, flights and the research outputs."),
        ("Drone Operator", "Record field work and submit captures."),
        ("Environmental Specialist", "Review quality, validate evidence and assess results."),
    ]),
    "mission": ("End-to-end mission workflow", [
        ("Access and site", "Approve access. Define the site and geometry."),
        ("Plan and review", "Assign people, resources and flights. Record approval."),
        ("Collect evidence", "Check readiness, capture files and confirm receipt."),
        ("Analyze and validate", "Run supported jobs. Keep original and reviewed values."),
        ("Report and close", "Share the authorized output and complete the mission when eligible."),
    ]),
    "states": ("Mission state transitions", [
        ("Planned", "Created and assigned. Approval is a separate record."),
        ("Start after approval", "Rejection instead records a cancelled mission."),
        ("In progress", "Actual start exists. Flight states advance independently."),
        ("Completed", "Every linked flight must be complete to finalize."),
    ]),
    "acquisition": ("Research data acquisition", [
        ("Assigned flight", "Confirm mission, pilot, aircraft and plan."),
        ("Preflight check", "Record readiness before takeoff."),
        ("Capture and land", "Record actual flight completion."),
        ("Post-flight check", "Confirm the requirements for upload."),
        ("Media or E57 receipt", "Check the file association and retained source."),
    ]),
    "inference": ("Aerial image and video inference", [
        ("Media and quality", "Identify the aerial source and eligible job."),
        ("Configured model", "Detect or segment supported candidates."),
        ("Video association", "Track and reconcile identities within one video."),
        ("Inspection", "Review annotations, source and limitations."),
    ]),
    "e57": ("E57 dataset processing", [
        ("Original E57", "Attach the scan to the intended flight."),
        ("Worker and manifest", "Read the file, verify artifacts and retain provenance."),
        ("Reference outputs", "Publish panoramas, point cloud and supported segments."),
        ("Scientific review", "Measure only where geometry, scale and evidence support it."),
    ]),
    "validation": ("Environmental specialist review", [
        ("Validation session", "Choose scope and eligible observation."),
        ("Field evidence", "Choose or record a genuine field observation."),
        ("Decision and readback", "Verify or correct with evidence. Preserve original output."),
        ("Accuracy and closure", "Review metrics and complete the session."),
    ]),
    "report": ("Report, export and sharing workflow", [
        ("Scope", "Select mission evidence and validation state."),
        ("Draft and review", "Record methods, limitations and findings."),
        ("Export", "Check the job and download the eligible format."),
        ("Share", "Authorize the recipients and revoke access when necessary."),
    ]),
}

SWIMLANE = [
    ("Administrator", ["Approve accounts", "Register aircraft", "", ""]),
    ("Researcher", ["Set site and boundary", "Plan and assign flight", "Read results", "Report and finalize"]),
    ("Drone Operator", ["", "Check readiness", "Fly, record, upload", "Confirm receipt"]),
    ("Environmental Specialist", ["", "Approve mission", "Review and process", "Validate and assess"]),
]


def font(size, bold=False):
    try:
        return ImageFont.truetype("arialbd.ttf" if bold else "arial.ttf", size)
    except OSError:
        return ImageFont.load_default(size=size)


def wrapped(draw, words, xy, width, face, color):
    lines = []
    current = ""
    for word in words.split():
        test = (current + " " + word).strip()
        if current and draw.textlength(test, font=face) > width:
            lines.append(current)
            current = word
        else:
            current = test
    if current:
        lines.append(current)
    draw.multiline_text(xy, "\n".join(lines), fill=color, font=face, spacing=10)


def boxes(key, label, stages):
    width, height = 1700, 490
    canvas = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(canvas)
    draw.text((38, 36), label, fill=INK, font=font(48, True))
    gap = 47
    box = (width - 80 - gap * (len(stages) - 1)) // len(stages)
    for i, (heading, body) in enumerate(stages):
        x = 40 + i * (box + gap)
        draw.rounded_rectangle((x, 128, x + box, 419), radius=18, fill=PALE, outline=LINE, width=3)
        draw.text((x + 20, 150), f"{i + 1:02}", fill=MUTED, font=font(25, True))
        wrapped(draw, heading, (x + 20, 194), box - 40, font(32, True), INK)
        wrapped(draw, body, (x + 20, 285), box - 40, font(25), MUTED)
        if i < len(stages) - 1:
            draw.line((x + box + 5, 266, x + box + gap - 7, 266), fill=INK, width=4)
            draw.polygon(((x + box + gap - 7, 266), (x + box + gap - 17, 258), (x + box + gap - 17, 274)), fill=INK)
    canvas.save(OUT / f"{key}.png", optimize=True)


def lanes():
    canvas = Image.new("RGB", (1750, 830), "white")
    draw = ImageDraw.Draw(canvas)
    draw.text((35, 28), "Cross-role mission swimlane", fill=INK, font=font(49, True))
    for col, label in enumerate(["Access and site", "Plan and approve", "Collect and process", "Review and close"]):
        draw.text((367 + col * 335, 122), label, fill=INK, font=font(26, True))
    for row, (role, values) in enumerate(SWIMLANE):
        y = 177 + row * 140
        draw.rounded_rectangle((34, y, 1715, y + 124), 10, fill=PALE if row % 2 == 0 else "#F6F8F6", outline=LINE)
        wrapped(draw, role, (60, y + 35), 245, font(30, True), INK)
        draw.line((335, y + 10, 335, y + 114), fill=LINE, width=2)
        for col, value in enumerate(values):
            x = 365 + col * 335
            if value:
                wrapped(draw, value, (x, y + 43), 224, font(25), INK)
            if col < 3 and value and values[col + 1]:
                draw.line((x + 247, y + 62, x + 286, y + 62), fill=MUTED, width=3)
                draw.polygon(((x + 286, y + 62), (x + 276, y + 54), (x + 276, y + 70)), fill=MUTED)
    canvas.save(OUT / "swimlane.png", optimize=True)


def main():
    OUT.mkdir(exist_ok=True)
    records = []
    for key, (label, stages) in WORKFLOWS.items():
        boxes(key, label, stages)
        records.append({"id": key, "caption": label + ".", "annotated": f"diagrams/{key}.png",
                        "alt": " Then ".join(f"{title}. {body}" for title, body in stages)})
    lanes()
    records.append({"id": "swimlane", "caption": "Cross-role mission swimlane.",
                    "annotated": "diagrams/swimlane.png",
                    "alt": "Four swimlanes assign access, planning, capture and review actions across the documented roles."})
    (OUT / "manifest.json").write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
    print(f"Rendered {len(records)} operating diagrams.")


if __name__ == "__main__":
    main()
