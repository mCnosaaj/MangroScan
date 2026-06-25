import { LifeBuoy } from "lucide-react";
import { useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { Toast } from "../components/common/Toast";
import { Header } from "../components/layout/Header";
import { Sidebar } from "../components/layout/Sidebar";
import { MissionFormModal } from "../components/missions/MissionFormModal";

export function MainLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onMenuClick={() => setSidebarOpen(true)} />
      <main className="app-main">
        <Outlet />
      </main>
      <Button
        aria-label="Open support"
        className="help-fab"
        icon={<LifeBuoy size={21} />}
        onClick={() => navigate("/support")}
        size="icon"
      />
      <MissionFormModal />
      <Toast />
    </div>
  );
}
