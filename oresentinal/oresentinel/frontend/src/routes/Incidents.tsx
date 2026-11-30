import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BellRing,
  CalendarClock,
  ChevronRight,
  CircleDot,
  GitBranch,
  Search,
  ShieldAlert,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import { useIncident, useIncidents, useMe } from "../services/queries";
import type { IncidentDetail, IncidentEvent, IncidentStatus } from "../services/types";
import { useUi } from "../stores/ui";
import {
  Badge,
  Button,
  Drawer,
  Empty,
  Field,
  InlineStatus,
  OriginBadge,
  Panel,
  SectionTitle,
  Select,
  Skeleton,
  TextInput,
  Textarea,
  Toggle,
  cn,
} from "../components/ui";
import {
  ALERT_LABEL,
  INCIDENT_LABEL,
  RISK_LABEL,
  RISK_TONE,
  alertTone,
  formatDateTime,
  relativeTime,
} from "../lib/format";

const STATUSES: IncidentStatus[] = ["DETECTED", "ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW", "RESOLVED", "CLOSED"];

const STATUS_TONE: Record<string, "critical" | "warning" | "healthy" | "info" | "unknown" | "neutral"> = {
  DETECTED: "critical",
  ALERTED: "warning",
  ACKNOWLEDGED: "info",
  UNDER_REVIEW: "info",
  RESOLVED: "healthy",
  CLOSED: "neutral",
};

const EVENT_LABEL: Record<string, string> = {
  DETECTED: "Detection",
  STATUS_CHANGE: "Status change",
  NOTE: "Note",
  OUTCOME_RECORDED: "Outcome recorded",
  ALERT: "Alert",
};

