import { Download, Eye, Leaf, Microscope, ScanSearch } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { MapPanel } from "../components/dashboard/MapPanel";
import { useApp } from "../context/AppContext";
import { speciesData } from "../data/mockData";
import type { SpeciesData } from "../types";

export function SpeciesAnalysisPage() {
  const { showToast } = useApp();
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesData | null>(null);

  return (
    <div className="page">
      <PageHeader
        actions={
          <Button
            icon={<Download size={17} />}
            onClick={() => showToast("Species analysis report prepared.", "success")}
            variant="outline"
          >
            Export Report
          </Button>
        }
        description="AI-assisted species classification and canopy health analysis from multispectral drone imagery."
        eyebrow="Ecological intelligence"
        title="Species Analysis"
      />

      <section className="stats-grid stats-grid--three">
        <StatCard
          detail="Across the current 4.2 ha survey"
          icon={Leaf}
          label="Trees classified"
          value="12,482"
        />
        <StatCard
          accent="cyan"
          detail="Vision-Mangrove v4.2 model"
          icon={ScanSearch}
          label="Model confidence"
          progress={92}
          value="92.4%"
        />
        <StatCard
          accent="gold"
          detail="Four dominant mangrove groups"
          icon={Microscope}
          label="Species detected"
          value="04"
        />
      </section>

      <section className="analysis-split">
        <MapPanel compact />
        <article className="panel distribution-panel">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Classification summary</span>
              <h3>Species distribution</h3>
            </div>
            <strong>4.2 ha</strong>
          </div>
          <div className="distribution-bar" aria-label="Species distribution">
            {speciesData.map((species) => (
              <span
                key={species.id}
                style={{
                  background: species.color,
                  width: `${species.distribution}%`,
                }}
              />
            ))}
          </div>
          <div className="distribution-list">
            {speciesData.map((species) => (
              <button
                key={species.id}
                onClick={() => setSelectedSpecies(species)}
                type="button"
              >
                <i style={{ background: species.color }} />
                <span>
                  <strong>{species.scientificName}</strong>
                  <small>{species.commonName}</small>
                </span>
                <b>{species.distribution}%</b>
              </button>
            ))}
          </div>
        </article>
      </section>

      <section className="panel table-panel">
        <div className="panel__header">
          <div>
            <span className="eyebrow">Classification results</span>
            <h3>Detected species summary</h3>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Species</th>
                <th>Tree count</th>
                <th>Avg. height</th>
                <th>Confidence</th>
                <th>Health</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {speciesData.map((species) => (
                <tr key={species.id}>
                  <td>
                    <span className="table-primary">
                      <i style={{ background: species.color }} />
                      <span>
                        <strong>{species.scientificName}</strong>
                        <small>{species.commonName}</small>
                      </span>
                    </span>
                  </td>
                  <td>{species.treeCount.toLocaleString()}</td>
                  <td>{species.averageHeight} m</td>
                  <td>{species.confidence}%</td>
                  <td>
                    <StatusBadge status={species.health} />
                  </td>
                  <td>
                    <Button
                      aria-label={`View ${species.scientificName}`}
                      icon={<Eye size={16} />}
                      onClick={() => setSelectedSpecies(species)}
                      size="icon"
                      variant="ghost"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        description={selectedSpecies?.commonName}
        onClose={() => setSelectedSpecies(null)}
        open={Boolean(selectedSpecies)}
        title={selectedSpecies?.scientificName ?? "Species details"}
      >
        {selectedSpecies ? (
          <div className="species-detail">
            <div
              className="species-detail__mark"
              style={{ background: selectedSpecies.color }}
            >
              <Leaf size={30} />
            </div>
            <p>{selectedSpecies.description}</p>
            <div className="detail-grid">
              <div>
                <span>Distribution</span>
                <strong>{selectedSpecies.distribution}%</strong>
              </div>
              <div>
                <span>Detected trees</span>
                <strong>{selectedSpecies.treeCount.toLocaleString()}</strong>
              </div>
              <div>
                <span>Average height</span>
                <strong>{selectedSpecies.averageHeight} m</strong>
              </div>
              <div>
                <span>Model confidence</span>
                <strong>{selectedSpecies.confidence}%</strong>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
