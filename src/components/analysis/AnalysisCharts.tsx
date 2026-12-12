import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalysisChartSeries, AnalysisKind, AnalysisPayload } from "../../services/analyticsService";

interface ChartDefinition {
  key: keyof AnalysisPayload["charts"];
  title: string;
  description: string;
  type?: "bar" | "line" | "scatter";
}

const DEFINITIONS: Record<AnalysisKind, ChartDefinition[]> = {
  "tree-detection": [
    { key: "confidence_distribution", title: "Detection confidence", description: "Detected trees grouped by confidence band." },
    { key: "by_flight", title: "Count by flight", description: "Tree detections contributed by each selected sortie." },
    { key: "by_plot", title: "Count by monitoring plot", description: "Spatially intersected tree detections by plot." },
    { key: "trend", title: "Detection trend", description: "Result creation trend for this mission.", type: "line" },
  ],
  "species-classification": [
    { key: "by_species", title: "Species distribution", description: "Final or top-ranked species results." },
    { key: "by_flight", title: "Species results by flight", description: "Classified trees contributed by each sortie." },
    { key: "by_plot", title: "Species results by plot", description: "Classifications spatially grouped by monitoring plot." },
    { key: "validation", title: "Predicted versus reviewed", description: "Current validation-state distribution." },
  ],
  "canopy-height": [
    { key: "value_distribution", title: "Canopy-height distribution", description: "Height estimates grouped into five-metre bands." },
    { key: "by_species", title: "Height records by species", description: "Available estimates grouped by final species." },
    { key: "by_plot", title: "Height records by plot", description: "Height estimates spatially grouped by plot." },
    { key: "ground_truth_comparison", title: "AI versus ground truth", description: "Estimated and field-measured height.", type: "scatter" },
  ],
  "age-approximation": [
    { key: "value_distribution", title: "Approximate-age distribution", description: "Approximate estimates grouped into five-year bands." },
    { key: "by_species", title: "Age references by species", description: "Approximate-age results grouped by species." },
    { key: "by_plot", title: "Age references by plot", description: "Approximate-age records spatially grouped by plot." },
    { key: "ground_truth_comparison", title: "Estimate versus reference age", description: "Approximate AI result against available field reference.", type: "scatter" },
  ],
};

function StandardChart({ data, type = "bar" }: { data: AnalysisChartSeries[]; type?: ChartDefinition["type"] }) {
  if (type === "scatter") {
    const points = data.filter((item) => item.reference != null).map((item) => ({
      name: item.label,
      estimate: Number(item.value),
      reference: Number(item.reference),
    }));
    return <ResponsiveContainer height={260} minWidth={0} width="100%">
      <ScatterChart margin={{ left: 4, right: 18, top: 12, bottom: 12 }}>
        <CartesianGrid strokeDasharray="3 3"/>
        <XAxis dataKey="reference" name="Reference" type="number" unit=""/>
        <YAxis dataKey="estimate" name="Estimate" type="number" unit=""/>
        <Tooltip cursor={{ strokeDasharray: "3 3" }}/>
        <Legend/>
        <Scatter data={points} fill="#176B4D" name="Estimate / reference"/>
      </ScatterChart>
    </ResponsiveContainer>;
  }
  if (type === "line") {
    return <ResponsiveContainer height={260} minWidth={0} width="100%">
      <LineChart data={data} margin={{ left: 4, right: 18, top: 12, bottom: 12 }}>
        <CartesianGrid strokeDasharray="3 3"/>
        <XAxis dataKey="label" minTickGap={22}/>
        <YAxis allowDecimals={false}/>
        <Tooltip/>
        <Line dataKey="value" dot={{ r: 3 }} name="Results" stroke="#176B4D" strokeWidth={2.5} type="monotone"/>
      </LineChart>
    </ResponsiveContainer>;
  }
  return <ResponsiveContainer height={260} minWidth={0} width="100%">
    <BarChart data={data} margin={{ left: 4, right: 18, top: 12, bottom: 12 }}>
      <CartesianGrid strokeDasharray="3 3"/>
      <XAxis dataKey="label" minTickGap={18}/>
      <YAxis allowDecimals={false}/>
      <Tooltip/>
      <Bar dataKey="value" fill="#176B4D" name="Records" radius={[5, 5, 0, 0]}/>
    </BarChart>
  </ResponsiveContainer>;
}

export function AnalysisCharts({ kind, payload }: { kind: AnalysisKind; payload: AnalysisPayload }) {
  return <section className="analysis-chart-grid" aria-label="Analysis charts">
    {DEFINITIONS[kind].map((definition) => {
      const data = payload.charts[definition.key] ?? [];
      return <article className="panel analysis-chart-card" key={definition.key}>
        <header><div><h3>{definition.title}</h3><p>{definition.description}</p></div><span>{data.length} groups</span></header>
        {data.length
          ? <div aria-label={`${definition.title} chart`} role="img"><StandardChart data={data} type={definition.type}/></div>
          : <div className="analysis-chart-empty"><strong>No chart data yet</strong><span>Complete the related processing or validation step to populate this view.</span></div>}
      </article>;
    })}
  </section>;
}
