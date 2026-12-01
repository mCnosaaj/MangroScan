import { useState } from "react";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Cpu,
  Database,
  HardDrive,
  Layers,
  Server,
  Sparkles,
} from "lucide-react";
import { usePlatform } from "../../context/PlatformContext";

interface SystemHealthWidgetProps {
  compact?: boolean;
  className?: string;
}

export function SystemHealthWidget({ compact = false, className = "" }: SystemHealthWidgetProps) {
  const { checking, fastApiHealth, serviceStatus, overallStatus, refresh } = usePlatform();
  const [expanded, setExpanded] = useState(false);

  const getStatusColor = (status: "operational" | "degraded" | "disabled" | "offline") => {
    switch (status) {
      case "operational":
        return "var(--green, #10b981)";
      case "degraded":
        return "var(--amber, #f59e0b)";
      case "disabled":
        return "#6b7280";
      case "offline":
        return "var(--danger, #ef4444)";
    }
  };

  const getStatusBadge = (status: "operational" | "degraded" | "disabled" | "offline") => {
    switch (status) {
      case "operational":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: "#059669",
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              padding: "2px 8px",
              borderRadius: 999,
            }}
          >
            <CheckCircle2 size={12} /> Operational
          </span>
        );
      case "degraded":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: "#d97706",
              backgroundColor: "rgba(245, 158, 11, 0.12)",
              padding: "2px 8px",
              borderRadius: 999,
            }}
          >
            <AlertTriangle size={12} /> Degraded
          </span>
        );
      case "disabled":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: "#4b5563",
              backgroundColor: "rgba(107, 114, 128, 0.12)",
              padding: "2px 8px",
              borderRadius: 999,
            }}
          >
            <Activity size={12} /> Detection-Only
          </span>
        );
      case "offline":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: "#dc2626",
              backgroundColor: "rgba(239, 68, 68, 0.12)",
              padding: "2px 8px",
              borderRadius: 999,
            }}
          >
            <XCircle size={12} /> Offline
          </span>
        );
    }
  };

  const serviceItems = [
    {
      name: "Core API",
      desc: "Core API Engine v11",
      icon: Server,
      status: serviceStatus.api,
    },
    {
      name: "Relational Database",
      desc: "PostgreSQL 16 Engine",
      icon: Database,
      status: serviceStatus.database,
    },
    {
      name: "File Storage",
      desc: "Local / S3 Media Storage",
      icon: HardDrive,
      status: serviceStatus.storage,
    },
    {
      name: "Background Queue",
      desc: "Asynchronous Worker",
      icon: Layers,
      status: serviceStatus.queue,
    },
    {
      name: "FastAPI Inference Node",
      desc: fastApiHealth?.version ? `v${fastApiHealth.version} Uvicorn` : "Inference Node",
      icon: Cpu,
      status: serviceStatus.fastApi,
    },
    {
      name: fastApiHealth?.microservices?.yolo_detection?.architecture
        ? `YOLO26 Tree Segmentation (${fastApiHealth.microservices.yolo_detection.architecture})`
        : "YOLO26 Tree Segmentation",
      desc: fastApiHealth?.microservices?.yolo_detection?.name
        ? `${fastApiHealth.microservices.yolo_detection.name} (${fastApiHealth.microservices.yolo_detection.task || fastApiHealth.microservices.yolo_detection.runtime || "PyTorch"})`
        : fastApiHealth?.models_loaded?.detection
          ? "models/yolo26_mangrove_seg.pt (PyTorch Instance Segmentation)"
          : "Unloaded",
      icon: Sparkles,
      status: serviceStatus.yoloDetection,
    },
    {
      name: "Species Classification",
      desc: fastApiHealth?.microservices?.species_classification?.loaded
        ? `${fastApiHealth.microservices.species_classification.name} (${fastApiHealth.microservices.species_classification.runtime || fastApiHealth.microservices.species_classification.device || "PyTorch"}${
            fastApiHealth.microservices.species_classification.classes_count
              ? ` · ${fastApiHealth.microservices.species_classification.classes_count} taxa`
              : ""
          })`
        : fastApiHealth?.models_loaded?.classification || serviceStatus.speciesClassification === "operational"
          ? "Integrated via YOLO26-Seg (PyTorch)"
          : serviceStatus.speciesClassification === "disabled"
            ? "Optional model not configured"
            : "Unloaded",
      icon: Activity,
      status: serviceStatus.speciesClassification,
    },
  ];

  if (compact) {
    return (
      <div className={`system-health-compact ${className}`} style={{ position: "relative", display: "inline-block" }}>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 10px",
            borderRadius: 6,
            border: "1px solid var(--border, #e5e7eb)",
            backgroundColor: "var(--surface, #ffffff)",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 500,
            color: "var(--text, #374151)",
          }}
          title="Click to view microservice health telemetry"
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              backgroundColor: getStatusColor(overallStatus),
              display: "inline-block",
            }}
          />
          <span>System Status:</span>
          <strong style={{ textTransform: "capitalize" }}>{overallStatus}</strong>
        </button>

        {expanded && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              right: 0,
              marginTop: 6,
              width: 320,
              padding: 16,
              borderRadius: 8,
              backgroundColor: "var(--surface, #ffffff)",
              border: "1px solid var(--border, #e5e7eb)",
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)",
              zIndex: 100,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <strong style={{ fontSize: 13, color: "var(--text, #111827)" }}>Service Health Telemetry</strong>
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={checking}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-muted, #6b7280)",
                  padding: 4,
                  display: "flex",
                  alignItems: "center",
                }}
                title="Refresh Status"
              >
                <RefreshCw size={13} className={checking ? "avatar-spin" : ""} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {serviceItems.map((svc) => {
                const Icon = svc.icon;
                return (
                  <div
                    key={svc.name}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: 12,
                      paddingBottom: 6,
                      borderBottom: "1px solid var(--border-subtle, #f3f4f6)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Icon size={14} style={{ color: "var(--text-muted, #6b7280)" }} />
                      <div>
                        <div style={{ fontWeight: 500, color: "var(--text, #111827)" }}>{svc.name}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted, #9ca3af)" }}>{svc.desc}</div>
                      </div>
                    </div>
                    {getStatusBadge(svc.status)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`system-health-panel panel ${className}`}
      style={{
        padding: 20,
        borderRadius: 8,
        border: "1px solid var(--border, #e5e7eb)",
        backgroundColor: "var(--surface, #ffffff)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <span className="eyebrow" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted, #6b7280)" }}>
            Infrastructure & AI Telemetry
          </span>
          <h3 style={{ margin: "4px 0 0 0", fontSize: 16, fontWeight: 600, color: "var(--text, #111827)" }}>
            Service Health Status
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {getStatusBadge(overallStatus)}
          <button
            type="button"
            className="button button--outline button--sm"
            onClick={() => void refresh()}
            disabled={checking}
          >
            <RefreshCw size={14} className={checking ? "avatar-spin" : ""} />
            <span>{checking ? "Checking…" : "Refresh Telemetry"}</span>
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 12,
        }}
      >
        {serviceItems.map((svc) => {
          const Icon = svc.icon;
          return (
            <div
              key={svc.name}
              style={{
                padding: 12,
                borderRadius: 6,
                backgroundColor: "var(--surface-muted, #f9fafb)",
                border: "1px solid var(--border, #e5e7eb)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Icon size={16} style={{ color: "var(--text-muted, #6b7280)" }} />
                {getStatusBadge(svc.status)}
              </div>
              <div>
                <strong style={{ fontSize: 13, color: "var(--text, #111827)", display: "block" }}>{svc.name}</strong>
                <small style={{ fontSize: 11, color: "var(--text-muted, #6b7280)" }}>{svc.desc}</small>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
