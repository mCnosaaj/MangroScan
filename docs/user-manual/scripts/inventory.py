"""Generate the route-level inventory from Web and Expo source plus Laravel seed grants."""

import csv
import json
import re
from collections import defaultdict
from pathlib import Path

MANUAL = Path(__file__).resolve().parents[1]
WEB = MANUAL.parents[1]
ROOT = WEB.parent
ROLES = {
    "system_administrator": "Administrator",
    "researcher": "Researcher",
    "environmental_specialist": "Environmental Specialist",
    "drone_operator": "Drone Operator",
}
CHAPTERS = {
    "/admin": 5,
    "/research": 6,
    "/environment": 12,
    "/operator": 8,
    "/results": 9,
}
WEB_ACTIONS = {
    "LoginPage": "Sign in or open registration and password recovery",
    "AdminLoginPage": "Sign in through the administration access page",
    "RegisterOrganizationPage": "Submit an institutional registration request",
    "RegisterUserPage": "Search for an organization and request membership",
    "ForgotPasswordPage": "Request a password reset email",
    "ResetPasswordPage": "Set a new password with the reset link",
    "ActivateAccountPage": "Activate an approved account from its link",
    "UnauthorizedPage": "Review the access-denied state and return to permitted navigation",
    "PublicSharedMission": "Open the mission evidence made available by a valid link",
    "AccountSettings": "Review profile and session security settings",
    "AdminDashboard": "Review telemetry and open authorized administration modules",
    "SensorCalibrations": "List calibrations and manage records for eligible sensors",
    "UsersDirectory": "Search users, inspect accounts and decide membership requests",
    "OrganizationsDirectory": "Inspect organizations and decide institutional requests",
    "RolesDirectory": "Inspect role grants and review or confirm authorized changes",
    "PermissionsDirectory": "Review permission definitions and scope",
    "AIManagement": "Inspect AI service health, registered models and versions",
    "ProcessingJobs": "Review job status, source and failure details",
    "Audit": "Filter and inspect audit events",
    "Sites": "Browse survey sites and open scoped site actions",
    "SurveySiteWorkspace": "Inspect survey site details, map and linked records",
    "SiteGeometryManagement": "Draw, review or edit the boundary or monitoring plot",
    "MissionIndex": "Filter missions and inspect flight or resource summaries",
    "MissionWorkspace": "Review mission progress, assignments, resources and evidence",
    "RoleDashboard": "Review role-scoped summaries and open relevant workspaces",
    "MissionStatusGuard": "Inspect mission scientific results when the mission is eligible",
    "Analysis": "Filter scientific evidence by analysis, mission and flight",
    "SurveySiteCreate": "Enter site details and confirm planning geometry",
    "ResearcherMissionCreate": "Record mission scope and plan flights by mode",
    "TreeResultDetail": "Inspect source, prediction and reviewed scientific fields",
    "ConfidenceReview": "Review confidence flags and open eligible evidence actions",
    "ResearcherCapturedAssets": "Inspect media, preview files and open permitted upload or processing actions",
    "SpatialDatasetWorkspace": "Inspect source scan, panorama, tree segments and available measurements",
    "ValidationIndex": "Locate validation sessions and inspect eligible records",
    "ValidationWorkspace": "Match field evidence and review, correct or complete a session when granted",
    "ValidationCreate": "Choose the mission, scope, date and method for a new session",
    "Reports": "Open available report records, authoring or export controls",
    "ShareLinks": "Create or revoke an authorized mission share link",
    "SpeciesReference": "Search species, review photographs and manage eligible records",
    "OperatorDashboard": "Open assigned flights, readiness, capture or fleet workspaces",
    "MissionApprovals": "Inspect readiness and record an eligible mission decision",
    "FlightWorkspace": "Inspect the flight, checklist states and related captures",
    "NotFoundPage": "Return from an unavailable route",
}
MOBILE_ACTIONS = {
    "login": "Enter field credentials and sign in",
    "index": "Inspect current assignment and open the assigned flight",
    "missions": "Review assigned missions, planning details and flight actions",
    "checklists": "Open, complete and save assigned preflight or post-flight checks",
    "uploads": "Check readiness and select, prepare or queue eligible media files",
    "sync": "Inspect connection and outbox, sync or retry any eligible items",
    "settings": "Inspect session, local storage and app settings, or log out",
}


def grants():
    text = (ROOT / "mangroscan-api/database/seeders/RbacSeedData.php").read_text(encoding="utf-8")
    seed = text.split("public const ROLE_PERMISSIONS", 1)[1].split("public const", 1)[0]
    return {
        role: set(re.findall(r"'([\w.]+)'", match.group(1))) if (
            match := re.search(rf"'{role}'\s*=>\s*\[(.*?)\]", seed, re.S)
        ) else set()
        for role in ROLES
    }


