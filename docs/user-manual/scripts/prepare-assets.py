"""Copy reviewed figures, retain originals, crop, and draw numbered instructional markers."""

import argparse
import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL = ROOT / "screenshots/original"
CROPPED = ROOT / "screenshots/cropped"
ANNOTATED = ROOT / "screenshots/annotated"
ACCENT = "#A83B16"


def figure(key, source, role, chapter, route, caption, crop, markers, mode="Browser with training fixtures"):
    return dict(id=key, source=source, role=role, chapter=chapter, route=route, caption=caption,
                crop=crop, markers=markers, verification=mode)


FIELD = "Drone Operator"
SPECIALIST = "Environmental Specialist"
RESEARCHER = "Researcher"
TABLET = "Expo Web, portrait iPad viewport, training response"
LIVE = "Chrome and authorized local development Laravel"
SPATIAL = "Browser contract fixture serving actual reference E57 artifacts"
SPECS = [
    figure("web-sign-in", "entry-field/web-sign-in.png", "Public", 2, "/login", "Restored Web portal sign-in.",
           (.20,.16,.88,.82), [(0.74,.40,"Enter the account address and password in the sign-in card."), (0.75,.62,"Use Sign in to open your role workspace.")], LIVE),
    figure("web-register-organization", "entry-field/web-register-organization.png", "Public", 2, "/register", "Institutional organization request.",
           (.29,.01,.73,.86), [(.45,.18,"Use the organization request form rather than the individual membership form."),(.49,.47,"Enter the official organization name and intake details.")], LIVE),
    figure("web-join-organization", "entry-field/web-join-organization.png", "Public", 2, "/register-user", "Join an existing organization.",
           (.27,.01,.73,.95), [(.48,.22,"Search for and select the institution."),(.53,.64,"Complete requester and account details.")], LIVE),
    figure("web-password-recovery", "entry-field/web-password-recovery.png", "Public", 2, "/forgot-password", "Web password reset request.",
           (.32,.20,.69,.81), [(.47,.49,"Enter the email address linked to your account."),(.53,.64,"Submit the reset request.")], LIVE),
    figure("admin-dashboard", "roles/admin-dashboard.png", "Administrator", 5, "/admin/dashboard", "Administration dashboard with controlled training service states.",
           (.16,.14,.99,.68), [(.86,.13,"Refresh Telemetry to check the latest states."),(.29,.52,"Inspect individual Service Health Status cards.")]),
    figure("admin-membership", "membership-admin-browser/membership-admin-1440.png", "Administrator", 5, "/admin/users", "Administrator membership request queue using training records.",
           (.15,.03,.99,.61), [(.29,.21,"Use the membership request controls and search."),(.79,.53,"Open the selected request to review its details.")]),
    figure("admin-role", "roles/role-permissions-view.png", "Administrator", 5, "/admin/access/roles", "Role and permission assignments with training data.",
           (.14,.10,.98,.83), [(.48,.21,"Select the role to inspect existing assignments."),(.88,.61,"Open the role permission editor when authorized.")]),
    figure("research-dashboard", "roles/researcher-dashboard.png", RESEARCHER, 6, "/research/dashboard", "Research dashboard with training counts.",
           (.16,.14,.99,.56), [(.61,.74,"Review Survey Missions within the active scope."),(.87,.74,"Review Validation Progress before interpreting counts.")]),
    figure("research-site", "geometry/site-confirm-1440.png", RESEARCHER, 6, "/research/sites/new", "Survey site form and geometry review with training data.",
           (.15,.03,.98,.75), [(.24,.29,"Enter site details in the form."),(.76,.50,"Check the plotted planning boundary.")]),
    figure("research-boundary", "geometry/site-boundary-1440.png", RESEARCHER, 6, "/research/sites/boundaries", "Editing a training survey boundary.",
           (.15,.05,.99,.88), [(.23,.43,"Choose the site or boundary and enter its details."),(.73,.48,"Review the polygon drawn on the map.")]),
    figure("research-manual", "flight-planning-browser/mission-manual-1440.png", RESEARCHER, 6, "/research/missions/new", "Manual flight planning with training data.",
           (.15,.07,.99,.94), [(.38,.38,"Review the mode and the required flight fields."),(.57,.75,"Use the mission map for survey context.")]),
    figure("research-autonomous", "flight-planning-browser/mission-autonomous-1440.png", RESEARCHER, 6, "/research/missions/new", "Autonomous flight planning with training geometry.",
           (.16,.25,.99,.96), [(.47,.20,"Enter flight and waypoint details for the autonomous plan."),(.55,.64,"Review the ordered route on the map before saving.")]),
    figure("ipad-sign-in", "entry-field/ipad-sign-in.png", FIELD, 7, "/login", "Field app sign-in in the Expo tablet browser runtime.",
           (.18,.23,.82,.75), [(.44,.64,"Enter Email address and Password."),(.56,.91,"Tap Sign in.")], TABLET),
    figure("ipad-work", "entry-field/ipad-work.png", FIELD, 7, "/", "Field work landing screen with the current assignment.",
           (.02,.01,.98,.42), [(.36,.37,"Read the current assignment and flight state."),(.66,.61,"Use Open assigned flight to continue.")], TABLET),
    figure("ipad-assigned-mission", "entry-field/ipad-assigned-mission.png", FIELD, 7, "/missions", "Assigned mission and planned flight using training data.",
           (.02,.018,.98,.58), [(.42,.28,"Verify the mission and survey objective."),(.59,.88,"Open the pre-flight checklist for the assigned flight.")], TABLET),
    figure("ipad-preflight", "entry-field/ipad-preflight.png", FIELD, 7, "/checklists", "Pre-flight checklist and evidence controls.",
           (.02,.03,.98,.82), [(.46,.22,"Verify the mission and flight before recording the checklist."),(.29,.61,"Record the result for each inspection item.")], TABLET),
    figure("ipad-uploads-locked", "entry-field/ipad-uploads-locked.png", FIELD, 7, "/uploads", "Upload readiness notice and capture metadata in the tablet browser.",
           (.02,.02,.98,.88), [(.38,.24,"Read the readiness notice before selecting a capture."),(.46,.62,"Check the mission, flight and data type.")], TABLET),
    figure("ipad-sync", "entry-field/ipad-sync.png", FIELD, 7, "/sync", "Field synchronization status and outbox.",
           (.02,.02,.98,.77), [(.45,.27,"Check the connection, queue and failures."),(.28,.56,"Use the permitted sync or retry action.")], TABLET),
    figure("ipad-settings", "entry-field/ipad-settings.png", FIELD, 7, "/settings", "Field session and local settings.",
           (.02,.015,.98,.75), [(.42,.23,"Verify the active role and local session."),(.54,.896,"Use Logout Session when leaving the device.")], TABLET),
    figure("operator-console", "scientific/live-operator-console.png", FIELD, 8, "/operator/dashboard", "Field Operations Console summary. This focused crop omits mission details.",
           (.025,.012,.97,.258), [(.14,.71,"Review the assigned mission and sortie summaries."),(.82,.20,"Open Captured assets or Fleet & sensors from the console.")], LIVE),
    figure("ai-image-canopy", "scientific/live-image-canopy.jpg", RESEARCHER, 9, "AI image analysis", "Actual annotated AI image output from a documentation crop of aerial input.",
           (0,0,1,1), [(.12,.12,"Read the on-image inference summary as model output."),(.57,.49,"Compare the annotated object candidate with the depicted canopy.")], "Authenticated loopback inference output"),
    figure("ai-video", "scientific/track-6.png", RESEARCHER, 9, "AI annotated video artifact", "Actual tracked video output, cropped to the count overlay and visible track label.",
           (0,0,1,.295), [(.13,.24,"Distinguish currently visible from cumulative confirmed identities."),(.69,.25,"Read the track identifier, confidence and taxonomic label.")], "Verified tracked inference artifact"),
    figure("spatial-panorama", "spatial-workspace-browser/spatial-panorama-1440.png", RESEARCHER, 10, "/research/spatial-datasets/:sensorDatasetId", "Reference E57 panorama and scan selection.",
           (.15,.05,.99,.93), [(.30,.28,"Select Panorama and choose the scan station."),(.41,.62,"Review scan content and visible segment evidence.")], SPATIAL),
    figure("spatial-tree", "spatial-workspace-browser/spatial-tree-1440.png", RESEARCHER, 10, "/research/spatial-datasets/:sensorDatasetId", "Reference point cloud with the selected tree inspector.",
           (.15,.08,.99,.87), [(.36,.63,"Inspect the selected tree within the point cloud."),(.80,.42,"Check measurement values and the scientific evidence panel.")], SPATIAL),
    figure("height-evidence", "spatial-workspace-browser/spatial-tree-1440.png", RESEARCHER, 11, "/research/spatial-datasets/:sensorDatasetId", "Measurement columns for the selected E57 tree. The source provides the structural evidence and status.",
           (.70,.273,.987,.77), [(.36,.56,"Read the displayed height and its completeness."),(.86,.56,"Read the fitted trunk section with its protocol context.")], SPATIAL),
    figure("age-unavailable", "spatial-workspace-browser/spatial-tree-1440.png", RESEARCHER, 11, "/research/spatial-datasets/:sensorDatasetId", "Spatial measurement panel with unavailable age for the reference tree.",
           (.70,.273,.987,.77), [(.84,.721,"Use the Age approximation tile and its reason. The reference viewer withholds unsupported ages.")], SPATIAL),
    figure("specialist-dashboard", "roles/specialist-dashboard.png", SPECIALIST, 12, "/environment/dashboard", "Environmental Specialist dashboard with training workload.",
           (0,.125,.99,.55), [(.10,.29,"Use Mission Approvals for pending planning decisions."),(.85,.75,"Check validation progress and the number of open sessions.")]),
    figure("specialist-review", "specialist-review-browser/specialist-review-1440.png", SPECIALIST, 12, "/environment/validation/:validationSessionId", "Validation queue, original output and field review in a training session.",
           (.14,.025,.99,.62), [(.17,.33,"Select an observation from the session queue."),(.62,.40,"Review the original model output before recording a decision."),(.60,.83,"Associate the correct field record and record evidence.")]),
    figure("specialist-completed", "specialist-review-browser/specialist-completed-1440.png", SPECIALIST, 12, "/environment/validation/:validationSessionId", "Completed training validation session and metrics.",
           (.14,.05,.99,.91), [(.43,.16,"Confirm session status."),(.79,.74,"Review the accuracy evidence and sample context.")]),
    figure("species-catalog", "species/live-species-catalog-1440.png", SPECIALIST, 13, "/environment/species", "Live development Species Reference catalog.",
           (.15,.07,.99,.84), [(.30,.13,"Use search, status and scientific name sort."),(.20,.59,"Open a catalog entry to inspect the profile.")], LIVE),
    figure("species-profile", "species/live-nypa-1440.png", SPECIALIST, 13, "/environment/species/:speciesId", "Nipa palm profile with photography and scientific references.",
           (.15,.06,.99,.94), [(.30,.55,"Review botanical source references."),(.79,.53,"Review the image and its attribution.")], LIVE),
    figure("species-form", "species/live-species-create-1440.png", SPECIALIST, 13, "/environment/species", "Species editor with a temporary training record.",
           (.249,.045,.76,.95), [(.42,.22,"Enter the scientific name and optional sourced fields."),(.71,.91,"Save the species profile.")], LIVE),
    figure("species-photo", "species/live-photo-management-1440.png", SPECIALIST, 13, "/environment/species/:speciesId", "Photograph upload and individual license metadata.",
           (.26,.01,.74,.96), [(.35,.16,"Select the photograph and identify the plant structure."),(.55,.68,"Enter the source, license and attribution.")], LIVE),
    figure("reports-editor", "reports/report-markdown-editors.png", RESEARCHER, 14, "/research/reports", "Evidence report authoring with Markdown-capable controls and training content.",
           (.15,.21,.98,.75), [(.37,.32,"Review report content in the installed editor."),(.74,.71,"Check the format and save the supported report fields.")]),
]


