import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Calculator, Download, FlaskConical, Info, TrendingDown, TrendingUp } from "lucide-react";
import { api, ApiError } from "../services/api";
import {
  useAlertTimeline,
  useCpis,
  useDatasets,
  useDowntime,
  useDowntimeComparison,
  useEvaluations,
  useOverview,
  usePerformance,
} from "../services/queries";
import type { MetricEnvelope } from "../services/types";
import { useUi } from "../stores/ui";
import { BarChart, Gauge, LineChart, RiskBar } from "../components/charts/charts";
import {
  Badge,
  Button,
  Empty,
  Field,
  InlineStatus,
  KeyValue,
  Metric,
  MetricDrawer,
  OriginBadge,
  Panel,
  SectionTitle,
  Skeleton,
  Tabs,
  TextInput,
  cn,
} from "../components/ui";
import { ALERT_LABEL, formatDateTime, formatNumber, pctOrDash } from "../lib/format";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function ConfusionMatrix({ tp, fp, fn }: { tp: number; fp: number; fn: number }) {
  const cells = [
    { label: "True positive", value: tp, tone: "text-healthy" },
    { label: "False positive", value: fp, tone: "text-warning" },
    { label: "False negative", value: fn, tone: "text-critical" },
    { label: "Annotated objects", value: tp + fn, tone: "text-mineral" },
  ];
  return (
    <div className="grid grid-cols-2 gap-px bg-line/40">
      {cells.map((cell) => (
        <div key={cell.label} className="bg-graphite px-3 py-2">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">{cell.label}</div>
          <div className={cn("numeric text-[20px] font-light", cell.tone)}>{cell.value}</div>
        </div>
      ))}
    </div>
  );
}

