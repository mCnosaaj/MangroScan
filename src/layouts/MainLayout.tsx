import { useCallback, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Toast } from "../components/common/Toast";
import { Header } from "../components/layout/Header";
import { Sidebar } from "../components/layout/Sidebar";

const SIDEBAR_KEY = "mangroscan.sidebar.collapsed";

export function MainLayout() {
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [navigationCollapsed, setNavigationCollapsed] = useState(
    () => window.localStorage.getItem(SIDEBAR_KEY) === "true",
  );
  const [isOffline, setIsOffline] = useState(() => !window.navigator.onLine);

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 899px)");
    const closeDrawerOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobileNavigationOpen(false);
    };
    media.addEventListener("change", closeDrawerOnDesktop);
    return () => media.removeEventListener("change", closeDrawerOnDesktop);
  }, []);

  const toggleNavigation = useCallback(() => {
    if (window.matchMedia("(max-width: 899px)").matches) {
      setMobileNavigationOpen((current) => !current);
      return;
    }
    setNavigationCollapsed((current) => {
      window.localStorage.setItem(SIDEBAR_KEY, String(!current));
      return !current;
    });
  }, []);

  return (
    <div className={`app-shell ${navigationCollapsed ? "app-shell--collapsed" : ""}`}>
      <Sidebar
        collapsed={navigationCollapsed}
        open={mobileNavigationOpen}
        onClose={() => setMobileNavigationOpen(false)}
      />
      <div className="app-viewport">
        <Header
          mobileNavigationOpen={mobileNavigationOpen}
          navigationCollapsed={navigationCollapsed}
          onNavigationToggle={toggleNavigation}
        />
        <main className="app-main">
          {isOffline ? (
            <section className="enterprise-error" role="alert" style={{ marginBottom: 16 }}>
              <div>
                <strong>Connection interrupted</strong>
                <p>You appear to be offline. Any active upload or request may have been interrupted — please retry once connected.</p>
              </div>
            </section>
          ) : null}
          <Outlet />
        </main>
      </div>
      <Toast />
    </div>
  );
}
