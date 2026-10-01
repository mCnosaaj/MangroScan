import {
  FileSearch,
  MapPin,
  MapPinned,
  Plane,
  Search,
  Users,
  X,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useApp } from "../../context/AppContext";
import { surveyPlanningApi } from "../../api/surveyPlanning";
import { operationsApi } from "../../api/operations";
import { hardwareApi } from "../../api/hardware";
import { adminAccessApi } from "../../api/adminAccess";
import { Button } from "../common/Button";

interface SearchItem {
  id: string;
  label: string;
  sublabel?: string;
  path: string;
  type: "Page" | "Site" | "Mission" | "Drone" | "User";
}

interface PageDef {
  label: string;
  path: string;
  permission?: string;
}

const PAGE_MODULES: PageDef[] = [
  { label: "Dashboard", path: "/" },
  { label: "Survey Sites", path: "/survey-sites", permission: "sites.read" },
  { label: "Missions", path: "/missions", permission: "missions.read" },
  { label: "Flight Sessions", path: "/flight-sessions", permission: "flights.read" },
  { label: "Captured Data", path: "/captured-data", permission: "media.read" },
  { label: "AI Processing", path: "/ai-processing", permission: "processing_jobs.manage" },
  { label: "Tree Observations", path: "/tree-observations", permission: "results.read" },
  { label: "Species Classification", path: "/species-classification", permission: "results.read" },
  { label: "Height & Age Estimates", path: "/height-age", permission: "results.read" },
  { label: "Geospatial Map", path: "/geospatial-map", permission: "results.read" },
  { label: "Field Validation", path: "/field-validation", permission: "validation.read" },
  { label: "Accuracy Metrics", path: "/accuracy-metrics", permission: "results.read" },
  { label: "Reports & Exports", path: "/reports-exports", permission: "reports.read" },
  { label: "Drones & Sensors", path: "/hardware", permission: "drones.read" },
  { label: "Users & Roles", path: "/users-roles", permission: "users.manage" },
  { label: "AI Infrastructure", path: "/admin/ai-services", permission: "ai_services.manage" },
  { label: "Audit Logs", path: "/audit-logs", permission: "audit.read" },
  { label: "Settings", path: "/settings", permission: "settings.manage" },
];

