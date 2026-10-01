import { Check } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { BatteryPack } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface BatteryFormModalProps {
  open: boolean;
  onClose: () => void;
  battery?: BatteryPack | null;
}

const blank = {
  serialNumber: "",
  batteryType: "LiPo",
  capacityMah: 5000,
  voltage: 22.2,
  status: "available",
};

export function BatteryFormModal({ open, onClose, battery }: BatteryFormModalProps) {
  const { addBatteryPack, updateBatteryPack } = useApp();
  const [form, setForm] = useState(blank);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (battery) {
      setForm({
        serialNumber: battery.serialNumber,
        batteryType: "LiPo",
        capacityMah: 5000,
        voltage: 22.2,
        status: battery.status,
      });
    } else {
      setForm(blank);
    }
  }, [battery, open]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      if (battery) {
        await updateBatteryPack(battery.id, {
          serialNumber: form.serialNumber,
          batteryType: form.batteryType,
          capacityMah: Number(form.capacityMah),
          voltage: Number(form.voltage),
          status: form.status,
        });
      } else {
        await addBatteryPack({
          serialNumber: form.serialNumber,
          batteryType: form.batteryType,
          capacityMah: Number(form.capacityMah),
          voltage: Number(form.voltage),
          status: form.status,
        });
      }
      close();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdit = Boolean(battery);

  return (
    <Modal
      description={isEdit ? "Update battery pack details and operational status." : "Register a new power pack to the fleet hardware registry."}
      onClose={close}
      open={open}
      title={isEdit ? "Edit Battery Pack" : "Register Battery Pack"}
    >
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Battery Code / Serial <b>*</b></span>
          <input
            required
            placeholder="e.g. BATT-A101"
            value={form.serialNumber}
            onChange={(e) => set("serialNumber", e.target.value)}
          />
        </label>
        <label className="field">
          <span>Battery chemistry</span>
          <select value={form.batteryType} onChange={(e) => set("batteryType", e.target.value)}>
            <option value="LiPo">Lithium Polymer (LiPo)</option>
            <option value="Li-ion">Lithium-ion (Li-ion)</option>
            <option value="Solid-State">Solid State</option>
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select value={form.status} onChange={(e) => set("status", e.target.value)}>
            <option value="available">Available / Ready</option>
            <option value="in_use">In Flight</option>
            <option value="charging">Charging</option>
            <option value="depleted">Depleted</option>
            <option value="maintenance">Maintenance</option>
            <option value="retired">Retired</option>
          </select>
        </label>
        <label className="field">
          <span>Capacity (mAh) <b>*</b></span>
          <input
            type="number"
            min="500"
            max="100000"
            step="100"
            required
            value={form.capacityMah}
            onChange={(e) => set("capacityMah", Number(e.target.value))}
          />
        </label>
        <label className="field">
          <span>Nominal Voltage (V) <b>*</b></span>
          <input
            type="number"
            min="3.7"
            max="60"
            step="0.1"
            required
            value={form.voltage}
            onChange={(e) => set("voltage", Number(e.target.value))}
          />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button icon={<Check size={16} />} type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : isEdit ? "Save Changes" : "Register Battery"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
