import { Bell, ChevronDown, KeyRound, LogOut, Menu, Sliders, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { ROLE_LABEL } from "../../lib/authz";
import { SearchBar } from "./SearchBar";
import { NotificationPanel } from "../notifications/NotificationPanel";
import { resolveStorageUrl } from "../../utils/storage";

interface HeaderProps {
  mobileNavigationOpen: boolean;
  navigationCollapsed: boolean;
  onNavigationToggle: () => void;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Header({ mobileNavigationOpen, navigationCollapsed, onNavigationToggle }: HeaderProps) {
  const navigate = useNavigate();
  const {
    markNotificationRead,
    notifications,
    notificationsError,
    notificationsLoading,
    notificationsUnreadCount,
    refreshNotifications,
  } = useApp();
  const { profile, signOut } = useAuth();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileViewport, setMobileViewport] = useState(() => window.matchMedia("(max-width: 899px)").matches);
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const notificationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const unreadCount = notificationsUnreadCount;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 899px)");
    const updateViewport = (event: MediaQueryListEvent) => setMobileViewport(event.matches);
    media.addEventListener("change", updateViewport);
    return () => media.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (!notificationOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationOpen(false);
        notificationTriggerRef.current?.focus();
      }
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !notificationRef.current?.contains(event.target)) {
        setNotificationOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [notificationOpen]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [accountOpen]);

  const toggleNotifications = () => {
    const nextOpen = !notificationOpen;
    setNotificationOpen(nextOpen);
    if (nextOpen) void refreshNotifications();
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
        <Button
          aria-controls="primary-navigation"
          aria-expanded={mobileViewport ? mobileNavigationOpen : !navigationCollapsed}
          aria-label={mobileViewport ? (mobileNavigationOpen ? "Close navigation" : "Open navigation") : navigationCollapsed ? "Expand navigation" : "Collapse navigation"}
          className="topbar__menu"
          icon={<Menu size={20} />}
          onClick={onNavigationToggle}
          title={mobileViewport ? (mobileNavigationOpen ? "Close navigation" : "Open navigation") : navigationCollapsed ? "Expand navigation" : "Collapse navigation"}
          size="icon"
          variant="ghost"
        />
        <SearchBar />
      </div>

      <div className="topbar__right">
        <div className="notification-control" ref={notificationRef}>
          <Button
            aria-controls="notification-panel"
            aria-expanded={notificationOpen}
            aria-label={notificationOpen
              ? "Close notifications"
              : `Open notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            icon={<Bell size={19} />}
            onClick={toggleNotifications}
            ref={notificationTriggerRef}
            size="icon"
            variant="ghost"
          />
          {unreadCount ? <span aria-hidden="true" className="notification-count">{unreadCount}</span> : null}
          {notificationOpen ? (
            <div id="notification-panel">
              <NotificationPanel
                error={notificationsError}
                loading={notificationsLoading}
                notifications={notifications}
                onClose={() => setNotificationOpen(false)}
                onMarkRead={markNotificationRead}
                onRetry={() => void refreshNotifications()}
              />
            </div>
          ) : null}
        </div>
        <div className="account-control" ref={accountRef}>
          <button
            aria-controls="account-menu"
            aria-expanded={accountOpen}
            aria-haspopup="menu"
            className="operator account-trigger"
            onClick={() => setAccountOpen((current) => !current)}
            ref={accountTriggerRef}
            type="button"
          >
            <span className="operator__avatar" aria-hidden="true">
              {profile?.avatarUrl || profile?.avatar ? (
                <img
                  src={profile.avatarUrl || resolveStorageUrl(profile.avatar)}
                  alt={profile.name || "Profile"}
                  className="operator__avatar-img"
                />
              ) : (
                initials(profile?.name || "?")
              )}
            </span>
            <span className="operator__identity">
              <strong>{profile?.name || "Loading..."}</strong>
              <small>{profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " ")) : ""}</small>
            </span>
            <ChevronDown aria-hidden="true" className="account-trigger__chevron" size={15} />
          </button>
          {accountOpen ? <div className="account-menu" id="account-menu" role="menu">
            <div className="account-menu__identity">
              <strong>{profile?.name || "MangroScan account"}</strong>
              <span>{profile?.email || profile?.organization || "Authenticated account"}</span>
            </div>
            <button onClick={() => { setAccountOpen(false); navigate("/account"); }} role="menuitem" type="button">
              <span className="account-menu__icon"><UserRound size={16} /></span>
              <span><strong>Account</strong><small>Identity and organization</small></span>
            </button>
            <button onClick={() => { setAccountOpen(false); navigate("/account/settings"); }} role="menuitem" type="button">
              <span className="account-menu__icon"><Sliders size={16} /></span>
              <span><strong>Preferences</strong><small>Display and theme</small></span>
            </button>
            <button onClick={() => { setAccountOpen(false); navigate("/change-password"); }} role="menuitem" type="button">
              <span className="account-menu__icon"><KeyRound size={16} /></span>
              <span><strong>Security</strong><small>Change your password</small></span>
            </button>
            <button className="account-menu__signout" onClick={() => void signOut()} role="menuitem" type="button">
              <span className="account-menu__icon"><LogOut size={16} /></span>
              <span><strong>Sign out</strong><small>End this MangroScan session</small></span>
            </button>
          </div> : null}
        </div>
      </div>
    </header>
  );
}
