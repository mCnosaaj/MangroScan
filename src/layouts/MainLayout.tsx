import { useCallback, useState } from "react";
import { Outlet } from "react-router-dom";
import { Toast } from "../components/common/Toast";
import { Header } from "../components/layout/Header";
import { Sidebar } from "../components/layout/Sidebar";
import { useApp } from "../context/AppContext";

const SIDEBAR_KEY = "mangroscan.sidebar.collapsed";

export function MainLayout() {
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [navigationCollapsed, setNavigationCollapsed] = useState(
    () => window.localStorage.getItem(SIDEBAR_KEY) === "true",
  );
  const { dataLoading } = useApp();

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
          navigationCollapsed={navigationCollapsed}
          onNavigationToggle={toggleNavigation}
        />
        <main className="app-main">
          {dataLoading ? (
            <div className="route-loading" role="status">
              <span className="loading-orbit" />
              <strong>Preparing your workspace</strong>
              <span>Synchronizing authorized MangroScan records.</span>
            </div>
          ) : <Outlet />}
        </main>
      </div>
      <Toast />
    </div>
  );
}
