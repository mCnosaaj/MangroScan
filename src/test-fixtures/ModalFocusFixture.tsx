import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import "../styles/variables.css";
import "../styles/globals.css";
import "../styles/enterprise.css";

function ModalFocusFixture() {
  const [dialog, setDialog] = useState<"site" | "mission" | null>(null);
  const [siteName, setSiteName] = useState("");
  const [siteNotes, setSiteNotes] = useState("");
  const [missionObjective, setMissionObjective] = useState("");

  return <main className="page">
    <Button onClick={() => setDialog("site")}>Open site form</Button>
    <Button onClick={() => setDialog("mission")}>Open mission form</Button>

    <Modal open={dialog === "site"} onClose={() => setDialog(null)} title="Site details">
      <div className="form-grid">
        <label className="field"><span>Site name</span><input aria-label="Site name" value={siteName} onChange={(event) => setSiteName(event.target.value)}/></label>
        <label className="field field--wide"><span>Site notes</span><textarea aria-label="Site notes" value={siteNotes} onChange={(event) => setSiteNotes(event.target.value)}/></label>
      </div>
    </Modal>

    <Modal open={dialog === "mission"} onClose={() => setDialog(null)} title="Mission details">
      <label className="field"><span>Mission objective</span><textarea aria-label="Mission objective" value={missionObjective} onChange={(event) => setMissionObjective(event.target.value)}/></label>
    </Modal>
  </main>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><ModalFocusFixture/></StrictMode>);
