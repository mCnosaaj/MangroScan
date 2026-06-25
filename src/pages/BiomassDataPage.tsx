import { Download, Gauge, Leaf, Ruler, Trees } from "lucide-react";
import { Button } from "../components/common/Button";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { useApp } from "../context/AppContext";
import { biomassRecords } from "../data/mockData";
import { downloadCsv } from "../utils/download";

export function BiomassDataPage() {
  const { showToast } = useApp();

  const exportData = () => {
    downloadCsv(
      "mangroscan-biomass-records.csv",
      [
        "Sector",
        "Species",
        "Biomass Density",
        "Carbon Estimate",
        "Median Age",
        "Canopy Density",
        "Mean Height",
        "Survey Date",
      ],
      biomassRecords.map((record) => [
        record.sector,
        record.species,
        record.biomassDensity,
        record.carbonEstimate,
        record.medianAge,
        record.canopyDensity,
        record.meanHeight,
        record.surveyedAt,
      ]),
    );
    showToast("Biomass CSV exported successfully.", "success");
  };

  return (
    <div className="page">
      <PageHeader
        actions={
          <Button icon={<Download size={17} />} onClick={exportData}>
            Export CSV
          </Button>
        }
        description="Canopy height, stand age, biomass density, and blue-carbon estimates by survey sector."
        eyebrow="Carbon monitoring"
        title="Biomass & Age Data"
      />

      <section className="stats-grid">
        <StatCard
          detail="+6.1 Mg C/ha since Q1"
          icon={Trees}
          label="Mean biomass"
          progress={72}
          value="142.8 Mg C/ha"
        />
        <StatCard
          accent="cyan"
          detail="Estimated above-ground carbon"
          icon={Leaf}
          progress={68}
          label="Carbon stock"
          value="71.4 tC/ha"
        />
        <StatCard
          accent="gold"
          detail="Canopy closure remains stable"
          icon={Gauge}
          label="Canopy density"
          progress={82}
          value="82%"
        />
        <StatCard
          detail="LiDAR-derived stand profile"
          icon={Ruler}
          progress={77}
          label="Mean tree height"
          value="12.4 m"
        />
      </section>

      <section className="biomass-chart-layout">
        <article className="panel biomass-chart">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Sector comparison</span>
              <h3>Biomass density by plot</h3>
            </div>
            <small>Mg C/ha</small>
          </div>
          <div className="bar-chart">
            {biomassRecords.map((record) => (
              <div className="bar-chart__item" key={record.id}>
                <span
                  style={{
                    height: `${(record.biomassDensity / 180) * 100}%`,
                  }}
                >
                  <b>{record.biomassDensity}</b>
                </span>
                <small>{record.sector}</small>
              </div>
            ))}
          </div>
        </article>
        <article className="panel age-profile">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Stand maturity</span>
              <h3>Age distribution</h3>
            </div>
          </div>
          {[
            ["Saplings · 0–3 yrs", 18],
            ["Juvenile · 4–7 yrs", 32],
            ["Mature · 8–15 yrs", 38],
            ["Old growth · 15+ yrs", 12],
          ].map(([label, value]) => (
            <div className="profile-row" key={label}>
              <span>
                {label} <strong>{value}%</strong>
              </span>
              <div className="progress">
                <span style={{ width: `${value}%` }} />
              </div>
            </div>
          ))}
        </article>
      </section>

      <section className="panel table-panel">
        <div className="panel__header">
          <div>
            <span className="eyebrow">Survey records</span>
            <h3>Age, canopy, and carbon estimates</h3>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Sector</th>
                <th>Dominant species</th>
                <th>Biomass</th>
                <th>Carbon</th>
                <th>Median age</th>
                <th>Canopy</th>
                <th>Mean height</th>
                <th>Surveyed</th>
              </tr>
            </thead>
            <tbody>
              {biomassRecords.map((record) => (
                <tr key={record.id}>
                  <td>
                    <strong>{record.sector}</strong>
                  </td>
                  <td>{record.species}</td>
                  <td>{record.biomassDensity} Mg C/ha</td>
                  <td>{record.carbonEstimate} tC/ha</td>
                  <td>{record.medianAge} yrs</td>
                  <td>{record.canopyDensity}%</td>
                  <td>{record.meanHeight} m</td>
                  <td>{record.surveyedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
