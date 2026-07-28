import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "../common/Button";
import { FullPageState } from "./FullPageState";

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error("MangroScan render failure", error, info);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <FullPageState
      eyebrow="Application recovery"
      title="Something unexpected happened"
      description="MangroScan could not render this workspace safely. Retry the page or return to the dashboard."
      primaryAction={<Button onClick={() => window.location.reload()}>Retry</Button>}
      secondaryAction={<Button onClick={() => { window.location.href = "/"; }} variant="outline">Return to dashboard</Button>}
    />;
  }
}
