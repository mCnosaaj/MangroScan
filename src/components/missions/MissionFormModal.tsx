import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { Modal } from "../common/Modal";
import { MissionCreationJourney } from "./MissionCreationJourney";

/**
 * Preserves the original modal entry point while reusing the complete
 * journey component used by /research/missions/new.
 */
export function MissionFormModal() {
  const { closeMissionModal, isMissionModalOpen } = useApp();
  const { profile } = useAuth();
  const navigate = useNavigate();

  return <Modal
    description="Create a relational survey plan across site, coverage, team, resources, batteries, and sorties."
    onClose={closeMissionModal}
    open={isMissionModalOpen}
    size="lg"
    title="Create Mission"
  >
    {isMissionModalOpen && <MissionCreationJourney
      compact
      onCreated={(result) => {
        closeMissionModal();
        navigate(profile?.role === APP_ROLE.researcher
          ? `/research/missions/${result.mission_id}`
          : "/admin/missions");
      }}
    />}
  </Modal>;
}