def point(dimensions, x, y):
    return round(dimensions[0] * x), round(dimensions[1] * y)


def draw_markers(image, markers):
    image = ImageOps.expand(image, border=max(22, image.width // 29), fill="#F0F3F0")
    draw = ImageDraw.Draw(image)
    border = max(22, (image.width - image.width / 1.069) // 2)
    radius = max(15, round(image.width / 49))
    try:
        font = ImageFont.truetype("arialbd.ttf", round(radius * 1.2))
    except OSError:
        font = ImageFont.load_default(size=round(radius * 1.2))
    for index, (x, y, label) in enumerate(markers, 1):
        tx = round(border + (image.width - 2 * border) * x)
        ty = round(border + (image.height - 2 * border) * y)
        side = 1 if x < .58 else -1
        mx = max(radius + 2, min(image.width - radius - 2, tx + side * radius * 4))
        my = max(radius + 2, ty - radius * 2)
        draw.rectangle((tx - radius * 2, ty - radius, tx + radius * 2, ty + radius), outline=ACCENT, width=max(3, radius // 7))
        draw.line((mx, my, tx, ty), fill=ACCENT, width=max(3, radius // 6))
        draw.polygon([(tx, ty), (tx + side * radius, ty - radius // 3), (tx + side * radius, ty + radius // 3)], fill=ACCENT)
        draw.ellipse((mx - radius, my - radius, mx + radius, my + radius), fill=ACCENT, outline="white", width=max(2, radius // 8))
        draw.text((mx, my), str(index), font=font, fill="white", anchor="mm")
    return image


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--captures", type=Path)
    parser.add_argument("--species", type=Path)
    args = parser.parse_args()
    for directory in [ORIGINAL, CROPPED, ANNOTATED]:
        directory.mkdir(parents=True, exist_ok=True)
    rows = []
    missing = []
    for item in SPECS:
        source = item["source"]
        local = ORIGINAL / (item["id"] + Path(source).suffix.lower())
        if args.captures:
            candidate = (args.species / source.split("/", 1)[1]) if source.startswith("species/") and args.species else args.captures / source
            if candidate.is_file() and not local.is_file():
                shutil.copyfile(candidate, local)
        if not local.is_file():
            missing.append(item["id"])
            continue
        with Image.open(local) as raw:
            width, height = raw.size
            image = raw.convert("RGB")
        left, top, right, bottom = item["crop"]
        image = image.crop((*point((width, height), left, top), *point((width, height), right, bottom)))
        crop_path = CROPPED / (item["id"] + ".png")
        image.save(crop_path, optimize=True)
        annotated_path = ANNOTATED / (item["id"] + ".jpg")
        draw_markers(image, item["markers"]).save(annotated_path, quality=92, subsampling=0)
        platform = {"ai-image-canopy": "AI service", "ai-video": "AI output"}.get(item["id"], "Web")
        viewport = None
        if item["id"].startswith("ipad-"):
            platform, viewport = "Expo Web", [820, 1180]
        elif source.startswith("entry-field/"):
            viewport = [1920, 1080]
        elif source.startswith("roles/"):
            viewport = [1440, 1000]
        rows.append({**item, "original": local.relative_to(ROOT).as_posix(),
                     "annotated": annotated_path.relative_to(ROOT).as_posix(),
                     "cropped": crop_path.relative_to(ROOT).as_posix(),
                     "platform": platform, "viewport_css_pixels": viewport,
                     "capture_date": "2026-12-13", "source_pixels": [width, height],
                     "markers": [dict(number=index, x=x, y=y, label=label) for index, (x, y, label) in enumerate(item["markers"], 1)]})
    if missing:
        parser.error("Missing original figures: " + ", ".join(missing))
    (ROOT / "screenshot-manifest.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Prepared {len(rows)} annotated figures.")


if __name__ == "__main__":
    main()
