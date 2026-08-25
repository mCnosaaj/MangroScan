import { useEffect, type PropsWithChildren } from "react";
import { useApp } from "../../context/AppContext";

export function WorkspaceDataGate({ children }: PropsWithChildren) {
  const { dataLoading, ensureWorkspaceData, workspaceLoaded } = useApp();

  useEffect(() => {
    void ensureWorkspaceData();
  }, [ensureWorkspaceData]);

  if (!workspaceLoaded) {
    return <div className="route-loading" role="status">
      <span className="loading-orbit" />
      <strong>Preparing this workspace</strong>
      <span>{dataLoading ? "Loading only the records allowed for your role." : "Checking authorized workspace data."}</span>
    </div>;
  }

  return children;
}
