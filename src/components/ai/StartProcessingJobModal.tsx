import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { isAiConfigured, type PlantOrgan } from "../../services/aiService";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface StartProcessingJobModalProps {
  open: boolean;
  onClose: () => void;
}

const ORGANS: PlantOrgan[] = ["leaf", "flower", "fruit", "bark", "habit", "other"];

export function StartProcessingJobModal({ open, onClose }: StartProcessingJobModalProps) {
  const { missions, treeObservations, startProcessingJob } = useApp();
  const [missionCode, setMissionCode] = useState("");
  const [targetTreeCode, setTargetTreeCode] = useState("");
  const [organ, setOrgan] = useState<PlantOrgan>("leaf");
  const [image, setImage] = useState<File | null>(null);

  const close = () => {
    setMissionCode("");
    setTargetTreeCode("");
    setImage(null);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!missionCode || !targetTreeCode || !image) return;
    startProcessingJob({ missionCode, targetTreeCode, image, organ });
    close();
  };

  return (
    <Modal
      description="Upload a plant photo to run the interim Pl@ntNet species classifier against a tree observation."
      onClose={close}
      open={open}
      title="Start Processing Job"
    >
      {!isAiConfigured() && (
        <p className="auth-error">
          VITE_PLANTNET_API_KEY is not set -- add it to .env.local before starting a job. See .env.example.
        </p>
      )}
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Mission <b>*</b></span>
          <select aria-label="Mission" required value={missionCode} onChange={(e) => setMissionCode(e.target.value)}>
            <option value="">Select mission</option>
            {missions.map((m) => (
              <option key={m.id} value={m.code}>
                {m.code} · {m.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--wide">
          <span>Target tree observation <b>*</b></span>
          <select
            aria-label="Target tree observation"
            required
            value={targetTreeCode}
            onChange={(e) => setTargetTreeCode(e.target.value)}
          >
            <option value="">Select tree observation</option>
            {treeObservations.map((t) => (
              <option key={t.id} value={t.treeCode}>
                {t.treeCode} · current: {t.finalSpecies}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Photographed organ</span>
          <select aria-label="Photographed organ" value={organ} onChange={(e) => setOrgan(e.target.value as PlantOrgan)}>
            {ORGANS.map((organOption) => (
              <option key={organOption} value={organOption}>
                {organOption[0].toUpperCase() + organOption.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Plant photo <b>*</b></span>
          <input
            accept="image/*"
            aria-label="Plant photo"
            required
            type="file"
            onChange={(e) => setImage(e.target.files?.[0] ?? null)}
          />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button disabled={!missionCode || !targetTreeCode || !image} type="submit">
            Start Processing Job
          </Button>
        </div>
      </form>
    </Modal>
  );
}
