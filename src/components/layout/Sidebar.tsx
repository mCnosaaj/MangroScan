import { ChevronDown, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { filterNavigation, findActiveNavigationItem, findNavigationAncestors, navigation } from "../../config/navigation";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { BrandLogo } from "../common/BrandLogo";

interface SidebarProps { collapsed: boolean; open: boolean; onClose: () => void; }

const OPEN_GROUPS_KEY = "mangroscan.sidebar.open-groups";

export function Sidebar({ collapsed, open, onClose }: SidebarProps) {
  const { profile } = useAuth();
  const location = useLocation();
  const items = useMemo(
    () => filterNavigation(navigation, profile?.role ?? null, profile?.permissions ?? []),
    [profile?.permissions, profile?.role],
  );
  const activeLeafId = useMemo(() => findActiveNavigationItem(location.pathname, items), [items, location.pathname]);
  const activeParents = useMemo(() => findNavigationAncestors(items, activeLeafId), [activeLeafId, items]);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) ?? "[]") as string[]); }
    catch { return new Set(); }
  });

  useEffect(() => {
    setOpenGroups((current) => {
      const next = new Set(current);
      activeParents.forEach((id) => next.add(id));
      localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify([...next]));
      return next;
    });
  }, [activeParents]);
  const toggleGroup = (groupId: string) => setOpenGroups((current) => {
    const next = new Set(current);
    if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
    localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify([...next]));
    return next;
  });
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", close); };
  }, [onClose, open]);

  return <>
    {open && <button aria-label="Close navigation" className="sidebar-scrim" onClick={onClose} />}
    <aside className={`sidebar ${open ? "sidebar--open" : ""} ${collapsed ? "sidebar--collapsed" : ""}`} id="primary-navigation">
      <div className="sidebar__brand">
        <BrandLogo variant="adaptive"/>
        <Button aria-label="Close navigation" className="sidebar__close" icon={<X size={19}/>} onClick={onClose} size="icon" variant="ghost" />
      </div>
      <nav className="sidebar__nav" aria-label="Primary navigation">
        {items.map((item) => {
          const Icon = item.icon;
          if (item.children) {
            const expanded = openGroups.has(item.id);
            return <div className={`nav-group ${activeParents.includes(item.id) ? "nav-group--active" : ""}`} key={item.id}>
              <button aria-controls={`nav-${item.id}`} aria-expanded={expanded} onClick={() => toggleGroup(item.id)} title={collapsed ? item.label : undefined}>
                {Icon && <Icon size={18}/>}<span>{item.label}</span><ChevronDown className="nav-chevron" size={16}/>
              </button>
              {expanded && <div className="nav-group__children" id={`nav-${item.id}`}>
                {item.children.map((child) => <Link aria-current={child.id === activeLeafId ? "page" : undefined} className={child.id === activeLeafId ? "active" : undefined} key={child.id} onClick={onClose} to={child.href!}>{child.label}</Link>)}
              </div>}
            </div>;
          }
          return <Link aria-current={item.id === activeLeafId ? "page" : undefined} className={item.id === activeLeafId ? "active" : undefined} key={item.id} onClick={onClose} title={collapsed ? item.label : undefined} to={item.href!}>
            {Icon && <Icon size={18}/>}<span>{item.label}</span>
          </Link>;
        })}
      </nav>
    </aside>
  </>;
}
