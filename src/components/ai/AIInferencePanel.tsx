import { AlertTriangle, CheckCircle2, Download, Play, Upload } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createInferenceRequestId, runAiInference } from "../../services/aiInferenceService";
import { acceptedMedia, capabilityGuidance, inferenceResultRows, summarizeInference } from "../../services/aiResponseMappers";
import { aiServiceRepository } from "../../services/aiServiceRepository";
import { aiSourceMediaRepository, type AiSourceMediaOption } from "../../services/aiSourceMediaRepository";
import { FastApiIntegrationError } from "../../services/fastApiClient";
import type { AiCapability, AiInferenceResponse, AiServiceConnection } from "../../services/fastApiTypes";
import { AppFormField, AppFormGrid, AppInput, AppSelect } from "../common/AppForm";
import { Button } from "../common/Button";

interface FlightOption {
  id: string;
  label: string;
}

interface AIInferencePanelProps {
  missionId: string;
  flights: FlightOption[];
  initialCapability?: AiCapability;
  onCompleted?: () => void;
}

const capabilityLabels: Record<AiCapability, string> = {
  "detection.image": "Detection · image",
  "detection.video": "Detection · video",
  "classification.image": "Direct classification · image",
  "classification.video": "Direct classification · video",
  "analysis.image": "Combined analysis · image",
  "analysis.video": "Combined analysis · video",
};