function EvidenceGraph({ incident }: { incident: IncidentDetail }) {
  const { nodes, edges } = incident.evidence_graph;
  const order = ["calibration", "assessment", "candidate", "detection_run", "incident", "alert", "outcome"];
  const grouped = useMemo(() => {
    const map = new Map<string, typeof nodes>();
    nodes.forEach((node) => {
      const list = map.get(node.type) ?? [];
      list.push(node);
      map.set(node.type, list);
    });
    return Array.from(map.entries()).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [nodes]);

  const positions = useMemo(() => {
    // A readable zig-zag chain: related node types stay adjacent, alternating
    // above and below the axis so labels never stack on top of each other.
    const map = new Map<string, { x: number; y: number }>();
    const ordered = grouped.flatMap(([, list]) => list);
    ordered.forEach((node, index) => {
      const step = ordered.length <= 1 ? 0 : 82 / (ordered.length - 1);
      map.set(node.id, {
        x: 9 + index * step,
        y: index % 2 === 0 ? 30 : 68,
      });
    });
    return map;
  }, [grouped]);

  const colors: Record<string, string> = {
    detected: "#ef5350",
    high: "#ef5350",
    low: "#48b88b",
    medium: "#e8b34b",
    closed: "#899096",
    resolved: "#48b88b",
  };

  return (
    <div className="relative">
      <svg viewBox="0 0 100 100" className="h-[220px] w-full" role="img" aria-label="Evidence relationships for this incident">
        {edges.map((edge, index) => {
          const from = positions.get(edge.from);
          const to = positions.get(edge.to);
          if (!from || !to) return null;
          return (
            <g key={index}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="rgba(238,231,221,0.18)"
                strokeWidth="0.35"
                markerEnd="url(#arrow)"
              />
            </g>
          );
        })}
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(238,231,221,0.35)" />
          </marker>
        </defs>
        {nodes.map((node) => {
          const position = positions.get(node.id);
          if (!position) return null;
          const color = colors[node.status.toLowerCase()] ?? "#75a9c5";
          const label = node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label;
          return (
            <g key={node.id}>
              <rect
                x={position.x - 11}
                y={position.y - 9}
                width={22}
                height={18}
                rx={1}
                fill="#101617"
                stroke={color}
                strokeOpacity="0.55"
                strokeWidth="0.4"
              />
              <text x={position.x} y={position.y - 2.6} textAnchor="middle" fill="#eee7dd" fontSize="3.4" fontFamily="Plex Mono, monospace">
                {label}
              </text>
              <text x={position.x} y={position.y + 2.4} textAnchor="middle" fill="#899096" fontSize="2.7" fontFamily="Plex Mono, monospace">
                {node.type.replace(/_/g, " ")}
              </text>
              <text x={position.x} y={position.y + 6.2} textAnchor="middle" fill={color} fontSize="2.7" fontFamily="Plex Mono, monospace">
                {node.status.replace(/_/g, " ").toLowerCase()}
              </text>
              {node.data_origin === "DEMO" ? (
                <circle cx={position.x + 9.6} cy={position.y - 7.6} r="0.9" fill="#75a9c5" />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-muted/60">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#75a9c5]" /> demo record
        </span>
        <span>Every edge is a stored foreign key, not an inferred link.</span>
      </div>
    </div>
  );
}

function Timeline({ events }: { events: IncidentEvent[] }) {
  if (!events.length) {
    return <p className="py-3 text-[11.5px] text-muted">No events recorded.</p>;
  }
  return (
    <ol className="relative space-y-0">
      {events.map((event, index) => (
        <li key={event.id} className="relative flex gap-3 pb-3 pl-0">
          <div className="relative flex w-5 shrink-0 justify-center">
            <span
              className={cn(
                "mt-1 h-1.5 w-1.5 rounded-full",
                event.event_type === "NOTE" ? "bg-info" : event.event_type === "OUTCOME_RECORDED" ? "bg-copper" : "bg-muted",
              )}
            />
            {index < events.length - 1 ? <span className="absolute top-3 h-full w-px bg-line/60" /> : null}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-[11px] uppercase tracking-[0.1em] text-muted/80">
                {EVENT_LABEL[event.event_type] ?? event.event_type}
              </span>
              {event.from_status || event.to_status ? (
                <span className="text-[10px] text-muted/60">
                  {event.from_status ? INCIDENT_LABEL[event.from_status] : "—"} →{" "}
                  {event.to_status ? INCIDENT_LABEL[event.to_status] : "—"}
                </span>
              ) : null}
              <span className="mono ml-auto text-[9.5px] text-muted/50">{formatDateTime(event.occurred_at)}</span>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-mineral/85">{event.note}</p>
            <div className="mt-0.5 text-[9.5px] text-muted/50">{event.actor_label}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function TransitionDrawer({
  incident,
  target,
  onClose,
}: {
  incident: IncidentDetail;
  target: IncidentStatus | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [downtime, setDowntime] = useState("");
  const [intervention, setIntervention] = useState("");
  const [raiseAlert, setRaiseAlert] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote("");
    setDowntime("");
    setIntervention("");
    setError(null);
    setRaiseAlert(true);
  }, [target]);

  async function submit() {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await api.transition(incident.code, {
        to_status: target,
        note: note.trim() || undefined,
        downtime_minutes: downtime ? Number(downtime) : null,
        intervention: intervention.trim() || undefined,
        raise_alert: raiseAlert,
      } as { to_status: string; note?: string; downtime_minutes?: number | null; intervention?: string });
      queryClient.invalidateQueries({ queryKey: ["incident", incident.code] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The transition was refused.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Move to ${INCIDENT_LABEL[target]}` : "Transition"}
      subtitle={incident.code}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            Confirm transition
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-[11.5px] leading-relaxed text-muted">
          The backend validates this transition against the incident lifecycle. If it is not permitted, the record is
          left unchanged and the reason is shown.
        </p>
        <Field label="Note" htmlFor="transition-note" hint="Stored in the incident timeline with your name.">
          <Textarea
            id="transition-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={
              target === "CLOSED"
                ? "Why is this incident being closed?"
                : "What was observed or done?"
            }
          />
        </Field>
        {target === "RESOLVED" ? (
          <>
            <Field label="Recorded downtime (minutes)" htmlFor="transition-downtime" hint="Optional. Recorded as operator data, not measured automatically.">
              <TextInput
                id="transition-downtime"
                type="number"
                min={0}
                value={downtime}
                onChange={(event) => setDowntime(event.target.value)}
                placeholder="e.g. 42"
              />
            </Field>
            <Field label="Intervention" htmlFor="transition-intervention">
              <TextInput
                id="transition-intervention"
                value={intervention}
                onChange={(event) => setIntervention(event.target.value)}
                placeholder="Material removed with excavator"
              />
            </Field>
          </>
        ) : null}
        {target === "ALERTED" ? (
          <Toggle
            checked={raiseAlert}
            onChange={setRaiseAlert}
            label="Create an alert for this incident"
            description="The alert is queued to the local test receiver. Nothing leaves this machine."
          />
        ) : null}
        {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
      </div>
    </Drawer>
  );
}

function IncidentDetailView({ code }: { code: string }) {
  const incidentQuery = useIncident(code);
  const me = useMe();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<IncidentStatus | null>(null);
  const [note, setNote] = useState("");
  const [noting, setNoting] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [outcome, setOutcome] = useState({ intervention: "", type: "MATERIAL_REMOVED", minutes: "", notes: "" });
  const [outcomeBusy, setOutcomeBusy] = useState(false);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);

  if (incidentQuery.isLoading) {
    return (
      <div className="workspace-page">
        <Skeleton className="h-6 w-44" />
        <div className="mt-4 grid grid-cols-12 gap-3">
          <Skeleton className="col-span-8 h-[380px]" />
          <Skeleton className="col-span-4 h-[380px]" />
        </div>
      </div>
    );
  }

  if (incidentQuery.isError || !incidentQuery.data) {
    return (
      <div className="workspace-page">
        <Empty title="Incident not found" action={<Link to="/incidents"><Button>Back to register</Button></Link>}>
          The code is unknown in this deployment.
        </Empty>
      </div>
    );
  }

  const incident = incidentQuery.data.incident;
  const canAnalyze = Boolean(me.data?.user.permissions.can_analyze);
  const assessment = incident.assessment;

  async function addNote() {
    if (!note.trim()) return;
    setNoting(true);
    setNoteError(null);
    try {
      await api.incidentNote(incident.code, note.trim());
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["incident", incident.code] });
    } catch (caught) {
      setNoteError(caught instanceof ApiError ? caught.message : "The note could not be stored.");
    } finally {
      setNoting(false);
    }
  }

  async function addOutcome() {
    if (!outcome.intervention.trim()) {
      setOutcomeError("Describe the intervention.");
      return;
    }
    setOutcomeBusy(true);
    setOutcomeError(null);
    try {
      await api.incidentOutcome(incident.code, {
        intervention: outcome.intervention.trim(),
        outcome_type: outcome.type,
        downtime_minutes: outcome.minutes ? Number(outcome.minutes) : null,
        notes: outcome.notes.trim(),
      });
      setOutcomeOpen(false);
      setOutcome({ intervention: "", type: "MATERIAL_REMOVED", minutes: "", notes: "" });
      queryClient.invalidateQueries({ queryKey: ["incident", incident.code] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
    } catch (caught) {
      setOutcomeError(caught instanceof ApiError ? caught.message : "The outcome could not be stored.");
    } finally {
      setOutcomeBusy(false);
    }
  }

  return (
    <div className="workspace-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/incidents"
            className="mb-1 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-muted/60 hover:text-copper"
          >
            <ArrowLeft size={11} /> Incident register
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[11px] text-muted/70">{incident.code}</span>
            <Badge tone={RISK_TONE[incident.risk_class]}>{RISK_LABEL[incident.risk_class]}</Badge>
            <Badge tone={STATUS_TONE[incident.status]}>{INCIDENT_LABEL[incident.status]}</Badge>
            <OriginBadge origin={incident.data_origin} />
          </div>
          <h1 className="display mt-1 max-w-[46ch] text-[24px] leading-tight text-mineral">{incident.title}</h1>
          <p className="mt-1 text-[11.5px] text-muted">
            {incident.equipment?.code} · opened {formatDateTime(incident.opened_at)} ·{" "}
            {incident.verification_status.toLowerCase()}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {canAnalyze
            ? incident.allowed_transitions.map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={status === "RESOLVED" ? "primary" : "secondary"}
                  onClick={() => setTarget(status)}
                >
                  {INCIDENT_LABEL[status]}
                </Button>
              ))
            : null}
          {canAnalyze ? (
            <Button size="sm" variant="ghost" onClick={() => setOutcomeOpen(true)}>
              Record outcome
            </Button>
          ) : (
            <span className="text-[10.5px] text-muted/60">Viewer role: read-only</span>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="flex flex-col gap-3 xl:col-span-8">
          <Panel title="Assessment" subtitle="The record this incident was opened from">
            {assessment ? (
              <>
                <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Observed size</div>
                    <div className="numeric text-[20px] font-light text-mineral">
                      {assessment.observed_size_mm?.toFixed(0) ?? "—"}
                      <span className="ml-1 text-[10px] text-muted">mm</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Uncertainty</div>
                    <div className="numeric text-[20px] font-light text-mineral">
                      ±{assessment.uncertainty_mm?.toFixed(0) ?? "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Warning / max</div>
                    <div className="numeric text-[13px] text-muted">
                      {assessment.warning_threshold_mm} / {assessment.max_threshold_mm} mm
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Policy</div>
                    <div className="mono text-[11px] text-muted">{assessment.policy_version}</div>
                  </div>
                </div>
                <p className="mt-2 border-t border-line/50 pt-2 text-[11.5px] leading-relaxed text-muted">
                  {assessment.rationale}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone={assessment.boundary_uncertain ? "warning" : "neutral"}>
                    {assessment.boundary_uncertain ? "Band crosses threshold" : "Band inside class"}
                  </Badge>
                  <Badge tone="neutral">{assessment.measurement_status}</Badge>
                  {incident.run ? (
                    <Link
                      to={`/detection/${incident.run.public_id}`}
                      className="inline-flex items-center gap-1 text-[10.5px] text-copper/80 hover:text-copper"
                    >
                      Evidence {incident.run.public_id} <ChevronRight size={11} />
                    </Link>
                  ) : null}
                </div>
                {incident.run?.image.thumb_url ? (
                  <Link to={`/detection/${incident.run.public_id}`} className="mt-2 block w-[220px] border border-line/50">
                    <img src={incident.run.image.thumb_url} alt="Evidence frame" className="w-full object-cover" />
                  </Link>
                ) : null}
              </>
            ) : (
              <p className="text-[11.5px] text-muted">No assessment is linked to this incident.</p>
            )}
          </Panel>

          <Panel
            title="Timeline"
            subtitle={`${incident.events.length} events`}
            action={<span className="text-[9.5px] text-muted/50">append-only</span>}
          >
            <Timeline events={incident.events} />
            {canAnalyze ? (
              <div className="mt-2 border-t border-line/50 pt-2">
                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Add a review note"
                  maxLength={2000}
                  aria-label="Add a review note"
                  className="min-h-[64px]"
                />
                {noteError ? <div className="mt-1"><InlineStatus tone="critical">{noteError}</InlineStatus></div> : null}
                <div className="mt-1.5 flex justify-end">
                  <Button size="sm" variant="secondary" onClick={addNote} loading={noting} disabled={!note.trim()}>
                    Add note
                  </Button>
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel title="Outcomes" subtitle="Operator-recorded interventions">
            {incident.outcomes.length ? (
              <ul className="space-y-2">
                {incident.outcomes.map((record) => (
                  <li key={record.id} className="border border-line/50 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11.5px] text-mineral">{record.intervention}</span>
                      <Badge tone="copper">{record.outcome_type.replace(/_/g, " ")}</Badge>
                      {record.downtime_minutes !== null ? (
                        <Badge tone="neutral">{record.downtime_minutes} min downtime</Badge>
                      ) : null}
                      <span className="mono ml-auto text-[9.5px] text-muted/50">{formatDateTime(record.recorded_at)}</span>
                    </div>
                    {record.notes ? <p className="mt-1 text-[11px] text-muted">{record.notes}</p> : null}
                    <div className="mt-1 flex gap-1.5">
                      <OriginBadge origin={record.data_origin} compact />
                      <Badge tone="unknown">{record.verification_status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11.5px] text-muted">
                No outcome recorded. Downtime analytics will not include this incident until an outcome exists.
              </p>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-3 xl:col-span-4">
          <Panel title="Evidence graph" subtitle="Stored relationships">
            <EvidenceGraph incident={incident} />
          </Panel>

          <Panel title="Alerts" subtitle={`${incident.alerts.length} records`}>
            {incident.alerts.length ? (
              <ul className="space-y-1.5">
                {incident.alerts.map((alert) => (
                  <li key={alert.id} className="border border-line/50 p-2">
                    <div className="flex items-center gap-2">
                      <BellRing size={11} className="text-muted/60" />
                      <span className="text-[11px] text-mineral">{alert.channel}</span>
                      <Badge tone={alertTone(alert.state)}>{ALERT_LABEL[alert.state]}</Badge>
                      <span className="mono ml-auto text-[9px] text-muted/50">{formatDateTime(alert.created_at)}</span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-x-2 text-[10px] text-muted/70">
                      <span>Latency</span>
                      <span className="mono text-right">
                        {alert.delivery_latency_ms !== null ? `${alert.delivery_latency_ms} ms` : "not measured"}
                      </span>
                      <span>Receipt</span>
                      <span className="mono truncate text-right">{alert.receipt_id ?? "—"}</span>
                    </div>
                    <div className="mt-1 flex gap-1.5">
                      <OriginBadge origin={alert.data_origin} compact />
                      <Badge tone="unknown">{alert.verification_status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11.5px] text-muted">No alert has been raised for this incident.</p>
            )}
            <p className="mt-2 border-t border-line/50 pt-2 text-[10px] leading-relaxed text-muted/60">
              Only a receiver receipt marks an alert delivered. A created alert without a receipt is not treated as a
              notification.
            </p>
          </Panel>

          <Panel title="Record" subtitle="Immutable identifiers">
            <dl className="space-y-1 text-[11px]">
              {[
                ["Code", incident.code],
                ["Opened", formatDateTime(incident.opened_at)],
                ["Acknowledged", incident.acknowledged_at ? formatDateTime(incident.acknowledged_at) : "—"],
                ["Resolved", incident.resolved_at ? formatDateTime(incident.resolved_at) : "—"],
                ["Closed", incident.closed_at ? formatDateTime(incident.closed_at) : "—"],
                ["Candidate", incident.candidate ? `#${incident.candidate.index + 1}` : "—"],
                ["Data origin", incident.data_origin],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-2 border-b border-line/30 pb-1">
                  <dt className="text-muted/60">{label}</dt>
                  <dd className="mono text-right text-[10.5px] text-mineral/85">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[10px] leading-relaxed text-muted/60">
              Lifecycle transitions are append-only events; the current status is derived from them by the service.
            </p>
          </Panel>
        </div>
      </div>

      <TransitionDrawer incident={incident} target={target} onClose={() => setTarget(null)} />

      <Drawer
        open={outcomeOpen}
        onClose={() => setOutcomeOpen(false)}
        title="Record outcome"
        subtitle={incident.code}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOutcomeOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={outcomeBusy} onClick={addOutcome}>
              Store outcome
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="Intervention" htmlFor="outcome-intervention" hint="What was actually done.">
            <TextInput
              id="outcome-intervention"
              value={outcome.intervention}
              onChange={(event) => setOutcome({ ...outcome, intervention: event.target.value })}
              placeholder="Oversize removed with breaker"
            />
          </Field>
          <Field label="Outcome type" htmlFor="outcome-type">
            <Select
              id="outcome-type"
              value={outcome.type}
              onChange={(event) => setOutcome({ ...outcome, type: event.target.value })}
            >
              {["MATERIAL_REMOVED", "FEED_ADJUSTED", "CRUSHER_STOPPED", "NO_ACTION", "OTHER"].map((option) => (
                <option key={option} value={option}>
                  {option.replace(/_/g, " ").toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Downtime (minutes)" htmlFor="outcome-minutes" hint="Leave blank if production was not stopped.">
            <TextInput
              id="outcome-minutes"
              type="number"
              min={0}
              value={outcome.minutes}
              onChange={(event) => setOutcome({ ...outcome, minutes: event.target.value })}
            />
          </Field>
          <Field label="Notes" htmlFor="outcome-notes">
            <Textarea
              id="outcome-notes"
              value={outcome.notes}
              onChange={(event) => setOutcome({ ...outcome, notes: event.target.value })}
            />
          </Field>
          <InlineStatus tone="info">
            Outcomes are operator-recorded and unverified. They are labelled as such in every chart.
          </InlineStatus>
          {outcomeError ? <InlineStatus tone="critical">{outcomeError}</InlineStatus> : null}
        </div>
      </Drawer>
    </div>
  );
}

function IncidentList() {
  const navigate = useNavigate();
  const equipmentId = useUi((state) => state.equipmentId);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [risk, setRisk] = useState("");
  const [sort, setSort] = useState("opened_desc");
  const [page, setPage] = useState(1);
  const incidents = useIncidents({ q: q || undefined, status: status || undefined, risk: risk || undefined, sort, page, pageSize: 12, equipmentId });

  useEffect(() => setPage(1), [q, status, risk, sort, equipmentId]);

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Incident and response"
        title="Incident register"
        description="One record from detection through alert, acknowledgement, review and closure. Downtime is captured only as a stated outcome."
        action={
          <Link to="/detection">
            <Button variant="primary">
              <ShieldAlert size={13} /> Open from evidence
            </Button>
          </Link>
        }
      />

      <div className="mt-4 grid grid-cols-2 gap-3 border border-line/70 bg-graphite/60 px-4 py-3 md:grid-cols-4">
        <div>
          <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Total</div>
          <div className="numeric text-[22px] font-light text-mineral">{incidents.data?.counts.total ?? "—"}</div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Open</div>
          <div className="numeric text-[22px] font-light text-warning">{incidents.data?.counts.open ?? "—"}</div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Pending review</div>
          <div className="numeric text-[22px] font-light text-critical">{incidents.data?.counts.pending_review ?? "—"}</div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Closed</div>
          <div className="numeric text-[22px] font-light text-healthy">{incidents.data?.counts.closed ?? "—"}</div>
        </div>
      </div>

      <Panel className="mt-3" bodyClassName="p-0" flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-3 py-2">
          <div className="relative min-w-[180px] flex-1">
            <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted/50" />
            <TextInput
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search code or title"
              aria-label="Search incidents"
              className="h-8 pl-7 text-[11.5px]"
            />
          </div>
          <Select aria-label="Status filter" value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-[150px] text-[11px]">
            <option value="">Any status</option>
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {INCIDENT_LABEL[item]}
              </option>
            ))}
          </Select>
          <Select aria-label="Risk filter" value={risk} onChange={(event) => setRisk(event.target.value)} className="h-8 w-[130px] text-[11px]">
            <option value="">Any risk</option>
            {(["HIGH", "MEDIUM", "LOW", "INSUFFICIENT_DATA"] as const).map((item) => (
              <option key={item} value={item}>
                {RISK_LABEL[item]}
              </option>
            ))}
          </Select>
          <Select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)} className="h-8 w-[132px] text-[11px]">
            <option value="opened_desc">Newest first</option>
            <option value="opened_asc">Oldest first</option>
            <option value="code_asc">Code</option>
          </Select>
        </div>

        {incidents.isLoading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : incidents.data?.incidents.length ? (
          <div className="overflow-x-auto">
            <table className="table-dense w-full min-w-[760px] text-left">
              <thead>
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-2 py-2">Title</th>
                  <th className="px-2 py-2">Equipment</th>
                  <th className="px-2 py-2">Risk</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Alerts</th>
                  <th className="px-2 py-2">Opened</th>
                  <th className="px-2 py-2">Origin</th>
                </tr>
              </thead>
              <tbody>
                {incidents.data.incidents.map((incident) => (
                  <tr
                    key={incident.id}
                    onClick={() => navigate(`/incidents/${incident.code}`)}
                    className="cursor-pointer transition-colors hover:bg-elevated/40"
                  >
                    <td className="mono px-3 py-2 text-[10.5px] text-muted">{incident.code}</td>
                    <td className="max-w-[280px] px-2 py-2">
                      <span className="block truncate text-[11.5px] text-mineral">{incident.title}</span>
                    </td>
                    <td className="px-2 py-2 text-[10.5px] text-muted">{incident.equipment?.code ?? "—"}</td>
                    <td className="px-2 py-2">
                      <Badge tone={RISK_TONE[incident.risk_class]}>{RISK_LABEL[incident.risk_class]}</Badge>
                    </td>
                    <td className="px-2 py-2">
                      <Badge tone={STATUS_TONE[incident.status]}>{INCIDENT_LABEL[incident.status]}</Badge>
                    </td>
                    <td className="numeric px-2 py-2 text-[10.5px] text-muted">{incident.alert_count}</td>
                    <td className="px-2 py-2 text-[10.5px] text-muted/80">{relativeTime(incident.opened_at)}</td>
                    <td className="px-2 py-2">
                      <OriginBadge origin={incident.data_origin} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={q || status || risk ? "No incident matches these filters" : "No incidents recorded"}
            icon={<ShieldAlert size={20} />}
          >
            {q || status || risk
              ? "Clear a filter to widen the register."
              : "Open an incident from a measured candidate to begin the response record."}
          </Empty>
        )}

        {incidents.data && incidents.data.pages > 1 ? (
          <div className="flex items-center justify-between border-t border-line/60 px-3 py-2">
            <span className="text-[10.5px] text-muted/60">
              Page {incidents.data.page} of {incidents.data.pages} · {incidents.data.total} records
            </span>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                Previous
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={page >= incidents.data.pages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Panel>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <GitBranch size={11} /> Lifecycle, not free text
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Detected → Alerted → Acknowledged → Under review → Resolved → Closed, with the transitions the service
            actually permits. Anything else is refused.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <CircleDot size={11} /> Append-only record
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Notes, transitions and outcomes are separate events with an actor and timestamp. Nothing overwrites the
            history.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <CalendarClock size={11} /> Downtime attribution
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Downtime enters analytics only from recorded outcomes. An incident without an outcome contributes no hours.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function Incidents() {
  const { code } = useParams();
  return code ? <IncidentDetailView code={code} /> : <IncidentList />;
}
