import { useEffect, type PropsWithChildren } from "react";
import { useApp } from "../../context/AppContext";

interface WorkspaceDataGateProps extends PropsWithChildren {
  scope?: "all" | "hardware";
}

export function WorkspaceDataGate({ children, scope = "all" }: WorkspaceDataGateProps) {
  const {
    dataLoading,
    ensureHardwareData,
    ensureWorkspaceData,
    hardwareLoaded,
    workspaceLoaded,
  } = useApp();
  const isHardware = scope === "hardware";
  const loaded = isHardware ? hardwareLoaded : workspaceLoaded;

  useEffect(() => {
    void (isHardware ? ensureHardwareData() : ensureWorkspaceData());
  }, [ensureHardwareData, ensureWorkspaceData, isHardware]);

  if (!loaded) {
    return <div className="route-loading" role="status">
      <span className="loading-orbit" />
      <strong>Preparing this workspace</strong>
      <span>{dataLoading ? "Loading only the records allowed for your role." : "Checking authorized workspace data."}</span>
    </div>;
  }

  return children;
}