export function AIInferencePanel({
  missionId,
  flights,
  initialCapability = "analysis.image",
  onCompleted,
}: AIInferencePanelProps) {
  const [services, setServices] = useState<AiServiceConnection[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [flightId, setFlightId] = useState("");
  const [sourceMedia, setSourceMedia] = useState<AiSourceMediaOption[]>([]);
  const [sourceMediaId, setSourceMediaId] = useState("");
  const [capability, setCapability] = useState<AiCapability>(initialCapability);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<"idle" | "uploading" | "running" | "completed" | "failed">("idle");
  const [result, setResult] = useState<AiInferenceResponse | null>(null);
  const [requestId, setRequestId] = useState("");
  const [error, setError] = useState("");
  const [technicalError, setTechnicalError] = useState("");

  useEffect(() => {
    let current = true;
    void aiServiceRepository.overview().then((overview) => {
      if (!current) return;
      const enabled = overview.services.filter((service) => service.enabled);
      setServices(enabled);
      setServiceId((existing) => existing || enabled[0]?.id || "");
    }).catch((failure: unknown) => {
      if (current) setError(failure instanceof Error ? failure.message : "AI services could not be loaded.");
    });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    setCapability(initialCapability);
  }, [initialCapability]);

  useEffect(() => {
    if (!flights.some((flight) => flight.id === flightId)) setFlightId(flights[0]?.id ?? "");
  }, [flightId, flights]);

  useEffect(() => {
    let current = true;
    setSourceMediaId("");
    if (!flightId) {
      setSourceMedia([]);
      return () => { current = false; };
    }
    void aiSourceMediaRepository.listForFlight(flightId).then((records) => {
      if (current) setSourceMedia(records);
    }).catch(() => {
      if (current) setSourceMedia([]);
    });
    return () => { current = false; };
  }, [flightId]);

  const selectedService = services.find((service) => service.id === serviceId);
  const availableCapabilities = useMemo(
    () => selectedService?.capabilities.filter((item) => item.enabled).map((item) => item.code) ?? [],
    [selectedService],
  );
  const summary = result ? summarizeInference(result) : null;
  const resultRows = result ? inferenceResultRows(result) : [];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || !missionId || !flightId || !serviceId) return;
    const nextRequestId = createInferenceRequestId();
    setRequestId(nextRequestId);
    setError("");
    setTechnicalError("");
    setResult(null);
    setStatus("uploading");
    try {
      window.setTimeout(() => setStatus((current) => current === "uploading" ? "running" : current), 250);
      const response = await runAiInference({
        serviceId,
        missionId,
        flightSessionId: flightId,
        sourceMediaId: sourceMediaId || undefined,
        capability,
        file,
      }, nextRequestId);
      setResult(response);
      setRequestId(response.request_id);
      setStatus("completed");
      onCompleted?.();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "AI inference failed.";
      setError(message);
      setStatus("failed");
      if (failure instanceof FastApiIntegrationError) {
        setRequestId(failure.requestId ?? nextRequestId);
        setTechnicalError(`${failure.code} · HTTP ${failure.status}`);
      }
    }
  };

  return <section className="panel ai-inference-panel">
    <div className="panel__header">
      <div><span className="section-kicker">Run deployed FastAPI models</span><h2>New inference</h2></div>
      <span className={`review-pill ${status}`}>{status}</span>
    </div>
    <p>{capabilityGuidance(capability)}</p>
    {!services.length && <div className="prototype-warning"><strong>No enabled AI service is available.</strong> Ask a System Administrator to register, test, and synchronize the FastAPI backend.</div>}
    <form onSubmit={submit}>
      <AppFormGrid columns={4}>
        <AppFormField htmlFor="inference-service" label="AI service">
          <AppSelect id="inference-service" required value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            <option value="">Select service</option>
            {services.map((service) => <option key={service.id} value={service.id}>{service.name} · {service.healthStatus}</option>)}
          </AppSelect>
        </AppFormField>
        <AppFormField htmlFor="inference-flight" label="Approved flight">
          <AppSelect id="inference-flight" required value={flightId} onChange={(event) => setFlightId(event.target.value)}>
            <option value="">Select flight</option>
            {flights.map((flight) => <option key={flight.id} value={flight.id}>{flight.label}</option>)}
          </AppSelect>
        </AppFormField>
        <AppFormField helperText="Associate the upload only when it matches an existing flight-media record." htmlFor="inference-source-media" label="Source record" optional>
          <AppSelect id="inference-source-media" value={sourceMediaId} onChange={(event) => setSourceMediaId(event.target.value)}>
            <option value="">Ad hoc upload</option>
            {sourceMedia.map((media) => <option key={media.id} value={media.id}>{media.fileName} · {media.qualityStatus}</option>)}
          </AppSelect>
        </AppFormField>
        <AppFormField htmlFor="inference-capability" label="Capability">
          <AppSelect id="inference-capability" required value={capability} onChange={(event) => {
            setCapability(event.target.value as AiCapability);
            setFile(null);
          }}>
            {(Object.keys(capabilityLabels) as AiCapability[]).map((code) => <option disabled={!availableCapabilities.includes(code)} key={code} value={code}>{capabilityLabels[code]}</option>)}
          </AppSelect>
        </AppFormField>
        <AppFormField helperText="The original media remains outside normal database columns." htmlFor="inference-file" label="Media">
          <AppInput accept={acceptedMedia(capability)} id="inference-file" key={capability} required type="file" onChange={(event) => {
            const selected = event.target.files?.[0] ?? null;
            setFile(selected);
            const matchingRecord = sourceMedia.find((media) => media.fileName === selected?.name);
            if (matchingRecord) setSourceMediaId(matchingRecord.id);
          }}/>
        </AppFormField>
      </AppFormGrid>
      <div className="ai-inference-actions">
        <Button disabled={!file || !flightId || !serviceId || !availableCapabilities.includes(capability)} icon={status === "completed" ? <CheckCircle2 size={16}/> : <Play size={16}/>} loading={status === "uploading" || status === "running"} type="submit">
          {status === "uploading" ? "Uploading…" : status === "running" ? "Processing…" : "Run inference"}
        </Button>
        {file && <span><Upload size={15}/> {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</span>}
      </div>
    </form>

    {error && <div className="enterprise-error"><AlertTriangle/><div><strong>Inference failed</strong><p>{error}</p><small>Request ID: {requestId || "not assigned"}{technicalError ? ` · ${technicalError}` : ""}</small></div></div>}

    {result && summary && <div className="ai-inference-result">
      <div className="analysis-summary-grid">
        <article className="enterprise-metric-card"><span>{result.unique_tree_count != null ? "Estimated unique trees" : result.trees_detected != null ? "Frame detections" : "Tree count"}</span><strong>{summary.treeCount ?? "N/A"}</strong>{result.post_nms_detection_count != null && <p>{result.post_nms_detection_count} frame detections</p>}</article>
        <article className="enterprise-metric-card"><span>Result records</span><strong>{summary.resultCount}</strong><p>Persisted detections or predictions</p></article>
        <article className="enterprise-metric-card"><span>Processing time</span><strong>{result.processing_time_ms.toFixed(0)} ms</strong><p>Backend inference duration</p></article>
        <article className="enterprise-metric-card"><span>Species</span><strong>{Object.keys(summary.speciesSummary).length}</strong><p>Classes represented</p></article>
      </div>
      <div className="model-family-grid">
        <article className="panel"><span className="section-kicker">Species summary</span>
          {Object.entries(summary.speciesSummary).map(([name, count]) => <p key={name}><em>{name}</em> · {count}</p>)}
          {!Object.keys(summary.speciesSummary).length && <p>Detection-only workflow; no species classifier was run.</p>}
        </article>
        <article className="panel"><span className="section-kicker">Technical trace</span>
          <p>Request ID: <code>{result.request_id}</code></p>
          <p>Processing job: <code>{result.processing_job_id}</code></p>
          <p>Capability: <code>{capability}</code></p>
        </article>
      </div>
      {resultRows.length > 0 && <article className="panel ai-result-records">
        <div className="panel__header"><div><span className="section-kicker">Inference records</span><h3>Detections and classifications</h3></div>
          <small>{resultRows.length > 50 ? `Showing 50 of ${resultRows.length}` : `${resultRows.length} result${resultRows.length === 1 ? "" : "s"}`}</small>
        </div>
        <div className="table-wrap"><table><thead><tr><th>Record</th><th>Bounding box</th><th>Detection confidence</th><th>Species</th><th>Species confidence</th></tr></thead>
          <tbody>{resultRows.slice(0, 50).map((row) => <tr key={row.key}>
            <td>{result.trees ? `Tree ${row.detectionId} · Frame ${row.frameNumber}` : <>{row.frameNumber == null ? "Image" : `Frame ${row.frameNumber}`}{row.detectionId == null ? "" : ` · #${row.detectionId}`}</>}</td>
            <td>{row.boundingBox ? `${row.boundingBox.x1}, ${row.boundingBox.y1} → ${row.boundingBox.x2}, ${row.boundingBox.y2}` : "Whole input"}</td>
            <td>{row.detectionConfidence == null ? "N/A" : <span className="confidence-value"><meter min="0" max="1" value={row.detectionConfidence}/>{(row.detectionConfidence * 100).toFixed(1)}%</span>}</td>
            <td>{row.speciesName ?? "Not classified"}</td>
            <td>{row.speciesConfidence == null ? "N/A" : <span className="confidence-value"><meter min="0" max="1" value={row.speciesConfidence}/>{(row.speciesConfidence * 100).toFixed(1)}%</span>}</td>
          </tr>)}</tbody>
        </table></div>
      </article>}
      {summary.annotatedOutputUrl && <article className="panel annotated-output">
        <div className="panel__header"><div><span className="section-kicker">Annotated output</span><h3>FastAPI generated media</h3></div>
          <a className="button button--outline" download href={summary.annotatedOutputUrl} rel="noreferrer" target="_blank"><Download size={16}/>Open output</a>
        </div>
        {capability.endsWith(".image")
          ? <img alt="FastAPI annotated inference output" src={summary.annotatedOutputUrl}/>
          : <video controls src={summary.annotatedOutputUrl}/>}
      </article>}
    </div>}
  </section>;
}
