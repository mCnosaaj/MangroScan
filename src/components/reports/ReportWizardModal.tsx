import React, { useState } from "react";
import { Check, ChevronRight, ChevronLeft } from "lucide-react";
import type { Report, ReportType, SurveySite, Mission, FlightSession, TreeObservation, ValidationSession } from "../../types";
import { calculateDataCompleteness } from "../../utils/reportExporters";
import { DataCompletenessBadge } from "./DataCompletenessBadge";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";

interface ReportWizardModalProps {
  open: boolean;
  onClose: () => void;
  surveySites: SurveySite[];
  missions: Mission[];
  flightSessions: FlightSession[];
  treeObservations: TreeObservation[];
  validationSessions: ValidationSession[];
  onSubmit: (report: Partial<Report>) => void;
}

const REPORT_TEMPLATES: { type: ReportType; title: string; desc: string; icon: string }[] = [
  { type: "Mission Monitoring Report", title: "Mission Monitoring Report", desc: "Comprehensive summary of drone flight operations, coverage, and AI detection results for a specific mission.", icon: "📋" },
  { type: "Survey Site Monitoring Report", title: "Survey Site Monitoring Report", desc: "Longitudinal monitoring summary for an entire mangrove survey site across all historical missions.", icon: "🏞️" },
  { type: "Tree Detection and Count Report", title: "Tree Detection & Count Report", desc: "Detailed breakdown of detected mangrove tree crowns, spatial coordinates, and tree density.", icon: "🌳" },
  { type: "Species Classification Report", title: "Species Classification Report", desc: "AI species identification breakdown, relative abundance, and classification confidence distributions.", icon: "🌿" },
  { type: "Canopy Height Assessment", title: "Canopy Height Assessment", desc: "Digital Canopy Height Model (CHM) estimations, mean heights, and vertical structural profiles.", icon: "📏" },
  { type: "Age Approximation Summary", title: "Age Approximation Summary", desc: "Growth-rate formula estimates for tree stand age distributions across survey plots.", icon: "⏳" },
  { type: "Ground-Truth Validation Report", title: "Ground-Truth Validation Report", desc: "Field validation sessions, ground-truth match statistics, species accuracy, and error margins.", icon: "🎯" },
  { type: "AI Accuracy Evaluation Report", title: "AI Accuracy Evaluation Report", desc: "Model performance metrics (mAP50, precision, recall, confusion matrix) linked to validation data.", icon: "📊" },
  { type: "Environmental Monitoring Summary", title: "Environmental Monitoring Summary", desc: "High-level ecological health summary tailored for coastal resource management officers.", icon: "🌊" },
  { type: "LGU/DENR Monitoring Package", title: "LGU/DENR Monitoring Package", desc: "Official compliance monitoring package formatted specifically for LGU and DENR review.", icon: "🏛️" },
  { type: "Dataset Annotation and Review Summary", title: "Dataset Annotation Summary", desc: "Summary of annotated imagery, training labels, review statuses, and dataset exports.", icon: "🏷️" },
];

