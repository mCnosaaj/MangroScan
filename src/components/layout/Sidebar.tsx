import { ChevronDown, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { filterNavigation, findActiveNavigationItem, findNavigationAncestors, navigation, type NavigationItem } from "../../config/navigation";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { BrandLogo } from "../common/BrandLogo";

interface SidebarProps { collapsed: boolean; open: boolean; onClose: () => void; }

const OPEN_GROUPS_KEY = "mangroscan.sidebar.open-groups";

interface FlyoutState {
  item: NavigationItem;
  top: number;
  left: number;
  isPinned: boolean;
}

interface TooltipState {
  label: string;
  top: number;
  left: number;
}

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

  // Collapsed interactive flyout and tooltip state
  const [activeFlyout, setActiveFlyout] = useState<FlyoutState | null>(null);
  const [activeTooltip, setActiveTooltip] = useState<TooltipState | null>(null);
  const flyoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRefs = useRef<Map<string, HTMLElement>>(new Map());
  const flyoutMenuRef = useRef<HTMLDivElement | null>(null);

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

  // Flyout timing & position helpers
  const clearFlyoutTimer = () => {
    if (flyoutTimerRef.current) {
      clearTimeout(flyoutTimerRef.current);
      flyoutTimerRef.current = null;
    }
  };

  const scheduleCloseFlyout = useCallback((delay = 180) => {
    clearFlyoutTimer();
    flyoutTimerRef.current = setTimeout(() => {
      setActiveFlyout((current) => (current?.isPinned ? current : null));
    }, delay);
  }, []);

  const showFlyout = useCallback((item: NavigationItem, pinned = false) => {
    clearFlyoutTimer();
    setActiveTooltip(null);
    const triggerEl = triggerRefs.current.get(item.id);
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const estHeight = 44 + (item.children?.length ?? 0) * 38 + 16;
    const maxTop = window.innerHeight - estHeight - 12;
    const top = Math.max(12, Math.min(rect.top, maxTop));
    const left = rect.right + 10;

    setActiveFlyout({
      item,
      top,
      left,
      isPinned: pinned,
    });
  }, []);

  const handleGroupClick = (item: NavigationItem) => {
    if (collapsed) {
      if (activeFlyout?.item.id === item.id && activeFlyout.isPinned) {
        setActiveFlyout(null);
      } else {
        showFlyout(item, true);
      }
    } else {
      toggleGroup(item.id);
    }
  };

  // Tooltip timing & position helpers
  const clearTooltipTimer = () => {
    if (tooltipTimerRef.current) {
      clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
  };

  const showTooltip = (label: string, id: string) => {
    if (activeFlyout) return;
    clearTooltipTimer();
    const triggerEl = triggerRefs.current.get(id);
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    setActiveTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideTooltip = () => {
    clearTooltipTimer();
    setActiveTooltip(null);
  };

  // Dismiss flyout and tooltip on outside click, Escape key, scroll or window resize
  useEffect(() => {
    if (!activeFlyout && !activeTooltip) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        flyoutMenuRef.current &&
        !flyoutMenuRef.current.contains(target) &&
        ![...triggerRefs.current.values()].some((el) => el.contains(target))
      ) {
        setActiveFlyout(null);
        setActiveTooltip(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveFlyout(null);
        setActiveTooltip(null);
      }
    };

    const handleScrollOrResize = () => {
      setActiveFlyout(null);
      setActiveTooltip(null);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [activeFlyout, activeTooltip]);

  // Reset flyout and tooltip whenever sidebar state switches between expanded and collapsed
  useEffect(() => {
    setActiveFlyout(null);
    setActiveTooltip(null);
  }, [collapsed]);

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
            const isFlyoutOpen = activeFlyout?.item.id === item.id;
            const isParentActive = activeParents.includes(item.id);

            return <div className={`nav-group ${isParentActive ? "nav-group--active" : ""} ${isFlyoutOpen ? "nav-group--flyout-open" : ""}`} key={item.id}>
              <button
                ref={(el) => {
                  if (el) triggerRefs.current.set(item.id, el);
                  else triggerRefs.current.delete(item.id);
                }}
                aria-controls={`nav-${item.id}`}
                aria-expanded={collapsed ? isFlyoutOpen : expanded}
                aria-haspopup={collapsed ? "true" : undefined}
                onClick={() => handleGroupClick(item)}
                onMouseEnter={() => {
                  if (collapsed) showFlyout(item, false);
                }}
                onMouseLeave={() => {
                  if (collapsed) scheduleCloseFlyout(160);
                }}
                title={collapsed ? item.label : undefined}
              >
                {Icon && <Icon size={18}/>}<span>{item.label}</span><ChevronDown className="nav-chevron" size={16}/>
                {collapsed && isParentActive && <span className="nav-group-dot" />}
              </button>
              {expanded && <div className="nav-group__children" id={`nav-${item.id}`}>
                {item.children.map((child) => <Link aria-current={child.id === activeLeafId ? "page" : undefined} className={child.id === activeLeafId ? "active" : undefined} key={child.id} onClick={onClose} to={child.href!}>{child.label}</Link>)}
              </div>}
            </div>;
          }
          return <Link
            ref={(el) => {
              if (el) triggerRefs.current.set(item.id, el);
              else triggerRefs.current.delete(item.id);
            }}
            aria-current={item.id === activeLeafId ? "page" : undefined}
            className={item.id === activeLeafId ? "active" : undefined}
            key={item.id}
            onClick={onClose}
            title={collapsed ? item.label : undefined}
            to={item.href!}
            onMouseEnter={() => {
              if (collapsed) showTooltip(item.label, item.id);
            }}
            onMouseLeave={() => {
              if (collapsed) hideTooltip();
            }}
          >
            {Icon && <Icon size={18}/>}<span>{item.label}</span>
          </Link>;
        })}
      </nav>
    </aside>

    {/* Floating Submenu Portal for Collapsed Navigation Groups */}
    {collapsed && activeFlyout && createPortal(
      <div
        ref={flyoutMenuRef}
        className="sidebar-flyout"
        style={{ top: `${activeFlyout.top}px`, left: `${activeFlyout.left}px` }}
        onMouseEnter={clearFlyoutTimer}
        onMouseLeave={() => scheduleCloseFlyout(160)}
        role="menu"
        aria-label={activeFlyout.item.label}
      >
        <div className="sidebar-flyout__header">
          {activeFlyout.item.icon && <activeFlyout.item.icon size={15} className="sidebar-flyout__header-icon" />}
          <span className="sidebar-flyout__header-title">{activeFlyout.item.label}</span>
        </div>
        <div className="sidebar-flyout__list">
          {activeFlyout.item.children?.map((child) => {
            const isChildActive = child.id === activeLeafId;
            const ChildIcon = child.icon;
            return (
              <Link
                key={child.id}
                to={child.href!}
                className={`sidebar-flyout__item ${isChildActive ? "active" : ""}`}
                role="menuitem"
                aria-current={isChildActive ? "page" : undefined}
                onClick={() => {
                  setActiveFlyout(null);
                  onClose();
                }}
              >
                {ChildIcon ? (
                  <ChildIcon size={14} className="sidebar-flyout__item-icon" />
                ) : (
                  <span className="sidebar-flyout__item-bullet" />
                )}
                <span className="sidebar-flyout__item-label">{child.label}</span>
                {isChildActive && <span className="sidebar-flyout__item-badge" />}
              </Link>
            );
          })}
        </div>
      </div>,
      document.body,
    )}

    {/* Floating Tooltip Portal for Collapsed Single Items */}
    {collapsed && activeTooltip && createPortal(
      <div
        className="sidebar-tooltip"
        style={{ top: `${activeTooltip.top}px`, left: `${activeTooltip.left}px` }}
        role="tooltip"
      >
        {activeTooltip.label}
      </div>,
      document.body,
    )}
  </>;
}
