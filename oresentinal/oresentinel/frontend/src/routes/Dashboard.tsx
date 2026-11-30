import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  Clock,
  Gauge as GaugeIcon,
  ScanLine,
  ShieldAlert,
} from "lucide-react";
import {
  useCpis,
  useEquipment,
  useIncidents,
  useOverview,
  useRuns,
} from "../services/queries";
import { useUi } from "../stores/ui";
import { EquipmentViewer } from "../components/equipment/EquipmentViewer";
import { BarChart, Gauge, LineChart, RiskBar } from "../components/charts/charts";
import {
  Badge,
  Button,
  Drawer,
  Empty,
  InlineStatus,
  Metric,
  MetricDrawer,
  OriginBadge,
  Panel,
  SectionTitle,
  Skeleton,
  cn,
} from "../components/ui";
import {
  ALERT_LABEL,
  INCIDENT_LABEL,
  RISK_LABEL,
  RISK_TONE,
  formatDateTime,
  formatNumber,
  pctOrDash,
  relativeTime,
} from "../lib/format";
import type { MetricEnvelope } from "../services/types";

export default function Dashboard() {
  const navigate = useNavigate();
  const equipmentId = useUi((state) => state.equipmentId);
  const setEquipmentId = useUi((state) => state.setEquipmentId);
  const days = useUi((state) => state.days);
  const includeDemo = useUi((state) => state.includeDemo);
  const equipment = useEquipment();
  const overview = useOverview({ days, equipmentId, includeDemo });
  const cpis = useCpis("DEMO", Math.max(90, days), equipmentId);
  const runs = useRuns({ days, equipmentId, pageSize: 6 });
  const incidents = useIncidents({ days: Math.max(days, 60), equipmentId, pageSize: 5 });
  const [metric, setMetric] = useState<MetricEnvelope | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const dayRuns = useRuns({ days: 365, equipmentId, onDate: day ?? undefined, pageSize: 40 });

  const activeEquipment =
    equipment.data?.equipment.find((item) => item.id === equipmentId) ?? equipment.data?.equipment[0];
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

  const topEquipment = useMemo(
    () =>
      [...(data?.equipment ?? [])]
        .sort((a, b) => b.high_risk - a.high_risk || b.detections - a.detections)
        .slice(0, 3)
        .map((item) => ({
          label: item.code,
          value: item.high_risk,
          tone: item.code === activeEquipment?.code ? "#d28c5b" : "#5d666b",
        })),
    [data?.equipment, activeEquipment?.code],
  );

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Operations overview"
        title="What the plant records show"
        description={
          <>
            Candidate detections, risk classifications and review status for the last {days} days.
            {data ? (
              <span className="ml-1 text-muted/70">
                {data.coverage.demo_runs} demo run{data.coverage.demo_runs === 1 ? "" : "s"} ·{" "}
                {data.coverage.measured_runs} measured in this window.
              </span>
            ) : null}
          </>
        }
        action={
          <div className="flex items-center gap-2">
            <Link to="/detection">
              <Button variant="primary">
                <ScanLine size={14} /> New analysis
              </Button>
            </Link>
            <Link to="/analytics">
              <Button variant="ghost">Analytics</Button>
            </Link>
          </div>
        }
      />

      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title="Crusher configuration"
          subtitle={
            activeEquipment
              ? `${activeEquipment.name} · ${activeEquipment.stage} stage · thresholds ${activeEquipment.warning_threshold_mm}/${activeEquipment.max_threshold_mm} mm`
              : "Select equipment"
          }
          action={
            <div className="flex flex-wrap items-center gap-1">
              {(equipment.data?.equipment ?? []).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setEquipmentId(item.id)}
                  className={cn(
                    "border px-2 py-1 text-[10px] uppercase tracking-[0.08em] transition-colors",
                    item.id === activeEquipment?.id
                      ? "border-copper/60 bg-copper/10 text-copper"
                      : "border-line/60 text-muted hover:text-mineral",
                  )}
                >
                  {item.code}
                </button>
              ))}
            </div>
          }
          bodyClassName="p-0"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_190px]">
            <div className="h-[340px] border-b border-line/50 lg:h-[400px] lg:border-b-0 lg:border-r">
              <EquipmentViewer equipment={activeEquipment} />
            </div>
            <div className="flex flex-col justify-between p-3">
              <div className="space-y-3">
                <div>
                  <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Warning threshold</div>
                  <div className="numeric text-[22px] font-light text-warning">
                    {activeEquipment?.warning_threshold_mm ?? "—"}
                    <span className="ml-1 text-[10px] text-muted">mm</span>
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Maximum threshold</div>
                  <div className="numeric text-[22px] font-light text-critical">
                    {activeEquipment?.max_threshold_mm ?? "—"}
                    <span className="ml-1 text-[10px] text-muted">mm</span>
                  </div>
                </div>
                <div className="border-t border-line/50 pt-2 text-[10.5px] leading-relaxed text-muted">
                  {activeEquipment?.notes || "No notes recorded for this profile."}
                  <div className="mt-1.5">
                    <Badge tone={activeEquipment?.threshold_verified ? "healthy" : "warning"}>
                      {activeEquipment?.threshold_verified ? "Thresholds verified" : "Demo threshold values"}
                    </Badge>
                  </div>
                </div>
              </div>
              {activeEquipment ? (
                <Link
                  to="/risk"
                  className="mt-3 inline-flex items-center gap-1 text-[11px] text-copper/80 hover:text-copper"
                >
                  Open risk analysis <ArrowRight size={11} />
                </Link>
              ) : null}
            </div>
          </div>
        </Panel>

        <div className="flex flex-col gap-3 xl:col-span-4">
          <Panel
            title="Protection score"
            subtitle="Proposed composite · experimental"
            action={
              <Link to="/analytics" className="text-[10px] uppercase tracking-[0.1em] text-muted hover:text-copper">
                Detail
              </Link>
            }
          >
            {cpis.isLoading ? (
              <Skeleton className="h-24" />
            ) : cpis.data ? (
              <div className="flex items-start gap-4">
                <Gauge value={cpis.data.score} label="CPIS" coverage={cpis.data.coverage} size={140} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  {cpis.data.components.map((component) => (
                    <div key={component.key} className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="truncate text-muted">{component.label}</span>
                      <span className={cn("numeric", component.available ? "text-mineral" : "text-unknown")}>
                        {component.available && component.value !== null
                          ? component.value.toFixed(2)
                          : "n/a"}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-line/50 pt-1.5 text-[10px] text-muted/70">
                    {cpis.data.environment} records · {cpis.data.components.reduce((sum, c) => sum + c.sample_size, 0)} samples
                  </div>
                </div>
              </div>
            ) : (
              <Empty title="Score unavailable" compact>
                The composite needs evaluation, alert and health records.
              </Empty>
            )}
            {cpis.data?.score !== null && cpis.data?.environment === "DEMO" ? (
              <div className="mt-2">
                <InlineStatus tone="info">Computed from demo records. Not plant performance.</InlineStatus>
              </div>
            ) : null}
          </Panel>

          <Panel title="Risk distribution" subtitle={`${data?.counts.candidates ?? 0} candidate assessments`}>
            {data ? (
              <RiskBar
                distribution={data.risk_distribution}
                onSelect={(classification) => navigate(`/risk?classification=${classification}`)}
              />
            ) : (
              <Skeleton className="h-16" />
            )}
          </Panel>

          <Panel title="System status" subtitle="Live check on request">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="healthy" dot>
                  API healthy
                </Badge>
                <Badge tone="info" dot>
                  Demo environment
                </Badge>
              </div>
              <Link to="/system-health">
                <Button size="sm" variant="ghost">
                  Inspect
                </Button>
              </Link>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted/70">
              Detection service, event queue and provider configuration are checked when you open System health.
            </p>
          </Panel>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 border border-line/70 bg-graphite/60 px-4 py-3 md:grid-cols-4">
        <Metric
          label="Detections"
          value={formatNumber(data?.counts.detections)}
          note={`${data?.counts.candidates ?? 0} candidate regions · ${days} days`}
          onExplain={() => data && setMetric(data.metrics.detections)}
          unavailable={!data?.metrics.detections.available}
        />
        <Metric
          label="High-risk samples"
          value={formatNumber(data?.counts.high_risk)}
          tone="critical"
          note="Conservative uncertainty band"
          onExplain={() => data && setMetric(data.metrics.high_risk)}
          unavailable={!data?.metrics.high_risk.available}
        />
        <Metric
          label="Pending reviews"
          value={formatNumber(data?.counts.pending_reviews)}
          tone="warning"
          note="Not resolved or closed"
          onExplain={() => data && setMetric(data.metrics.pending_reviews)}
          unavailable={!data?.metrics.pending_reviews.available}
        />
        <Metric
          label="Verified alert delivery"
          value={pctOrDash(data?.metrics.delivery_rate.value)}
          note={data ? `${data.alerts.delivered}/${data.alerts.created} alerts · local receiver` : undefined}
          onExplain={() => data && setMetric(data.metrics.delivery_rate)}
          unavailable={!data?.metrics.delivery_rate.available}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title="Detection activity"
          subtitle="Runs versus candidate regions per day"
          action={<span className="mono text-[9.5px] text-muted/60">click a day to inspect</span>}
        >
          {overview.isLoading ? (
            <Skeleton className="h-[190px]" />
          ) : (
            <LineChart
              ariaLabel={`Detection activity over ${days} days`}
              rows={activity}
              height={200}
              yUnit="count per day"
              onPointClick={(_row, index) => {
                const source = data?.detection_activity[index];
                if (source) setDay(source.date);
              }}
              series={[
                { key: "detections", label: "Detection runs", color: "#d28c5b", area: true },
                { key: "candidates", label: "Candidates", color: "#75a9c5" },
                { key: "high", label: "High risk", color: "#ef5350" },
              ]}
            />
          )}
        </Panel>

        <Panel
          className="xl:col-span-4"
          title="Equipment comparison"
          subtitle="High-risk candidates in window"
        >
          {data ? (
            <>
              <BarChart
                horizontal
                ariaLabel="High risk candidates by equipment"
                data={topEquipment}
                onBarClick={(item) => {
                  const match = data.equipment.find((entry) => entry.code === item.label);
                  if (match) setEquipmentId(match.id);
                }}
              />
              <div className="mt-3 space-y-1 border-t border-line/50 pt-2">
                {data.equipment.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setEquipmentId(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 px-1 py-1 text-left text-[11px] transition-colors hover:bg-elevated/40",
                      item.id === activeEquipment?.id ? "text-mineral" : "text-muted",
                    )}
                  >
                    <span className="truncate">
                      {item.code}
                      <span className="ml-1.5 text-[10px] text-muted/60">{item.kind}</span>
                    </span>
                    <span className="numeric shrink-0 text-[10.5px]">
                      {item.detections} runs · {item.pending_reviews} open
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <Skeleton className="h-28" />
          )}
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-7"
          title="Recent detections"
          subtitle="Evidence captured by the pipeline"
          action={
            <Link to="/detection" className="text-[10px] uppercase tracking-[0.1em] text-muted hover:text-copper">
              All runs
            </Link>
          }
          bodyClassName="p-0"
        >
          {runs.isLoading ? (
            <div className="grid grid-cols-3 gap-px bg-line/40">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-[110px] bg-graphite p-3">
                  <Skeleton className="h-full" />
                </div>
              ))}
            </div>
          ) : runs.data?.runs.length ? (
            <div className="grid grid-cols-2 gap-px bg-line/40 sm:grid-cols-3">
              {runs.data.runs.slice(0, 6).map((run) => (
                <Link
                  key={run.public_id}
                  to={`/detection/${run.public_id}`}
                  className="group relative block bg-graphite"
                >
                  <div className="relative h-[92px] overflow-hidden bg-void">
                    {run.image.thumb_url ? (
                      <img
                        src={run.image.thumb_url}
                        alt={`Detection evidence for ${run.equipment.code}`}
                        loading="lazy"
                        className="h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-muted">No preview</div>
                    )}
                    <span className="absolute left-1.5 top-1.5">
                      <OriginBadge origin={run.data_origin} compact />
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] text-mineral/90">{run.equipment.code}</span>
                      <span className="mono block text-[9.5px] text-muted/60">
                        {formatDateTime(run.created_at)}
                      </span>
                    </span>
                    <span className="numeric text-[11px] text-muted">{run.candidate_count}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Empty title="No detections yet" icon={<ScanLine size={20} />}>
              Upload an image in Detection to create the first measured run.
            </Empty>
          )}
        </Panel>

        <Panel
          className="xl:col-span-5"
          title="Open incidents"
          subtitle="Awaiting review or resolution"
          action={
            <Link to="/incidents" className="text-[10px] uppercase tracking-[0.1em] text-muted hover:text-copper">
              Register
            </Link>
          }
          bodyClassName="p-0"
        >
          {incidents.data?.incidents.length ? (
            <ul className="divide-y divide-line/40">
              {incidents.data.incidents.map((incident) => (
                <li key={incident.code}>
                  <Link
                    to={`/incidents/${incident.code}`}
                    className="group flex items-center gap-3 px-3 py-2 transition-colors hover:bg-elevated/40"
                  >
                    <span
                      className={cn(
                        "h-6 w-[2px] shrink-0",
                        incident.risk_class === "HIGH"
                          ? "bg-critical"
                          : incident.risk_class === "MEDIUM"
                            ? "bg-warning"
                            : incident.risk_class === "LOW"
                              ? "bg-healthy"
                              : "bg-unknown",
                      )}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="mono text-[10.5px] text-muted/70">{incident.code}</span>
                        <Badge tone={RISK_TONE[incident.risk_class]}>{RISK_LABEL[incident.risk_class]}</Badge>
                        <span className="text-[10px] text-muted/60">{INCIDENT_LABEL[incident.status]}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-mineral/90">{incident.title}</span>
                      <span className="mono mt-0.5 block text-[9.5px] text-muted/50">
                        {relativeTime(incident.opened_at)} · {incident.equipment?.code ?? "—"}
                      </span>
                    </span>
                    <ChevronRight size={13} className="shrink-0 text-line group-hover:text-copper" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No open incidents" icon={<ShieldAlert size={20} />} compact>
              Nothing is waiting for a decision.
            </Empty>
          )}
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <Panel title="Coverage of records" subtitle="What the numbers rest on">
          <div className="space-y-2 text-[11.5px] text-muted">
            <div className="flex justify-between">
              <span>Days with records</span>
              <span className="numeric text-mineral">
                {data ? `${data.coverage.days_with_records}/${data.coverage.days_in_window}` : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Temporal coverage</span>
              <span className="numeric text-mineral">{pctOrDash(data?.coverage.temporal_percent)}</span>
            </div>
            <div className="flex justify-between">
              <span>Demo share of runs</span>
              <span className="numeric text-mineral">{pctOrDash(data?.coverage.demo_share_percent)}</span>
            </div>
            <p className="border-t border-line/50 pt-2 text-[10px] leading-relaxed text-muted/60">
              Coverage describes how much evidence exists, not how reliable it is.
            </p>
          </div>
        </Panel>
        <Panel title="Alert path" subtitle="Local test receiver only">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.1em] text-muted/60">Created</div>
              <div className="numeric text-[16px] text-mineral">{data?.alerts.created ?? "—"}</div>
            </div>
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.1em] text-muted/60">Delivered</div>
              <div className="numeric text-[16px] text-healthy">{data?.alerts.delivered ?? "—"}</div>
            </div>
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.1em] text-muted/60">Queued</div>
              <div className="numeric text-[16px] text-warning">{data?.alerts.queued ?? "—"}</div>
            </div>
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.1em] text-muted/60">Simulated</div>
              <div className="numeric text-[16px] text-info">
                {data ? data.alerts.created - data.alerts.delivered - data.alerts.queued - data.alerts.failed : "—"}
              </div>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted/60">
            Only receipts from the in-process receiver count as delivered. Historical demo alerts are marked{" "}
            {ALERT_LABEL.SIMULATED.toLowerCase()}.
          </p>
        </Panel>
        <Panel title="What is missing" subtitle="Honest gaps">
          <ul className="space-y-1.5 text-[11px] text-muted">
            <li className="flex gap-2">
              <CircleAlert size={12} className="mt-0.5 shrink-0 text-warning" />
              No plant camera or SCADA connection. Analysis is file-based.
            </li>
            <li className="flex gap-2">
              <Clock size={12} className="mt-0.5 shrink-0 text-info" />
              Downtime records are operator-entered demo entries, not validated logs.
            </li>
            <li className="flex gap-2">
              <GaugeIcon size={12} className="mt-0.5 shrink-0 text-unknown" />
              Calibration profiles are unverified and apply only to 1600x900 frames.
            </li>
          </ul>
        </Panel>
      </div>

      <MetricDrawer metric={metric} onClose={() => setMetric(null)} />

      <Drawer
        open={Boolean(day)}
        onClose={() => setDay(null)}
        title={day ? `Detections on ${day}` : "Detections"}
        subtitle="Records behind the selected chart point"
        width={520}
      >
        {dayRuns.isLoading ? (
          <Skeleton className="h-20" />
        ) : dayRuns.data?.runs.length ? (
          <ul className="space-y-2">
            {dayRuns.data.runs.map((run) => (
              <li key={run.public_id}>
                <button
                  onClick={() => {
                    setDay(null);
                    navigate(`/detection/${run.public_id}`);
                  }}
                  className="flex w-full items-center gap-3 border border-line/60 p-2 text-left hover:border-copper/40"
                >
                  {run.image.thumb_url ? (
                    <img src={run.image.thumb_url} alt="" className="h-12 w-16 object-cover" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="mono block text-[11px] text-mineral">{run.public_id}</span>
                    <span className="block text-[11px] text-muted">
                      {run.equipment.code} · {run.candidate_count} candidate(s) · {run.status.replace(/_/g, " ")}
                    </span>
                    <span className="mono block text-[9.5px] text-muted/60">{formatDateTime(run.created_at)}</span>
                  </span>
                  <OriginBadge origin={run.data_origin} compact />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No detections on this day">The chart point exists because the window includes it.</Empty>
        )}
      </Drawer>
    </div>
  );
}
