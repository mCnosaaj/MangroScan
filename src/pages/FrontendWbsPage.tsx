import { CheckCircle2, Filter, ListChecks, Search, TimerReset } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { wbsTasks } from "../data/mockData";

export function FrontendWbsPage() {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("All");
  const filteredTasks = useMemo(
    () =>
      wbsTasks.filter(
        (task) =>
          `${task.id} ${task.task} ${task.owner}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (phase === "All" || task.phase === phase),
      ),
    [phase, query],
  );
  const overallProgress = Math.round(
    wbsTasks.reduce((total, task) => total + task.progress, 0) / wbsTasks.length,
  );

  return (
    <div className="page">
      <PageHeader
        description="Capstone delivery plan for the dashboard, GIS workflows, AI results, validation, and reporting."
        eyebrow="Project delivery"
        title="Front-end Work Breakdown Structure"
      />
      <section className="stats-grid stats-grid--three">
        <StatCard
          detail="Representative capstone work packages"
          icon={ListChecks}
          label="Tracked tasks"
          value={`${wbsTasks.length}`}
        />
        <StatCard
          accent="cyan"
          detail="Weighted across the current work plan"
          icon={CheckCircle2}
          label="Overall progress"
          progress={overallProgress}
          value={`${overallProgress}%`}
        />
        <StatCard
          accent="gold"
          detail="High-complexity GIS and integration tasks"
          icon={TimerReset}
          label="Critical tasks"
          value={`${wbsTasks.filter((task) => task.complexity === "High").length}`}
        />
      </section>

      <section className="panel toolbar">
        <div className="toolbar__search">
          <Search size={17} />
          <input
            aria-label="Search WBS tasks"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search task, ID, or owner"
            value={query}
          />
        </div>
        <label className="toolbar__select">
          <Filter size={16} />
          <select
            aria-label="Filter WBS by phase"
            onChange={(event) => setPhase(event.target.value)}
            value={phase}
          >
            <option>All</option>
            <option>Foundation</option>
            <option>Operations</option>
            <option>AI Results</option>
            <option>Validation</option>
            <option>Reporting</option>
          </select>
        </label>
      </section>

      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Task</th>
                <th>Owner</th>
                <th>Phase</th>
                <th>Complexity</th>
                <th>Status</th>
                <th>Progress</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map((task) => (
                <tr key={task.id}>
                  <td>
                    <strong>{task.id}</strong>
                  </td>
                  <td>{task.task}</td>
                  <td>{task.owner}</td>
                  <td>{task.phase}</td>
                  <td>
                    <StatusBadge status={task.complexity} />
                  </td>
                  <td>
                    <StatusBadge status={task.status} />
                  </td>
                  <td>
                    <span className="table-progress">
                      <span className="progress">
                        <span style={{ width: `${task.progress}%` }} />
                      </span>
                      {task.progress}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
