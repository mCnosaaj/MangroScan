import {
  BarChart3,
  CircleHelp,
  ClipboardList,
  LayoutDashboard,
  ListTree,
  Map,
  Microscope,
  Plane,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { Button } from "../common/Button";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const navItems = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard },
  { label: "Map Explorer", path: "/map-explorer", icon: Map },
  { label: "Species Analysis", path: "/species", icon: Microscope },
  { label: "Biomass Data", path: "/biomass", icon: BarChart3 },
  { label: "Field Missions", path: "/missions", icon: ClipboardList },
  { label: "Fleet Manager", path: "/fleet", icon: Plane },
  { label: "Front-end WBS", path: "/wbs", icon: ListTree },
];

export function Sidebar({ open, onClose }: SidebarProps) {
  const { openMissionModal } = useApp();

  return (
    <>
      {open ? (
        <button
          aria-label="Close navigation"
          className="sidebar-scrim"
          onClick={onClose}
          type="button"
        />
      ) : null}
      <aside className={`sidebar ${open ? "sidebar--open" : ""}`}>
        <div className="sidebar__brand">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div>
            <strong>MANGROSCAN</strong>
            <small>Mangrove Monitoring Dashboard</small>
          </div>
          <Button
            aria-label="Close navigation"
            className="sidebar__close"
            icon={<X size={19} />}
            onClick={onClose}
            size="icon"
            variant="ghost"
          />
        </div>

        <nav className="sidebar__nav" aria-label="Primary navigation">
          <span className="sidebar__section-label">Operations</span>
          {navItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              className={({ isActive }) => (isActive ? "active" : undefined)}
              end={path === "/"}
              key={path}
              onClick={onClose}
              to={path}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <Button
            icon={<Plus size={18} />}
            onClick={openMissionModal}
            variant="primary"
          >
            New Mission
          </Button>
          <div className="sidebar__utility">
            <NavLink onClick={onClose} to="/settings">
              <Settings size={18} />
              <span>Settings</span>
            </NavLink>
            <NavLink onClick={onClose} to="/support">
              <CircleHelp size={18} />
              <span>Support</span>
            </NavLink>
          </div>
          <div className="sidebar__system">
            <span className="live-dot" />
            <div>
              <strong>System operational</strong>
              <small>Last sync 2 min ago</small>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