function Scenario() {
  const [inputs, setInputs] = useState({
    downtime_before_hours: 60,
    downtime_after_hours: 42,
    cost_per_hour_inr: 85000,
    investment_inr: 1200000,
    recurring_monthly_inr: 25000,
  });
  const scenario = useMutation({ mutationFn: (body: Record<string, number>) => api.scenario(body) });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
      <div className="space-y-2.5">
        <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-info">
          <Calculator size={11} /> Isolated scenario
        </div>
        {[
          ["downtime_before_hours", "Monthly downtime before (h)"],
          ["downtime_after_hours", "Monthly downtime after (h)"],
          ["cost_per_hour_inr", "Downtime cost (₹/h)"],
          ["investment_inr", "Initial investment (₹)"],
          ["recurring_monthly_inr", "Recurring monthly cost (₹)"],
        ].map(([key, label]) => (
          <Field key={key} label={label} htmlFor={`scenario-${key}`}>
            <TextInput
              id={`scenario-${key}`}
              type="number"
              min={0}
              value={inputs[key as keyof typeof inputs]}
              onChange={(event) =>
                setInputs((current) => ({ ...current, [key]: Number(event.target.value) }))
              }
            />
          </Field>
        ))}
        <Button
          variant="secondary"
          className="w-full"
          loading={scenario.isPending}
          onClick={() => scenario.mutate(inputs)}
        >
          Calculate
        </Button>
        <p className="text-[10px] leading-relaxed text-muted/60">
          Hypothetical arithmetic only. It does not read plant downtime records and writes nothing.
        </p>
        {scenario.isError ? (
          <InlineStatus tone="critical">
            {scenario.error instanceof ApiError ? scenario.error.message : "Check the inputs."}
          </InlineStatus>
        ) : null}
      </div>
      <div>
        {scenario.data ? (
          <div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric
                label="Monthly net"
                value={inr.format(scenario.data.results.monthly_net_benefit_inr ?? 0)}
                tone="healthy"
                note="gross benefit minus recurring cost"
              />
              <Metric
                label="Annual net"
                value={inr.format(scenario.data.results.annual_net_benefit_inr ?? 0)}
                note="12 × monthly net"
              />
              <Metric
                label="Payback"
                value={
                  scenario.data.results.payback_months !== null
                    ? `${scenario.data.results.payback_months} mo`
                    : "Not reached"
                }
                note="investment ÷ monthly net"
              />
              <Metric
                label="Downtime saved"
                value={formatNumber(scenario.data.results.downtime_difference_hours, 1)}
                unit="h / month"
                note={pctOrDash(scenario.data.results.downtime_difference_percent)}
              />
            </div>
            <div className="mt-3 border border-info/20 bg-info/[0.04] p-3 text-[11px] leading-relaxed text-muted">
              <div className="mb-1 flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.12em] text-info">
                <Info size={11} /> Hypothetical
              </div>
              {scenario.data.notes.map((note) => (
                <p key={note}>· {note}</p>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 border border-dashed border-line/50 text-center">
            <FlaskConical size={20} className="text-line" />
            <p className="text-[12px] text-muted">Set assumptions and calculate.</p>
            <p className="max-w-[38ch] text-[10.5px] text-muted/60">
              The result is a projection, not evidence that this deployment saves that amount.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function EvaluationTab() {
  const performance = usePerformance(true);
  const datasets = useDatasets();
  const evaluations = useEvaluations();
  const [datasetId, setDatasetId] = useState<string>("");
  const [iou, setIou] = useState("0.3");
  const [error, setError] = useState<string | null>(null);
  const evaluate = useMutation({
    mutationFn: () => api.evaluate({ dataset_id: Number(datasetId), iou_threshold: Number(iou) }),
    onSuccess: () => {
      performance.refetch();
      evaluations.refetch();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Evaluation failed."),
  });

  const dataset = datasets.data?.datasets[0];
  const latest = performance.data?.results[0];
  const metrics = performance.data?.metrics ?? {};

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel
        className="xl:col-span-8"
        title="Held-out evaluation"
        subtitle={performance.data?.dataset ? `${performance.data.dataset.code} · ${performance.data.dataset.split} · ${performance.data.dataset.sample_count} scenes` : "Loading"}
        action={performance.data?.dataset ? <OriginBadge origin={performance.data.dataset.data_origin} /> : null}
      >
        {performance.isLoading ? (
          <Skeleton className="h-32" />
        ) : performance.data?.available && latest ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              {(["precision", "recall", "f1"] as const).map((key) => {
                const metric = metrics[key] as MetricEnvelope | undefined;
                return (
                  <div key={key} className="border border-line/50 px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">{metric?.label ?? key}</div>
                    <div className="numeric text-[24px] font-light text-mineral">
                      {metric?.value !== null && metric?.value !== undefined ? metric.value.toFixed(3) : "Undefined"}
                    </div>
                    <div className="mono mt-0.5 text-[9px] text-muted/50">{metric?.formula}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Matching outcome</div>
                <ConfusionMatrix tp={latest.tp} fp={latest.fp} fn={latest.fn} />
              </div>
              <div>
                <div className="mb-1.5 text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Criteria</div>
                <KeyValue label="IoU threshold">{latest.matching_iou}</KeyValue>
                <KeyValue label="Model">{latest.model_version}</KeyValue>
                <KeyValue label="Measurement error">
                  {latest.measurement_error_mm !== null ? `${latest.measurement_error_mm.toFixed(1)} mm` : "Unavailable"}
                  <span className="ml-1 text-[9.5px] text-muted/50">(n={latest.measurement_error_n})</span>
                </KeyValue>
                <KeyValue label="Evaluated">{formatDateTime(latest.created_at)}</KeyValue>
                <KeyValue label="Verification">{latest.data_origin === "DEMO" ? "PARTIAL · synthetic" : "VERIFIED"}</KeyValue>
              </div>
            </div>
            <p className="mt-2 border-t border-line/50 pt-2 text-[10.5px] leading-relaxed text-muted/70">
              {latest.notes}
            </p>
          </>
        ) : (
          <Empty title="No evaluation has been run" icon={<FlaskConical size={20} />}>
            {performance.data?.reason ?? "Annotated ground truth is required before any accuracy figure can be shown."}
          </Empty>
        )}
      </Panel>

      <Panel className="xl:col-span-4" title="Run an evaluation" subtitle="Replays the detector on annotated scenes">
        <div className="space-y-2.5">
          <Field label="Dataset" htmlFor="evaluation-dataset">
            <select
              id="evaluation-dataset"
              value={datasetId || String(dataset?.id ?? "")}
              onChange={(event) => setDatasetId(event.target.value)}
              className="w-full rounded-[2px] border border-line bg-void/60 px-2.5 py-[7px] text-[12px] text-mineral"
            >
              {(datasets.data?.datasets ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.item_count} scenes · {item.split}
                </option>
              ))}
            </select>
          </Field>
          <Field label="IoU threshold" htmlFor="evaluation-iou" hint="A candidate matches when intersection over union reaches this value.">
            <TextInput
              id="evaluation-iou"
              type="number"
              min={0.05}
              max={0.95}
              step={0.05}
              value={iou}
              onChange={(event) => setIou(event.target.value)}
            />
          </Field>
          {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
          <Button
            variant="primary"
            className="w-full"
            loading={evaluate.isPending}
            disabled={!dataset}
            onClick={() => {
              setError(null);
              evaluate.mutate();
            }}
          >
            Run evaluation
          </Button>
          <p className="text-[10px] leading-relaxed text-muted/60">
            This stores a new evaluation record. It does not change the detector or any historical result.
          </p>
        </div>
        {dataset ? (
          <div className="mt-3 border-t border-line/50 pt-2">
            <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Dataset</div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{dataset.description}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge tone="neutral">{dataset.license}</Badge>
              <Badge tone="neutral">{dataset.verification_status}</Badge>
              <OriginBadge origin={dataset.data_origin} compact />
            </div>
          </div>
        ) : null}
      </Panel>

      <Panel className="xl:col-span-12" title="Evaluation history" bodyClassName="p-0">
        {evaluations.data?.evaluations.length ? (
          <div className="overflow-x-auto">
            <table className="table-dense w-full min-w-[720px] text-left">
              <thead>
                <tr>
                  <th className="px-3 py-1.5">Run</th>
                  <th className="px-2 py-1.5">Model</th>
                  <th className="px-2 py-1.5">IoU</th>
                  <th className="px-2 py-1.5">TP</th>
                  <th className="px-2 py-1.5">FP</th>
                  <th className="px-2 py-1.5">FN</th>
                  <th className="px-2 py-1.5">Precision</th>
                  <th className="px-2 py-1.5">Recall</th>
                  <th className="px-2 py-1.5">F1</th>
                  <th className="px-2 py-1.5">Origin</th>
                  <th className="px-2 py-1.5">When</th>
                </tr>
              </thead>
              <tbody>
                {evaluations.data.evaluations.map((row) => {
                  const record = row as unknown as {
                    id: number;
                    model_version: string;
                    matching_iou: number;
                    true_positives: number;
                    false_positives: number;
                    false_negatives: number;
                    precision: number | null;
                    recall: number | null;
                    f1: number | null;
                    data_origin: "DEMO" | "MEASURED";
                    created_at: string;
                  };
                  return (
                    <tr key={record.id}>
                      <td className="mono px-3 py-1.5 text-muted">{record.id}</td>
                      <td className="mono px-2 py-1.5 text-[10px] text-muted">{record.model_version}</td>
                      <td className="numeric px-2 py-1.5">{record.matching_iou}</td>
                      <td className="numeric px-2 py-1.5 text-healthy">{record.true_positives}</td>
                      <td className="numeric px-2 py-1.5 text-warning">{record.false_positives}</td>
                      <td className="numeric px-2 py-1.5 text-critical">{record.false_negatives}</td>
                      <td className="numeric px-2 py-1.5">{record.precision?.toFixed(3) ?? "—"}</td>
                      <td className="numeric px-2 py-1.5">{record.recall?.toFixed(3) ?? "—"}</td>
                      <td className="numeric px-2 py-1.5">{record.f1?.toFixed(3) ?? "—"}</td>
                      <td className="px-2 py-1.5">
                        <OriginBadge origin={record.data_origin} compact />
                      </td>
                      <td className="px-2 py-1.5 text-[10px] text-muted/70">{formatDateTime(record.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No evaluation records" compact>
            Run an evaluation to produce the first row.
          </Empty>
        )}
      </Panel>
    </div>
  );
}

export default function Analytics() {
  const days = useUi((state) => state.days);
  const equipmentId = useUi((state) => state.equipmentId);
  const includeDemo = useUi((state) => state.includeDemo);
  const overview = useOverview({ days, equipmentId, includeDemo });
  const demoCpis = useCpis("DEMO", Math.max(90, days), equipmentId);
  const measuredCpis = useCpis("MEASURED", Math.max(90, days), equipmentId);
  const downtime = useDowntime(Math.max(days, 90), equipmentId);
  const comparison = useDowntimeComparison(30, equipmentId);
  const alerts = useAlertTimeline(days, equipmentId);
  const provenance = useQuery({ queryKey: ["provenance", days, equipmentId], queryFn: () => api.provenance(days) });
  const [tab, setTab] = useState<"operation" | "reliability" | "evaluation" | "economics">("operation");
  const [metric, setMetric] = useState<MetricEnvelope | null>(null);

  const data = overview.data;
  const activity = useMemo(
    () =>
      (data?.detection_activity ?? []).map((row) => ({
        label: new Date(`${row.date}T00:00:00`).toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
        detections: row.detections,
        candidates: row.candidates,
        high: row.high_risk,
      })),
    [data?.detection_activity],
  );

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Analytics and evidence"
        title="What the record supports"
        description="Every figure carries its definition, sample size and provenance. Where a denominator is missing, the value is unavailable rather than zero."
        action={
          <a href={api.exportAnalyticsUrl(days, includeDemo)} download>
            <Button variant="secondary">
              <Download size={13} /> Export metrics (CSV)
            </Button>
          </a>
        }
      />

      <div className="mt-4 border-b border-line/60">
        <Tabs
          tabs={[
            { id: "operation", label: "Operation" },
            { id: "reliability", label: "Reliability" },
            { id: "evaluation", label: "Evaluation" },
            { id: "economics", label: "Economics" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === "operation" ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            {data
              ? ["detections", "high_risk", "pending_reviews", "delivery_rate"].map((key) => {
                  const envelope = data.metrics[key];
                  if (!envelope) return null;
                  return (
                    <div key={key} className="border border-line/60 bg-graphite/60 px-3 py-2.5">
                      <Metric
                        label={envelope.label}
                        value={
                          envelope.unit === "%"
                            ? pctOrDash(envelope.value)
                            : formatNumber(envelope.value)
                        }
                        note={`${envelope.sample_size} samples · ${envelope.verification.toLowerCase()}`}
                        unavailable={!envelope.available}
                        onExplain={() => setMetric(envelope)}
                        tone={key === "high_risk" ? "critical" : undefined}
                      />
                    </div>
                  );
                })
              : Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-20" />)}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
            <Panel className="xl:col-span-8" title="Detections and candidates" subtitle={`${days} day window`}>
              {overview.isLoading ? (
                <Skeleton className="h-[220px]" />
              ) : (
                <LineChart
                  ariaLabel="Detection runs and candidate counts over time"
                  rows={activity}
                  height={230}
                  series={[
                    { key: "detections", label: "Detection runs", color: "#d28c5b", area: true },
                    { key: "candidates", label: "Candidates", color: "#75a9c5" },
                    { key: "high", label: "High risk", color: "#ef5350" },
                  ]}
                />
              )}
            </Panel>
            <Panel className="xl:col-span-4" title="Risk mix" subtitle={data ? `${data.counts.candidates} assessments` : ""}>
              {data ? <RiskBar distribution={data.risk_distribution} showLegend /> : <Skeleton className="h-16" />}
              <div className="mt-3 space-y-1.5 border-t border-line/50 pt-2 text-[11px] text-muted">
                <div className="flex justify-between">
                  <span>Detections</span>
                  <span className="numeric text-mineral">{data?.counts.detections ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span>Incidents</span>
                  <span className="numeric text-mineral">{data?.counts.incidents ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span>Alerts delivered</span>
                  <span className="numeric text-mineral">
                    {data ? `${data.alerts.delivered}/${data.alerts.created}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Median delivery latency</span>
                  <span className="numeric text-mineral">
                    {data?.alerts.median_latency_ms !== null && data?.alerts.median_latency_ms !== undefined
                      ? `${data.alerts.median_latency_ms} ms`
                      : "Not measured"}
                  </span>
                </div>
              </div>
            </Panel>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
            <Panel className="xl:col-span-7" title="Equipment comparison" subtitle={`${days} day window`} bodyClassName="p-0">
              {data ? (
                <div className="overflow-x-auto">
                  <table className="table-dense w-full min-w-[620px] text-left">
                    <thead>
                      <tr>
                        <th className="px-3 py-1.5">Equipment</th>
                        <th className="px-2 py-1.5">Stage</th>
                        <th className="px-2 py-1.5">Runs</th>
                        <th className="px-2 py-1.5">Candidates</th>
                        <th className="px-2 py-1.5">High risk</th>
                        <th className="px-2 py-1.5">Incidents</th>
                        <th className="px-2 py-1.5">Open</th>
                        <th className="px-2 py-1.5">Last run</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.equipment.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-1.5 text-mineral">{item.code}</td>
                          <td className="px-2 py-1.5 text-[10.5px] text-muted">{item.stage}</td>
                          <td className="numeric px-2 py-1.5">{item.detections}</td>
                          <td className="numeric px-2 py-1.5">{item.candidates}</td>
                          <td className="numeric px-2 py-1.5 text-critical">{item.high_risk}</td>
                          <td className="numeric px-2 py-1.5">{item.incidents}</td>
                          <td className="numeric px-2 py-1.5 text-warning">{item.pending_reviews}</td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-[10px] text-muted/60">
                            {item.last_detection_at ? formatDateTime(item.last_detection_at) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Skeleton className="m-3 h-20" />
              )}
            </Panel>

            <Panel className="xl:col-span-5" title="Downtime" subtitle={`${Math.max(days, 90)} day records`}>
              {downtime.isLoading ? (
                <Skeleton className="h-20" />
              ) : downtime.data ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Hours</div>
                      <div className="numeric text-[18px] font-light text-mineral">{downtime.data.total_hours.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Records</div>
                      <div className="numeric text-[18px] font-light text-mineral">{downtime.data.records}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Verified</div>
                      <div className="numeric text-[18px] font-light text-healthy">
                        {downtime.data.verified_records}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2">
                    <BarChart
                      horizontal
                      ariaLabel="Downtime hours by equipment"
                      data={downtime.data.by_equipment.map((item) => ({ label: item.equipment, value: Math.round(item.hours), tone: "#75a9c5" }))}
                      unit=" h"
                    />
                  </div>
                  <p className="mt-2 border-t border-line/50 pt-2 text-[10px] leading-relaxed text-muted/60">
                    {downtime.data.origins && Object.keys(downtime.data.origins).length
                      ? `Origins: ${Object.entries(downtime.data.origins)
                          .map(([key, value]) => `${key} ${value}`)
                          .join(", ")}. `
                      : ""}
                    Operator-entered records are not validated against plant logs.
                  </p>
                </>
              ) : (
                <Empty title="No downtime records" compact />
              )}
            </Panel>
          </div>

          <Panel
            className="mt-3"
            title="Metric catalogue"
            subtitle="Every figure, its definition and its evidence base"
            bodyClassName="p-0"
          >
            {data ? (
              <div className="overflow-x-auto">
                <table className="table-dense w-full min-w-[720px] text-left">
                  <thead>
                    <tr>
                      <th className="px-3 py-1.5">Metric</th>
                      <th className="px-2 py-1.5">Value</th>
                      <th className="px-2 py-1.5">Samples</th>
                      <th className="px-2 py-1.5">Verification</th>
                      <th className="px-2 py-1.5">Source</th>
                      <th className="px-2 py-1.5">Limitation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(data.metrics).map((envelope) => (
                      <tr
                        key={envelope.key}
                        onClick={() => setMetric(envelope)}
                        className="cursor-pointer transition-colors hover:bg-elevated/40"
                      >
                        <td className="px-3 py-1.5 text-[11px] text-mineral/90">
                          {envelope.label}
                          <span className="ml-1.5 text-muted/40">?</span>
                        </td>
                        <td className={cn("numeric px-2 py-1.5", envelope.available ? "text-mineral" : "text-unknown")}>
                          {envelope.available
                            ? envelope.unit === "%"
                              ? pctOrDash(envelope.value)
                              : formatNumber(envelope.value)
                            : "Unavailable"}
                        </td>
                        <td className="numeric px-2 py-1.5 text-muted">{envelope.sample_size}</td>
                        <td className="px-2 py-1.5 text-[10px] uppercase tracking-[0.08em] text-muted/70">
                          {envelope.verification.toLowerCase()}
                        </td>
                        <td className="px-2 py-1.5 text-[10px] text-muted/60">{envelope.source}</td>
                        <td className="max-w-[280px] truncate px-2 py-1.5 text-[10px] text-muted/50">
                          {envelope.limitations || "None recorded"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Skeleton className="m-3 h-20" />
            )}
          </Panel>

          <Panel className="mt-3" title="Period comparison" subtitle="Last 30 days against the preceding 30">
            {comparison.data ? (
              comparison.data.available ? (
                <div className="flex flex-wrap items-end gap-6">
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Current</div>
                    <div className="numeric text-[24px] font-light text-mineral">{comparison.data.current.hours.toFixed(1)} h</div>
                    <div className="text-[10px] text-muted/60">{comparison.data.current.records} records</div>
                  </div>
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Previous</div>
                    <div className="numeric text-[24px] font-light text-muted">{comparison.data.previous.hours.toFixed(1)} h</div>
                    <div className="text-[10px] text-muted/60">{comparison.data.previous.records} records</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {comparison.data.difference_hours >= 0 ? (
                      <TrendingUp size={16} className="text-critical" />
                    ) : (
                      <TrendingDown size={16} className="text-healthy" />
                    )}
                    <div>
                      <div className="numeric text-[24px] font-light text-mineral">
                        {comparison.data.difference_hours >= 0 ? "+" : ""}
                        {comparison.data.difference_hours.toFixed(1)} h
                      </div>
                      <div className="text-[10px] text-muted/60">
                        {comparison.data.percent_change !== null ? `${comparison.data.percent_change.toFixed(1)}%` : "No baseline"}
                      </div>
                    </div>
                  </div>
                  <p className="max-w-[46ch] text-[10px] leading-relaxed text-muted/60">
                    {comparison.data.notes.join(" ")}
                  </p>
                </div>
              ) : (
                <p className="text-[11.5px] text-muted">
                  Not enough records in both periods for a comparison.{" "}
                  {comparison.data.notes.join(" ")}
                </p>
              )
            ) : (
              <Skeleton className="h-16" />
            )}
          </Panel>
        </>
      ) : null}

      {tab === "reliability" ? (
        <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-7" title="Composite protection index" subtitle="Experimental · weights defined in the backend">
            {demoCpis.data ? (
              <>
                <div className="flex flex-wrap items-start gap-5">
                  <Gauge
                    value={demoCpis.data.score}
                    label="CPIS"
                    coverage={demoCpis.data.coverage}
                    size={168}
                  />
                  <div className="min-w-[200px] flex-1 space-y-1.5">
                    {demoCpis.data.components.map((component) => (
                      <div key={component.key}>
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="text-muted">
                            {component.label} <span className="text-muted/50">×{component.weight}</span>
                          </span>
                          <span className={cn("numeric", component.available ? "text-mineral" : "text-unknown")}>
                            {component.value !== null ? component.value.toFixed(3) : "n/a"}
                          </span>
                        </div>
                        <div className="mt-0.5 h-1 w-full bg-elevated/60">
                          <div
                            className="h-full bg-copper/70"
                            style={{ width: `${(component.value ?? 0) * 100}%` }}
                          />
                        </div>
                        <div className="mt-0.5 text-[9px] text-muted/50">
                          n={component.sample_size} · {component.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {demoCpis.data.missing.length ? (
                  <div className="mt-2">
                    <InlineStatus tone="warning">
                      Missing components: {demoCpis.data.missing.join(", ")}. The score is down-weighted, not
                      imputed.
                    </InlineStatus>
                  </div>
                ) : null}
                <div className="mt-3 border-t border-line/50 pt-2">
                  <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Sensitivity</div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {demoCpis.data.sensitivity.map((variant) => (
                      <span key={variant.name} className="border border-line/50 px-2 py-1 text-[10.5px] text-muted">
                        {variant.name}: <span className="numeric text-mineral">{variant.score !== null ? variant.score.toFixed(3) : "n/a"}</span>
                      </span>
                    ))}
                    <span className="border border-line/50 px-2 py-1 text-[10.5px] text-muted">
                      range:{" "}
                      <span className="numeric text-mineral">
                        {demoCpis.data.range.min !== null ? demoCpis.data.range.min.toFixed(3) : "—"} –{" "}
                        {demoCpis.data.range.max !== null ? demoCpis.data.range.max.toFixed(3) : "—"}
                      </span>
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone="info">{demoCpis.data.environment} records</Badge>
                  <Badge tone="neutral">{demoCpis.data.calculation_version}</Badge>
                  <Badge tone={demoCpis.data.complete ? "healthy" : "warning"}>
                    {demoCpis.data.complete ? "complete evidence" : "partial evidence"}
                  </Badge>
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted/60">{demoCpis.data.notes.join(" ")}</p>
              </>
            ) : (
              <Skeleton className="h-40" />
            )}
          </Panel>

          <Panel className="xl:col-span-5" title="Measured records only" subtitle="No demo contribution">
            {measuredCpis.data ? (
              measuredCpis.data.available ? (
                <div className="flex items-start gap-4">
                  <Gauge value={measuredCpis.data.score} label="CPIS" coverage={measuredCpis.data.coverage} />
                  <p className="text-[11px] leading-relaxed text-muted">{measuredCpis.data.notes.join(" ")}</p>
                </div>
              ) : (
                <Empty title="Score unavailable" compact>
                  Missing {measuredCpis.data.missing.join(", ") || "all components"}. This is the honest state until
                  real records exist; a placeholder score would misrepresent the system.
                </Empty>
              )
            ) : (
              <Skeleton className="h-24" />
            )}
            <div className="mt-3 space-y-1 border-t border-line/50 pt-2">
              {(["R", "T", "D", "A", "S"] as const).map((key) => (
                <div key={key} className="flex justify-between text-[10.5px] text-muted">
                  <span>{key}</span>
                  <span className="numeric text-muted/70">
                    {measuredCpis.data?.components.find((component) => component.key === key)?.value?.toFixed(3) ?? "n/a"}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="xl:col-span-7" title="Alert delivery" subtitle="Receipts, not assumptions">
            {alerts.data ? (
              <>
                <LineChart
                  ariaLabel="Alert creation and delivery over time"
                  rows={alerts.data.series.map((row) => ({
                    label: new Date(`${row.date}T00:00:00`).toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
                    created: row.created,
                    delivered: row.delivered,
                    unverified: row.unverified,
                    failed: row.failed,
                  }))}
                  height={190}
                  series={[
                    { key: "created", label: "Created", color: "#d28c5b" },
                    { key: "delivered", label: "Delivered", color: "#48b88b" },
                    { key: "unverified", label: "Unverified", color: "#75a9c5", dashed: true },
                    { key: "failed", label: "Failed", color: "#ef5350" },
                  ]}
                />
                <div className="mt-2 flex flex-wrap gap-2 border-t border-line/50 pt-2">
                  {Object.entries(alerts.data.states).map(([state, count]) => (
                    <span key={state} className="border border-line/50 px-2 py-0.5 text-[10px] text-muted">
                      {ALERT_LABEL[state as keyof typeof ALERT_LABEL] ?? state}: <span className="numeric text-mineral">{count}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted/60">
                  A created alert is not a delivered alert. The local test receiver returns a receipt; only that receipt
                  moves the state to delivered.
                </p>
              </>
            ) : (
              <Skeleton className="h-32" />
            )}
          </Panel>

          <Panel className="xl:col-span-5" title="Provenance" subtitle="Where each record came from">
            {provenance.data ? (
              <div className="space-y-2.5">
                {(["runs", "candidates", "incidents"] as const).map((section) => {
                  const values = (provenance.data as Record<string, Record<string, number>>)[section] ?? {};
                  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
                  return (
                    <div key={section}>
                      <div className="flex justify-between text-[10px] uppercase tracking-[0.12em] text-muted/60">
                        <span>{section}</span>
                        <span className="numeric">{total}</span>
                      </div>
                      {Object.entries(values).map(([origin, count]) => (
                        <div key={origin} className="mt-0.5 flex items-center gap-2">
                          <span className="w-24 shrink-0 text-[10px] text-muted">{origin}</span>
                          <span className="h-1 flex-1 bg-elevated/60">
                            <span
                              className="block h-full bg-copper/60"
                              style={{ width: `${total ? (count / total) * 100 : 0}%` }}
                            />
                          </span>
                          <span className="numeric w-6 text-right text-[10px] text-muted/70">{count}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
                <p className="border-t border-line/50 pt-2 text-[9.5px] leading-relaxed text-muted/50">
                  Definitions are maintained in the backend provenance service and surfaced verbatim in the API.
                </p>
              </div>
            ) : (
              <Skeleton className="h-32" />
            )}
          </Panel>
        </div>
      ) : null}

      {tab === "evaluation" ? <div className="mt-3"><EvaluationTab /></div> : null}

      {tab === "economics" ? (
        <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-8" title="Scenario calculator" subtitle="Projection, not a recorded result">
            <Scenario />
          </Panel>
          <Panel className="xl:col-span-4" title="What this does not do">
            <ul className="space-y-2 text-[11px] leading-relaxed text-muted">
              <li>· It does not claim a measured reduction in downtime.</li>
              <li>· It does not include the cost of missed detections or false escalations.</li>
              <li>· It does not model installation, training or maintenance labour beyond the recurring field.</li>
              <li>· It writes no record and appears in no dashboard.</li>
            </ul>
            <div className="mt-3">
              <Link to="/analytics?tab=reliability" className="hidden" aria-hidden />
              <InlineStatus tone="info">
                Realized benefit requires recorded outcomes over time. The register captures them incident by incident.
              </InlineStatus>
            </div>
          </Panel>
        </div>
      ) : null}

      <MetricDrawer metric={metric} onClose={() => setMetric(null)} />
    </div>
  );
}