def chapter(path):
    if path.startswith("/missions/"):
        return 8
    if path in {"/not-found", "/unauthorized"}:
        return 15
    for fragment, number in {
        "/species/": 13,
        "/reports": 14,
        "/exports": 14,
        "/share": 14,
        "/spatial-datasets": 10,
        "/analysis": 9,
        "/research/trees": 9,
        "/research/captured-assets": 9,
        "/confidence": 12,
        "/validation": 12,
    }.items():
        if fragment in path:
            return number
    return CHAPTERS.get("/" + path.split("/")[1], 2) if "/" in path else 2


def web_action(path, component):
    if component in {"Navigate", "ResearchTreesRedirect"}:
        return "Redirect"
    if component == "WorkspaceDataGate":
        if "/hardware/drones" in path or path.endswith("/fleet"):
            return "Inspect aircraft availability and permitted equipment actions"
        if "/hardware/sensors" in path:
            return "Inspect sensors and manage authorized equipment records"
        if path.endswith("/team"):
            return "Review the assigned mission team"
        if path.endswith("/resources"):
            return "Review resources and assignment availability"
        return "Review flight records and permitted operational actions"
    return WEB_ACTIONS[component]


def evidence_index():
    manifest = MANUAL / "screenshot-manifest.json"
    by_route = defaultdict(list)
    if manifest.is_file():
        for entry in json.loads(manifest.read_text(encoding="utf-8")):
            by_route[entry["platform"], entry["route"]].append(entry["id"])
    return by_route


def web_rows(permission_map, evidence):
    source = (WEB / "src/routes/AppRoutes.tsx").read_text(encoding="utf-8")
    route_re = re.compile(r'<Route path="([^"]+)"\s+element=\{<([\w]+)')
    role_hint = {"/admin": "Administrator", "/research": "Researcher",
                 "/environment": "Environmental Specialist", "/operator": "Drone Operator"}
    gate = ()
    inside = False
    auth = False
    for number, line in enumerate(source.splitlines(), 1):
        if '<ProtectedRoute' in line:
            auth = True
        elif line == "    </Route>":
            auth = False
        elif '<RoleRoute' in line:
            gate = ("role:system_administrator",)
            inside = True
            auth = True
        elif '<PermissionRoute' in line:
            gate = tuple(re.findall(r'"([a-z_]+\.[a-z_]+)"', line))
            inside = True
            auth = True
        elif line.strip() == "</Route>":
            inside = False
            gate = ()
        for path, component in route_re.findall(line):
            if path == "*":
                continue
            prefix = "/" + path.split("/")[1]
            permissions = " ".join(gate) if inside else ""
            permitted = [ROLES[key] for key, values in permission_map.items() if set(gate) <= values]
            role = role_hint.get(prefix) or ("; ".join(permitted) if auth else "Public")
            action = web_action(path, component)
            figures = evidence["Web", path.removesuffix("/*").replace(":speciesId?", ":speciesId")]
            yield ["Web", role, component, path, action,
                   permissions or ("Authenticated session" if auth else "Public route"),
                   "Record scope and action permissions apply" if auth else "See access procedure",
                   ", ".join(figures) if figures else ("Alias" if action == "Redirect" else "See workflow evidence"),
                   "Source and UI captured" if figures else "Source inspection",
                   chapter(path), f"src/routes/AppRoutes.tsx:{number}"]


def mobile_rows(evidence):
    mobile = ROOT / "MangroScan Mobile Stable"
    for file in sorted((mobile / "app").rglob("*.tsx")):
        if file.stem.startswith("_") or file.stem == "validation":
            continue
        label = file.stem
        route = "/" if label == "index" else f"/{label}"
        figures = evidence["Expo Web", route]
        yield ["Expo", "Drone Operator", label, route, MOBILE_ACTIONS[label],
               "Public route" if label == "login" else "Session and action grants",
               "Eligible field account" if label == "login" else "Selected assignment for flight operations",
               ", ".join(figures), "Expo Web captured" if figures else "Source inspection",
               7, file.relative_to(mobile).as_posix()]


def main():
    evidence = evidence_index()
    rows = [*web_rows(grants(), evidence), *mobile_rows(evidence)]
    with (MANUAL / "coverage-matrix.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["platform", "role", "module", "route", "actions", "permissions", "prerequisites",
                         "screenshot", "verification", "chapter", "source"])
        writer.writerows(rows)
    print(f"Inventory contains {len(rows)} route and screen entries.")


if __name__ == "__main__":
    main()
