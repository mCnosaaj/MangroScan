"""Generate the route-level inventory from Web and Expo source plus Laravel seed grants."""

import csv
import re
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
    for fragment, number in {
        "/species": 13,
        "/reports": 14,
        "/exports": 14,
        "/share": 14,
        "/spatial-datasets": 10,
        "/analysis": 9,
        "/validation": 12,
    }.items():
        if fragment in path:
            return number
    return CHAPTERS.get("/" + path.split("/")[1], 2) if "/" in path else 2


def web_rows(permission_map):
    source = (WEB / "src/routes/AppRoutes.tsx").read_text(encoding="utf-8")
    route_re = re.compile(r'<Route path="([^"]+)"\s+element=\{<([\w]+)')
    role_hint = {"/admin": "Administrator", "/research": "Researcher",
                 "/environment": "Environmental Specialist", "/operator": "Drone Operator"}
    gate = ()
    inside = False
    auth = False
    for number, line in enumerate(source.splitlines(), 1):
        if '<RoleRoute' in line:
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
            alias = component in {"Navigate", "ResearchTreesRedirect"}
            yield ["Web", role, component, path, "Redirect" if alias else "Open workspace and permitted actions",
                   permissions or ("Authenticated session" if auth or prefix == "/account" else "Varies by route"),
                   "Record scope and action permissions apply" if auth else "See access procedure",
                   "Alias" if alias else "See workflow evidence", "Source inspection",
                   chapter(path), f"src/routes/AppRoutes.tsx:{number}"]


def mobile_rows():
    mobile = ROOT / "MangroScan Mobile Stable"
    for file in sorted((mobile / "app").rglob("*.tsx")):
        if file.stem.startswith("_") or file.stem == "validation":
            continue
        label = file.stem
        route = "/" if label == "index" else f"/{label}"
        yield ["Expo", "Drone Operator", label, route, "Sign in" if label == "login" else
               "Use the tab and its permitted actions", "Session and action grants",
               "Selected assignment for flight operations", "iPad-oriented browser capture",
               "Source inspection", 7, file.relative_to(mobile).as_posix()]


def main():
    rows = [*web_rows(grants()), *mobile_rows()]
    with (MANUAL / "coverage-matrix.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["platform", "role", "module", "route", "actions", "permissions", "prerequisites",
                         "screenshot", "verification", "chapter", "source"])
        writer.writerows(rows)
    print(f"Inventory contains {len(rows)} route and screen entries.")


if __name__ == "__main__":
    main()