export function ReportWizardModal({
  open,
  onClose,
  surveySites,
  missions,
  flightSessions,
  treeObservations,
  validationSessions,
  onSubmit,
}: ReportWizardModalProps) {
  const [step, setStep] = useState<number>(1);
  const [selectedType, setSelectedType] = useState<ReportType>("Mission Monitoring Report");
  const [title, setTitle] = useState<string>("");
  const [siteId, setSiteId] = useState<string>("");
  const [missionId, setMissionId] = useState<string>("");
  const [audience, setAudience] = useState<string>("Prepared for LGU/DENR review");
  const [interpretation, setInterpretation] = useState<string>("");
  const [recommendations, setRecommendations] = useState<string>("");
  const [formats, setFormats] = useState<string[]>(["PDF", "CSV", "XLSX", "GeoJSON", "KML"]);

  if (!open) return null;

  const currentSite = surveySites.find((s) => s.id === siteId);
  const currentMission = missions.find((m) => m.id === missionId);

  const availableFlights = flightSessions.filter((f) => !currentMission || f.missionCode === currentMission.code);
  const linkedTrees = treeObservations.filter((t) => !currentMission || t.missionCode === currentMission.code);
  const linkedValidations = validationSessions.filter((v) => !currentMission || v.missionCode === currentMission.code);

  const completeness = calculateDataCompleteness(
    { title, type: selectedType },
    currentSite,
    currentMission,
    availableFlights,
    linkedTrees,
    linkedValidations,
    0,
  );

  const handleTemplateSelect = (tpl: typeof REPORT_TEMPLATES[0]) => {
    setSelectedType(tpl.type);
    if (!title) setTitle(`${tpl.title} - ${new Date().toISOString().slice(0, 10)}`);
  };

  const handleMissionSelect = (mId: string) => {
    setMissionId(mId);
    const m = missions.find((candidate) => candidate.id === mId);
    if (m) {
      if (m.siteId) setSiteId(m.siteId);
      const s = surveySites.find((site) => site.name === m.siteName || site.id === m.siteId);
      if (s) setSiteId(s.id);
      setTitle(`${selectedType} - ${m.code}`);
    }
  };

  const toggleFormat = (fmt: string) => {
    setFormats((prev) => (prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]));
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      title: title || `${selectedType} Report`,
      type: selectedType,
      siteId,
      siteName: currentSite?.name,
      missionId,
      missionCode: currentMission?.code,
      audience,
      interpretation,
      recommendations,
      status: completeness.score >= 90 ? "ready_for_generation" : "draft",
      completenessScore: completeness.score,
      completenessDetails: completeness.checks,
      formats: formats.length > 0 ? formats : ["PDF"],
    });
    setStep(1);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Report Preparation Wizard" description="Configure a mission-linked monitoring report with data quality auditing.">
      <div className="space-y-6">
        {/* Wizard Stepper Tabs */}
        <div className="flex items-center justify-between border-b border-[#D8E7DE] pb-3 overflow-x-auto text-xs">
          <button type="button" onClick={() => setStep(1)} className={`flex items-center gap-1.5 font-semibold pb-1.5 border-b-2 transition-colors ${step === 1 ? "border-[#176B4D] text-[#176B4D]" : "border-transparent text-slate-500 hover:text-[#176B4D]"}`}>
            <span>1. Template</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <button type="button" onClick={() => setStep(2)} className={`flex items-center gap-1.5 font-semibold pb-1.5 border-b-2 transition-colors ${step === 2 ? "border-[#176B4D] text-[#176B4D]" : "border-transparent text-slate-500 hover:text-[#176B4D]"}`}>
            <span>2. Context & Scope</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <button type="button" onClick={() => setStep(3)} className={`flex items-center gap-1.5 font-semibold pb-1.5 border-b-2 transition-colors ${step === 3 ? "border-[#176B4D] text-[#176B4D]" : "border-transparent text-slate-500 hover:text-[#176B4D]"}`}>
            <span>3. Interpretation</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <button type="button" onClick={() => setStep(4)} className={`flex items-center gap-1.5 font-semibold pb-1.5 border-b-2 transition-colors ${step === 4 ? "border-[#176B4D] text-[#176B4D]" : "border-transparent text-slate-500 hover:text-[#176B4D]"}`}>
            <span>4. Review & Create</span>
          </button>
        </div>

        <form onSubmit={handleFinish} className="space-y-6">
          {/* STEP 1: Template Selection */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="text-xs text-slate-500">Choose a scientific monitoring report template:</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
                {REPORT_TEMPLATES.map((tpl) => {
                  const isSelected = selectedType === tpl.type;
                  return (
                    <div
                      key={tpl.type}
                      onClick={() => handleTemplateSelect(tpl)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                        isSelected
                          ? "bg-[#EAF5EF] border-[#2F7D5B] text-slate-900 shadow-sm ring-1 ring-[#2F7D5B]/20"
                          : "bg-white border-[#D8E7DE] text-slate-700 hover:border-[#8FC2A8] hover:bg-[#F4FAF6]"
                      }`}
                    >
                      <span className="text-xl shrink-0">{tpl.icon}</span>
                      <div className="space-y-1">
                        <div className="font-bold text-xs flex items-center justify-between">
                          <span>{tpl.title}</span>
                          {isSelected && <Check className="w-4 h-4 text-[#176B4D]" />}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-normal">{tpl.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: Site & Mission Selection */}
          {step === 2 && (
            <div className="space-y-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Report Title *</span>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  placeholder="e.g. Si-it Sub-basin Baseline Monitoring Report"
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">Survey Site</span>
                  <select
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  >
                    <option value="">Select survey site</option>
                    {surveySites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code || "SITE"})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">Survey Mission *</span>
                  <select
                    required
                    value={missionId}
                    onChange={(e) => handleMissionSelect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  >
                    <option value="">Select survey mission</option>
                    {missions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} · {m.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Target Audience / Purpose</span>
                <input
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  placeholder="Prepared for LGU/DENR review"
                />
              </label>

              {currentMission && (
                <div className="p-3 rounded-lg bg-[#F4FAF6] border border-[#D8E7DE] text-slate-700 flex items-center justify-between">
                  <span>Linked Data: <strong>{linkedTrees.length}</strong> trees detected · <strong>{availableFlights.length}</strong> flight session(s)</span>
                  <span className="text-[#176B4D] font-semibold">{currentMission.siteName}</span>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Environmental Interpretation & Notes */}
          {step === 3 && (
            <div className="space-y-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Environmental Interpretation & Observations</span>
                <textarea
                  rows={3}
                  value={interpretation}
                  onChange={(e) => setInterpretation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  placeholder="Provide qualitative ecological observations on canopy density, growth patterns, and species health..."
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">LGU / DENR Recommendations</span>
                <textarea
                  rows={3}
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#176B4D] focus:ring-2 focus:ring-[#176B4D]/15"
                  placeholder="Actionable steps for coastal resource management officers (e.g., protected zone enforcement, seedling planting)..."
                />
              </label>

              <div>
                <span className="font-medium text-slate-700 block mb-2">Export Formats Included</span>
                <div className="flex items-center gap-2 flex-wrap">
                  {["PDF", "CSV", "XLSX", "GeoJSON", "KML"].map((fmt) => {
                    const active = formats.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => toggleFormat(fmt)}
                        className={`px-3 py-1.5 rounded-md border font-semibold text-xs transition-colors ${
                          active ? "bg-[#EAF5EF] border-[#2F7D5B] text-[#176B4D]" : "bg-white border-slate-300 text-slate-600 hover:border-[#8FC2A8] hover:bg-[#F4FAF6]"
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Review Data Completeness */}
          {step === 4 && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-[#F4FAF6] border border-[#D8E7DE] space-y-3">
                <div className="font-bold text-sm text-slate-900 flex items-center justify-between">
                  <span>Report Summary & Data Audit</span>
                  <DataCompletenessBadge score={completeness.score} checks={completeness.checks} showDetails={false} />
                </div>
                <div className="text-slate-700 space-y-1">
                  <div><strong>Title:</strong> {title}</div>
                  <div><strong>Type:</strong> {selectedType}</div>
                  <div><strong>Site:</strong> {currentSite?.name || "Unassigned"}</div>
                  <div><strong>Mission:</strong> {currentMission?.code || "Unassigned"}</div>
                </div>
              </div>

              <DataCompletenessBadge score={completeness.score} checks={completeness.checks} showDetails={true} />
            </div>
          )}

          {/* Wizard Action Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-[#D8E7DE]">
            {step > 1 ? (
              <Button type="button" variant="ghost" icon={<ChevronLeft size={16} />} onClick={() => setStep(step - 1)}>
                Back
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
            )}

            {step < 4 ? (
              <Button type="button" icon={<ChevronRight size={16} />} onClick={() => setStep(step + 1)}>
                Next Step
              </Button>
            ) : (
              <Button type="submit" icon={<Check size={16} />}>
                Create & Register Report
              </Button>
            )}
          </div>
        </form>
      </div>
    </Modal>
  );
}