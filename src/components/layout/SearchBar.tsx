import { FileSearch, MapPinned, Plane, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { Button } from "../common/Button";

const pages = [
  { label: "Dashboard", path: "/" },
  { label: "Map Explorer", path: "/map-explorer" },
  { label: "Species Analysis", path: "/species" },
  { label: "Biomass Data", path: "/biomass" },
  { label: "Field Missions", path: "/missions" },
  { label: "Fleet Manager", path: "/fleet" },
  { label: "Front-end WBS", path: "/wbs" },
  { label: "Settings", path: "/settings" },
  { label: "Support", path: "/support" },
];

export function SearchBar() {
  const navigate = useNavigate();
  const { drones, missions } = useApp();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    const pageMatches = pages
      .filter((page) => page.label.toLowerCase().includes(normalized))
      .map((page) => ({ ...page, type: "Page" }));
    const missionMatches = missions
      .filter((mission) =>
        `${mission.name} ${mission.location} ${mission.id}`
          .toLowerCase()
          .includes(normalized),
      )
      .slice(0, 3)
      .map((mission) => ({
        label: mission.name,
        path: "/missions",
        type: "Mission",
      }));
    const droneMatches = drones
      .filter((drone) =>
        `${drone.id} ${drone.model}`.toLowerCase().includes(normalized),
      )
      .slice(0, 3)
      .map((drone) => ({
        label: `${drone.id} · ${drone.model}`,
        path: "/fleet",
        type: "Drone",
      }));
    return [...pageMatches, ...missionMatches, ...droneMatches].slice(0, 7);
  }, [drones, missions, query]);

  const selectResult = (path: string) => {
    navigate(path);
    setQuery("");
    setFocused(false);
  };

  return (
    <div
      className="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <Search className="search__icon" size={18} />
      <input
        aria-label="Search missions, drones, and pages"
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setFocused(true)}
        placeholder="Search missions, drones, pages..."
        type="search"
        value={query}
      />
      {query ? (
        <Button
          aria-label="Clear search"
          icon={<X size={15} />}
          onClick={() => setQuery("")}
          size="icon"
          variant="ghost"
        />
      ) : null}
      {focused && query ? (
        <div className="search-results">
          {results.length ? (
            results.map((result) => {
              const Icon =
                result.type === "Mission"
                  ? MapPinned
                  : result.type === "Drone"
                    ? Plane
                    : FileSearch;
              return (
                <button
                  key={`${result.type}-${result.label}`}
                  onClick={() => selectResult(result.path)}
                  type="button"
                >
                  <Icon size={16} />
                  <span>
                    <strong>{result.label}</strong>
                    <small>{result.type}</small>
                  </span>
                </button>
              );
            })
          ) : (
            <p>No matching operations found.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
