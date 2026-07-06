import { Plus } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Button } from "../components/common/Button";
import { Toast } from "../components/common/Toast";
import { Header } from "../components/layout/Header";
import { Sidebar } from "../components/layout/Sidebar";
import { MissionFormModal } from "../components/missions/MissionFormModal";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { canManageSitesMissions } from "../utils/permissions";
export function MainLayout() { const [sidebarOpen,setSidebarOpen]=useState(false); const {dataLoading,openMissionModal}=useApp(); const {profile}=useAuth(); const canCreateMission=canManageSitesMissions(profile?.role); return <div className="app-shell"><Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} /><Header onMenuClick={() => setSidebarOpen(true)} /><main className="app-main">{dataLoading ? <div className="route-loading" role="status"><strong>Loading MangroScan records</strong><span>Fetching missions, sites, flights, AI results, and reference data.</span></div> : <Outlet />}</main>{canCreateMission && <Button aria-label="Create Mission" className="mission-fab" icon={<Plus size={20}/>} onClick={openMissionModal}>Create Mission</Button>}<MissionFormModal/><Toast/></div>; }
