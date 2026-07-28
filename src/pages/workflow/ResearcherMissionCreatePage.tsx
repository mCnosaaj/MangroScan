import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { MissionCreationJourney } from "../../components/missions/MissionCreationJourney";

export function ResearcherMissionCreatePage() {
  const navigate = useNavigate();
  return <div className="page researcher-mission-create-page">
    <PageHeader
      eyebrow="Mission Management · Journey"
      title="Create Survey Mission"
      description="Plan coverage, accountable personnel, mission-ready hardware, batteries, and multiple sorties in one traceable workflow."
    />
    <MissionCreationJourney onCreated={(result) => navigate(`/research/missions/${result.mission_id}`, {
      replace: true,
      state: { createdMissionCode: result.mission_code },
    })}/>
  </div>;
}