export function SearchBar() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { drones, missions, surveySites } = useApp();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [apiResults, setApiResults] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const searchTimeoutRef = useRef<number | null>(null);

  const permissions = useMemo(() => profile?.permissions ?? [], [profile?.permissions]);

  // Authorized pages filtered by user permissions
  const authorizedPages = useMemo(() => {
    return PAGE_MODULES.filter((page) => {
      if (!page.permission) return true;
      return permissions.includes(page.permission);
    });
  }, [permissions]);

  // Local matching pages and in-memory resources
  const localResults = useMemo<SearchItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const pageMatches: SearchItem[] = authorizedPages
      .filter((p) => p.label.toLowerCase().includes(q))
      .map((p) => ({
        id: `page-${p.path}`,
        label: p.label,
        path: p.path,
        type: "Page",
      }));

    const canReadMissions = permissions.includes("missions.read");
    const missionMatches: SearchItem[] = canReadMissions
      ? missions
          .filter((m) => `${m.title} ${m.siteName} ${m.code}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((m) => ({
            id: `mission-${m.id}`,
            label: `${m.code} · ${m.title}`,
            sublabel: m.siteName,
            path: "/missions",
            type: "Mission",
          }))
      : [];

    const canReadDrones = permissions.includes("drones.read");
    const droneMatches: SearchItem[] = canReadDrones
      ? drones
          .filter((d) => `${d.id} ${d.name} ${d.model} ${d.serialNumber}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((d) => ({
            id: `drone-${d.id}`,
            label: `${d.name} (${d.model || "Drone"})`,
            sublabel: d.serialNumber || undefined,
            path: "/hardware",
            type: "Drone",
          }))
      : [];

    const canReadSites = permissions.includes("sites.read");
    const siteMatches: SearchItem[] = canReadSites
      ? surveySites
          .filter((s) => `${s.code} ${s.name} ${s.city} ${s.province}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((s) => ({
            id: `site-${s.id}`,
            label: `${s.code} · ${s.name}`,
            sublabel: `${s.city}, ${s.province}`,
            path: "/survey-sites",
            type: "Site",
          }))
      : [];

    return [...pageMatches, ...siteMatches, ...missionMatches, ...droneMatches];
  }, [authorizedPages, drones, missions, permissions, query, surveySites]);

  // Debounced live API backend query
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      setApiResults([]);
      setLoading(false);
      return;
    }

    if (searchTimeoutRef.current) {
      window.clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = window.setTimeout(async () => {
      setLoading(true);
      const results: SearchItem[] = [];

      try {
        const promises: Promise<void>[] = [];

        // Search Sites if permitted
        if (permissions.includes("sites.read")) {
          promises.push(
            surveyPlanningApi
              .listSites({ search: trimmed, per_page: 3 })
              .then((sites) => {
                sites.forEach((site) => {
                  results.push({
                    id: `api-site-${site.site_id}`,
                    label: `${site.site_code} · ${site.site_name}`,
                    sublabel: `${site.city_municipality}, ${site.province}`,
                    path: "/survey-sites",
                    type: "Site",
                  });
                });
              })
              .catch(() => {}),
          );
        }

        // Search Missions if permitted
        if (permissions.includes("missions.read")) {
          promises.push(
            operationsApi
              .listMissions({ search: trimmed, per_page: 3 })
              .then((missionsList) => {
                missionsList.forEach((m) => {
                  results.push({
                    id: `api-mission-${m.mission_id}`,
                    label: `${m.mission_code} · ${m.mission_title}`,
                    sublabel: m.status,
                    path: "/missions",
                    type: "Mission",
                  });
                });
              })
              .catch(() => {}),
          );
        }

        // Search Drones if permitted
        if (permissions.includes("drones.read")) {
          promises.push(
            hardwareApi
              .listDrones({ search: trimmed, per_page: 3 })
              .then((dronesList) => {
                dronesList.forEach((d) => {
                  results.push({
                    id: `api-drone-${d.drone_id}`,
                    label: `${d.drone_name} (${d.model || "Aircraft"})`,
                    sublabel: d.serial_number || undefined,
                    path: "/hardware",
                    type: "Drone",
                  });
                });
              })
              .catch(() => {}),
          );
        }

        // Search Users if permitted
        if (permissions.includes("users.manage")) {
          promises.push(
            adminAccessApi
              .listUsers({ search: trimmed, per_page: 3 })
              .then((usersList) => {
                usersList.forEach((u) => {
                  const fullName = [u.first_name, u.middle_name, u.last_name]
                    .filter(Boolean)
                    .join(" ");
                  results.push({
                    id: `api-user-${u.user_id}`,
                    label: fullName || u.email,
                    sublabel: u.email,
                    path: "/users-roles",
                    type: "User",
                  });
                });
              })
              .catch(() => {}),
          );
        }

        await Promise.all(promises);
        setApiResults(results);
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      if (searchTimeoutRef.current) {
        window.clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [permissions, query]);

  // Combine and deduplicate
  const combinedResults = useMemo(() => {
    const seen = new Set<string>();
    const merged: SearchItem[] = [];

    // Local matches first
    for (const item of localResults) {
      const key = `${item.type}:${item.label.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }

    // API matches next
    for (const item of apiResults) {
      const key = `${item.type}:${item.label.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }

    return merged.slice(0, 8);
  }, [apiResults, localResults]);

  const select = (path: string) => {
    navigate(path);
    setQuery("");
    setFocused(false);
  };

  const getIcon = (type: SearchItem["type"]): LucideIcon => {
    switch (type) {
      case "Site":
        return MapPin;
      case "Mission":
        return MapPinned;
      case "Drone":
        return Plane;
      case "User":
        return Users;
      default:
        return FileSearch;
    }
  };

  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <Search className="search__icon" size={18} />
      <input
        aria-label="Search MangroScan modules and records"
        placeholder="Search modules, sites, missions, equipment..."
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setFocused(true)}
      />
      {loading ? (
        <span style={{ display: "inline-flex", alignItems: "center", marginRight: 6 }}>
          <Loader2 size={14} className="avatar-spin" style={{ color: "var(--text-muted)" }} />
        </span>
      ) : null}
      {query ? (
        <Button
          aria-label="Clear search"
          icon={<X size={15} />}
          size="icon"
          variant="ghost"
          onClick={() => {
            setQuery("");
            setApiResults([]);
          }}
        />
      ) : null}

      {focused && query.trim() ? (
        <div className="search-results">
          {combinedResults.length ? (
            combinedResults.map((r) => {
              const Icon = getIcon(r.type);
              return (
                <button key={r.id} onClick={() => select(r.path)} type="button">
                  <Icon size={16} />
                  <span>
                    <strong>{r.label}</strong>
                    {r.sublabel ? (
                      <small style={{ display: "block", color: "var(--text-muted)" }}>
                        {r.sublabel} · {r.type}
                      </small>
                    ) : (
                      <small>{r.type}</small>
                    )}
                  </span>
                </button>
              );
            })
          ) : (
            <p>
              {loading ? "Searching authorized records…" : "No matching MangroScan records."}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
