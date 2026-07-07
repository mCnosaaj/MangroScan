import { AlertTriangle, ArrowUpDown, Battery, CheckCircle2, Download, Eye, FileArchive, Filter, Play, Plus, RefreshCw, Search, ShieldCheck, Trash2, Upload, XCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ClassifierDisclaimer } from "../../components/ai/ClassifierDisclaimer";
import { MangroveDetectionPanel } from "../../components/ai/MangroveDetectionPanel";
import { StartProcessingJobModal } from "../../components/ai/StartProcessingJobModal";
import { InviteUserModal } from "../../components/auth/InviteUserModal";
import { StartUploadModal } from "../../components/captured/StartUploadModal";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { MapPanel } from "../../components/dashboard/MapPanel";
import { FlightSessionFormModal } from "../../components/flights/FlightSessionFormModal";
import { DroneFormModal } from "../../components/hardware/DroneFormModal";
import { SensorFormModal } from "../../components/hardware/SensorFormModal";
import { ReportFormModal } from "../../components/reports/ReportFormModal";
import { SiteFormModal } from "../../components/sites/SiteFormModal";
import { GrowthModelFormModal } from "../../components/species/GrowthModelFormModal";
import { SpeciesFormModal } from "../../components/species/SpeciesFormModal";
import { ValidationSessionFormModal } from "../../components/validation/ValidationSessionFormModal";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { auditService } from "../../services/auditService";
import { profilesService, type Profile } from "../../services/profilesService";
import type { AuditLog, CapturedAsset, Checklist, Mission, MissionStatus, MapMarkerCategory, SurveySite, TreeObservation } from "../../types";
import { downloadCsv, downloadGeoJson, downloadKml } from "../../utils/download";
import { downloadWorkbook } from "../../utils/exportExcel";
import { downloadMissionSummaryPdf } from "../../utils/exportPdf";
import { parseLatLng, toFeatureCollection, toKml, type GeoPoint } from "../../utils/geo";
import { canAnnotateAnnotations, canDeployModels, canManageAccounts, canManageAiResults, canManageAnnotations, canManageFlightsUploads, canManageReferences, canManageReports, canManageSitesMissions, canManageValidation, canReviewAnnotations, canTrainModels, canValidateGroundTruth } from "../../utils/permissions";

export {
  AlertTriangle,
  ArrowUpDown,
  Battery,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  Filter,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
  useEffect,
  useState,
  ClassifierDisclaimer,
  MangroveDetectionPanel,
  StartProcessingJobModal,
  StartUploadModal,
  InviteUserModal,
  Button,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
  MapPanel,
  FlightSessionFormModal,
  DroneFormModal,
  SensorFormModal,
  ReportFormModal,
  SiteFormModal,
  GrowthModelFormModal,
  SpeciesFormModal,
  ValidationSessionFormModal,
  useApp,
  useAuth,
  auditService,
  profilesService,
  downloadCsv,
  downloadGeoJson,
  downloadKml,
  downloadWorkbook,
  downloadMissionSummaryPdf,
  parseLatLng,
  toFeatureCollection,
  toKml,
  canManageAccounts,
  canManageAiResults,
  canManageAnnotations,
  canAnnotateAnnotations,
  canManageFlightsUploads,
  canManageReferences,
  canManageReports,
  canManageSitesMissions,
  canManageValidation,
  canReviewAnnotations,
  canTrainModels,
  canDeployModels,
  canValidateGroundTruth,
};

export type { ReactNode, Profile, AuditLog, CapturedAsset, Checklist, Mission, MissionStatus, MapMarkerCategory, SurveySite, TreeObservation, GeoPoint };

export const ASSIGNABLE_ROLES = ["System Administrator", "Researcher / Project Leader", "Drone Operator", "Field Validator", "Environmental Specialist", "Annotator", "Reviewer", "Viewer / Guest"];

export const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
export const pct = (value: number) => `${value.toFixed(1)}%`;
export function Toolbar({ query, setQuery, placeholder, children }: { query: string; setQuery: (value: string) => void; placeholder: string; children?: ReactNode }) {
  return <section className="panel toolbar"><div className="toolbar__search"><Search size={17} /><input aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} /></div>{children}</section>;
}
export function Progress({ value }: { value: number }) {
  const safeValue = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return <span className="table-progress"><span className="progress"><span style={{ width: `${safeValue}%` }} /></span>{safeValue}%</span>;
}
export function Empty({ show }: { show: boolean }) { return show ? <div className="empty-state">No records match this view.</div> : null; }

export const MISSION_SORTS = { date: "Planned date", status: "Status", site: "Survey site" } as const;
export type MissionSort = keyof typeof MISSION_SORTS;

export const REAL_MAP_LAYERS: { label: string; category: MapMarkerCategory }[] = [
  { label: "Survey sites", category: "site" },
  { label: "Tree observation points", category: "tree" },
  { label: "Drone flight paths", category: "mission" },
];
export const UNAVAILABLE_MAP_LAYERS = ["Monitoring plots", "Crown polygons", "Species distribution map", "Canopy height map", "Tree density map", "Orthomosaic layer"];
