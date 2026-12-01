import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Calculator, CircleHelp, Gauge, Info, ShieldAlert } from "lucide-react";
import { api, ApiError } from "../services/api";
import { useAssessments, useEquipment, useIncidents } from "../services/queries";
import type { Assessment, Equipment, RiskAssessmentRow } from "../services/types";
import { useUi } from "../stores/ui";
import {
  Badge,
  Button,
  Empty,
  Field,
  InlineStatus,
  Metric,
  OriginBadge,
  Panel,
  RangeInput,
  SectionTitle,
  Select,
  Skeleton,
  Tabs,
  cn,
} from "../components/ui";
import {
  MEASUREMENT_LABEL,
  RISK_LABEL,
  RISK_TONE,
  formatDateTime,
  formatNumber,
} from "../lib/format";

const RISK_FILL: Record<string, string> = {
  HIGH: "#ef5350",
  MEDIUM: "#e8b34b",
  LOW: "#48b88b",
  INSUFFICIENT_DATA: "#899096",
};

function UncertaintyRuler({ assessment, compact }: { assessment: Assessment; compact?: boolean }) {
  const warning = assessment.warning_threshold_mm;
  const maximum = assessment.max_threshold_mm;
  const upperAxis = Math.max(maximum * 1.35, (assessment.observed_size_mm ?? 0) * 1.25, 1);
  const x = (value: number) => (Math.max(0, Math.min(value, upperAxis)) / upperAxis) * 100;
  const size = assessment.observed_size_mm;
  const uncertainty = assessment.uncertainty_mm ?? 0;
  const height = compact ? 74 : 104;

  return (
    <div>
      <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="w-full" style={{ height }} role="img"
        aria-label={
          size !== null
            ? `Observed size ${size.toFixed(0)} plus or minus ${uncertainty.toFixed(0)} millimetres. Warning threshold ${warning}, maximum ${maximum}.`
            : "No physical measurement, so no risk band can be drawn."
        }
      >
        <defs>
          <linearGradient id="rulerBg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#151a1c" />
            <stop offset="100%" stopColor="#101416" />
          </linearGradient>
        </defs>
        <rect x="0" y="8" width="100" height="9" fill="url(#rulerBg)" />
        <rect x="0" y="8" width={x(warning)} height="9" fill="#48b88b" opacity="0.24" />
        <rect x={x(warning)} y="8" width={Math.max(0, x(maximum) - x(warning))} height="9" fill="#e8b34b" opacity="0.26" />
        <rect x={x(maximum)} y="8" width={Math.max(0, 100 - x(maximum))} height="9" fill="#ef5350" opacity="0.26" />
        <line x1={x(warning)} x2={x(warning)} y1="4" y2="21" stroke="#e8b34b" strokeWidth="0.35" />
        <line x1={x(maximum)} x2={x(maximum)} y1="4" y2="21" stroke="#ef5350" strokeWidth="0.35" />
        {size !== null ? (
          <g>
            <line x1={x(size - uncertainty)} x2={x(size + uncertainty)} y1="12.5" y2="12.5" stroke="#eee7dd" strokeWidth="0.5" opacity="0.7" />
            <line x1={x(size - uncertainty)} x2={x(size - uncertainty)} y1="10" y2="15" stroke="#eee7dd" strokeWidth="0.5" opacity="0.7" />
            <line x1={x(size + uncertainty)} x2={x(size + uncertainty)} y1="10" y2="15" stroke="#eee7dd" strokeWidth="0.5" opacity="0.7" />
            <circle cx={x(size)} cy="12.5" r={compact ? 0.9 : 1.2} fill={RISK_FILL[assessment.classification]} stroke="#08090a" strokeWidth="0.4" />
            {assessment.boundary_uncertain ? (
              <circle cx={x(size)} cy="12.5" r={compact ? 2.2 : 2.8} fill="none" stroke="#e8b34b" strokeWidth="0.3" strokeDasharray="0.7 0.7" />
            ) : null}
          </g>
        ) : null}
        <text x={x(warning)} y="30" textAnchor="middle" fill="#e8b34b" fontSize="2.4" fontFamily="Plex Mono, monospace">
          {warning}
        </text>
        <text x={x(maximum)} y="30" textAnchor="middle" fill="#ef5350" fontSize="2.4" fontFamily="Plex Mono, monospace">
          {maximum}
        </text>
        {size !== null ? (
          <text x={x(size)} y="4" textAnchor="middle" fill="#eee7dd" fontSize="2.2" fontFamily="Plex Mono, monospace">
            {size.toFixed(0)}
          </text>
        ) : null}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted/70">
        <span>
          {size !== null
            ? `Point estimate ${size.toFixed(1)} mm · band ${Math.max(0, size - uncertainty).toFixed(0)}–${(size + uncertainty).toFixed(0)} mm`
            : "No physical measurement available"}
        </span>
        <span className="mono">{assessment.policy_version}</span>
      </div>
    </div>
  );
}

function AssessmentRow({ row, active, onSelect }: { row: RiskAssessmentRow; active: boolean; onSelect: () => void }) {
  const { assessment, candidate } = row;
  return (
    <button
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2.5 border-b border-line/40 px-3 py-2 text-left transition-colors last:border-0 hover:bg-elevated/40",
        active && "bg-elevated/60",
      )}
    >
      <span className="h-8 w-11 shrink-0 overflow-hidden bg-void">
        {candidate?.image_thumb ? <img src={candidate.image_thumb} alt="" className="h-full w-full object-cover" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="mono text-[10px] text-muted/70">{row.equipment.code}</span>
          <Badge tone={RISK_TONE[assessment.classification]}>{RISK_LABEL[assessment.classification]}</Badge>
          {assessment.boundary_uncertain ? <Badge tone="warning">boundary</Badge> : null}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-mineral/90">
          {assessment.observed_size_mm !== null
            ? `${assessment.observed_size_mm.toFixed(0)} ± ${(assessment.uncertainty_mm ?? 0).toFixed(0)} mm`
            : "Measurement unavailable"}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <OriginBadge origin={assessment.data_origin} compact />
        <span className="mono mt-1 block text-[9px] text-muted/50">{formatDateTime(candidate?.created_at)}</span>
      </span>
    </button>
  );
}

function Simulator({ equipment }: { equipment: Equipment[] }) {
  const [equipmentId, setEquipmentId] = useState<string>("");
  const [size, setSize] = useState(520);
  const [uncertainty, setUncertainty] = useState(24);
  const [result, setResult] = useState<{ assessment: Assessment; equipment: Equipment } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = equipment.find((item) => String(item.id) === (equipmentId || String(equipment[0]?.id))) ?? equipment[0];

  useEffect(() => {
    if (!selected) return;
    setSize(Math.round((selected.warning_threshold_mm + selected.max_threshold_mm) / 2));
  }, [selected?.id]);

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.simulate({
        equipment_id: selected.id,
        size_mm: size,
        uncertainty_mm: uncertainty,
      });
      setResult({ assessment: response.assessment, equipment: response.equipment });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The simulation could not be computed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-info">
          <Calculator size={11} /> Isolated simulator
        </div>
        <Badge tone="info">Writes nothing</Badge>
      </div>
      <form onSubmit={run} className="space-y-3">
        <Field label="Equipment" htmlFor="sim-equipment">
          <Select
            id="sim-equipment"
            value={selected?.id ?? ""}
            onChange={(event) => {
              setEquipmentId(event.target.value);
              setResult(null);
            }}
          >
            {equipment.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <RangeInput
          label="Hypothetical size"
          value={size}
          min={0}
          max={2000}
          step={5}
          onChange={(value) => {
            setSize(value);
            setResult(null);
          }}
          format={(value) => `${value} mm`}
        />
        <RangeInput
          label="Measurement uncertainty"
          value={uncertainty}
          min={0}
          max={200}
          step={1}
          onChange={(value) => {
            setUncertainty(value);
            setResult(null);
          }}
          format={(value) => `± ${value} mm`}
        />
        <Button type="submit" variant="secondary" className="w-full" loading={busy}>
          Evaluate against policy
        </Button>
      </form>

      {error ? (
        <div className="mt-2">
          <InlineStatus tone="critical">{error}</InlineStatus>
        </div>
      ) : null}

      {result ? (
        <div className="mt-3 border border-info/20 bg-info/[0.04] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] uppercase tracking-[0.14em] text-muted/70">Result</span>
            <Badge tone={RISK_TONE[result.assessment.classification]}>{RISK_LABEL[result.assessment.classification]}</Badge>
          </div>
          <div className="mt-1.5">
            <UncertaintyRuler assessment={result.assessment} compact />
          </div>
          {result.assessment.boundary_uncertain ? (
            <p className="mt-1 text-[10px] leading-snug text-warning">
              The band crosses a threshold, so the conservative class is reported.
            </p>
          ) : null}
          <p className="mt-1.5 text-[10px] leading-snug text-muted/60">
            {result.assessment.rationale}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted/60">
          The simulator uses the same policy service as stored candidates, but creates no record, alert or incident.
          Its output is hypothetical and labelled as such.
        </p>
      )}
    </div>
  );
}

export default function Risk() {
  const [params] = useSearchParams();
  const equipmentId = useUi((state) => state.equipmentId);
  const days = useUi((state) => state.days);
  const equipment = useEquipment();
  const assessments = useAssessments({
    days,
    equipmentId,
    classification: params.get("classification") ?? undefined,
    limit: 60,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tab, setTab] = useState<"ruler" | "detail">("ruler");

  const focusedCandidate = params.get("candidate");
  const rows = assessments.data?.assessments ?? [];
  const incidents = useIncidents({ pageSize: 100 });

  useEffect(() => {
    if (focusedCandidate) {
      const match = rows.find((row) => String(row.candidate?.id) === focusedCandidate);
      if (match) setSelectedId(match.assessment.id);
    } else if (selectedId === null && rows.length) {
      setSelectedId(rows[0].assessment.id);
    }
  }, [rows, focusedCandidate, selectedId]);

  const selected = rows.find((row) => row.assessment.id === selectedId) ?? rows[0] ?? null;
  const linkedIncident = selected?.candidate
    ? incidents.data?.incidents.find((incident) => incident.candidate_id === selected.candidate?.id)
    : undefined;

  const grouped = useMemo(() => {
    const counts: Record<string, number> = { HIGH: 0, MEDIUM: 0, LOW: 0, INSUFFICIENT_DATA: 0 };
    rows.forEach((row) => {
      counts[row.assessment.classification] = (counts[row.assessment.classification] ?? 0) + 1;
    });
    return counts;
  }, [rows]);

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Equipment risk"
        title="Risk analysis"
        description="Every classification is produced by one policy service with the configured thresholds. The uncertainty band is part of the result, not a footnote."
        action={
          <div className="flex flex-wrap gap-1">
            {(["HIGH", "MEDIUM", "LOW", "INSUFFICIENT_DATA"] as const).map((key) => (
              <button
                key={key}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (params.get("classification") === key) next.delete("classification");
                  else next.set("classification", key);
                  window.history.replaceState(null, "", `?${next.toString()}`);
                  window.location.reload();
                }}
                className={cn(
                  "border px-2 py-1 text-[10px] uppercase tracking-[0.08em]",
                  params.get("classification") === key
                    ? "border-copper/60 bg-copper/10 text-copper"
                    : "border-line/60 text-muted hover:text-mineral",
                )}
              >
                {RISK_LABEL[key]} {grouped[key] ?? 0}
              </button>
            ))}
          </div>
        }
      />

      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title="Uncertainty ruler"
          subtitle={selected ? `${selected.equipment.code} · ${selected.assessment.policy_version}` : "No assessment selected"}
          action={
            selected ? (
              <Badge tone={RISK_TONE[selected.assessment.classification]}>
                {RISK_LABEL[selected.assessment.classification]}
              </Badge>
            ) : null
          }
        >
          {assessments.isLoading ? (
            <Skeleton className="h-28" />
          ) : selected ? (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Metric
                  label="Observed size"
                  value={selected.assessment.observed_size_mm !== null ? formatNumber(selected.assessment.observed_size_mm, 0) : "—"}
                  unit="mm"
                  unavailable={selected.assessment.observed_size_mm === null}
                />
                <Metric
                  label="Uncertainty"
                  value={selected.assessment.uncertainty_mm !== null ? `±${formatNumber(selected.assessment.uncertainty_mm, 1)}` : "—"}
                  unit="mm"
                  unavailable={selected.assessment.uncertainty_mm === null}
                />
                <Metric
                  label="Conservative class"
                  value={RISK_LABEL[selected.assessment.classification]}
                  note={selected.assessment.boundary_uncertain ? "band crosses a threshold" : "band inside one class"}
                  tone={selected.assessment.classification === "HIGH" ? "critical" : undefined}
                />
                <Metric
                  label="Measurement"
                  value={selected.assessment.measurement_status.replace(/_/g, " ").toLowerCase()}
                  note={MEASUREMENT_LABEL[selected.assessment.measurement_status]}
                  unavailable={selected.assessment.measurement_status === "UNAVAILABLE"}
                />
              </div>
              <div className="mt-4">
                <UncertaintyRuler assessment={selected.assessment} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/50 pt-2.5">
                <OriginBadge origin={selected.assessment.data_origin} />
                <Badge tone={selected.assessment.verification_status === "VERIFIED" ? "healthy" : "unknown"}>
                  {selected.assessment.verification_status}
                </Badge>
                {selected.candidate ? (
                  <Link
                    to={`/detection/${selected.candidate.run_public_id}`}
                    className="text-[10.5px] text-copper/80 hover:text-copper"
                  >
                    View source run {selected.candidate.run_public_id}
                  </Link>
                ) : null}
                <span className="ml-auto text-[10px] text-muted/50">
                  base {RISK_LABEL[selected.assessment.base_classification].toLowerCase()}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{selected.assessment.rationale}</p>
            </>
          ) : (
            <Empty
              title={params.get("classification") ? "No assessments in this class" : "No assessments in this window"}
              action={
                <Link to="/detection">
                  <Button size="sm">Analyse a frame</Button>
                </Link>
              }
            >
              Physical classification requires a calibration profile that matches the frame resolution.
            </Empty>
          )}
        </Panel>

        <div className="flex flex-col gap-3 xl:col-span-4">
          <Panel title="Policy simulator" bodyClassName="p-3">
            <Simulator equipment={equipment.data?.equipment ?? []} />
          </Panel>
          <Panel title="Policy" subtitle="risk-policy-1.0.0">
            <ul className="space-y-1.5 text-[10.5px] leading-relaxed text-muted">
              <li>
                <span className="text-healthy">Low</span> — the whole uncertainty band sits below the warning threshold.
              </li>
              <li>
                <span className="text-warning">Medium</span> — the band reaches the warning threshold but stays below the maximum.
              </li>
              <li>
                <span className="text-critical">High</span> — the upper band reaches or exceeds the maximum threshold.
              </li>
              <li>
                <span className="text-unknown">Insufficient data</span> — no physical measurement, so no classification is
                possible.
              </li>
            </ul>
            <p className="mt-2 border-t border-line/50 pt-2 text-[10px] leading-snug text-muted/60">
              Thresholds are per equipment profile. Demo profiles carry placeholder values marked unverified.
            </p>
          </Panel>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-5"
          title="Assessed candidates"
          subtitle={`${rows.length} rows · ${days} day window`}
          bodyClassName="p-0"
        >
          {assessments.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-10" />
              ))}
            </div>
          ) : rows.length ? (
            <div className="max-h-[520px] overflow-y-auto">
              {rows.map((row) => (
                <AssessmentRow
                  key={row.assessment.id}
                  row={row}
                  active={row.assessment.id === (selected?.assessment.id ?? -1)}
                  onSelect={() => setSelectedId(row.assessment.id)}
                />
              ))}
            </div>
          ) : (
            <Empty title="No valid assessments" compact>
              Only candidates with a physical measurement can be classified.
            </Empty>
          )}
        </Panel>

        <Panel
          className="xl:col-span-7"
          title="Assessment detail"
          subtitle={selected ? `Candidate #${selected.candidate ? selected.candidate.index + 1 : "—"}` : "Nothing selected"}
          action={
            <Tabs
              tabs={[
                { id: "ruler", label: "Evidence" },
                { id: "detail", label: "Record" },
              ]}
              value={tab}
              onChange={setTab}
              className="border-0"
            />
          }
        >
          {selected ? (
            tab === "ruler" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
                <div className="border border-line/50 bg-void/40">
                  {selected.candidate?.image_thumb ? (
                    <img src={selected.candidate.image_thumb} alt="Source evidence" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-[120px] items-center justify-center text-[10.5px] text-muted">No preview</div>
                  )}
                </div>
                <div>
                  <div className="grid grid-cols-2 gap-x-4">
                    <div className="flex items-center justify-between border-b border-line/40 py-1 text-[11px]">
                      <span className="text-muted">Warning</span>
                      <span className="numeric text-warning">{selected.assessment.warning_threshold_mm} mm</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-line/40 py-1 text-[11px]">
                      <span className="text-muted">Maximum</span>
                      <span className="numeric text-critical">{selected.assessment.max_threshold_mm} mm</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-line/40 py-1 text-[11px]">
                      <span className="text-muted">Equipment</span>
                      <span className="text-mineral">{selected.equipment.code}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-line/40 py-1 text-[11px]">
                      <span className="text-muted">Observed</span>
                      <span className="numeric text-mineral">
                        {selected.assessment.observed_size_mm?.toFixed(1) ?? "—"} mm
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">{selected.assessment.rationale}</p>
                  <div className="mt-3 border-t border-line/50 pt-2">
                    <UncertaintyRuler assessment={selected.assessment} compact />
                  </div>
                  <div className="mt-2 flex gap-2">
                    <Link to={`/detection/${selected.candidate?.run_public_id ?? ""}`}>
                      <Button size="sm" variant="ghost">
                        Source run
                      </Button>
                    </Link>
                    {linkedIncident ? (
                      <Link to={`/incidents/${linkedIncident.code}`}>
                        <Button size="sm" variant="secondary">
                          <ShieldAlert size={12} /> Open {linkedIncident.code}
                        </Button>
                      </Link>
                    ) : (
                      <Link to="/incidents">
                        <Button size="sm" variant="ghost">
                          <ShieldAlert size={12} /> Incident register
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {[
                  ["Assessment id", String(selected.assessment.id)],
                  ["Policy", selected.assessment.policy_version],
                  ["Base classification", RISK_LABEL[selected.assessment.base_classification]],
                  ["Conservative classification", RISK_LABEL[selected.assessment.classification]],
                  ["Measurement status", selected.assessment.measurement_status],
                  ["Observed pixels", selected.assessment.observed_size_px?.toFixed(1) ?? "—"],
                  ["Boundary uncertain", selected.assessment.boundary_uncertain ? "Yes" : "No"],
                  ["Data origin", selected.assessment.data_origin],
                  ["Verification", selected.assessment.verification_status],
                  ["Candidate", selected.candidate ? `#${selected.candidate.index + 1} (${selected.candidate.id})` : "—"],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line/40 py-1.5">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted/70">{label}</span>
                    <span className="text-right text-[11.5px] text-mineral/90">{value}</span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <Empty title="Nothing selected">Choose a row to inspect its decision record.</Empty>
          )}
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <Gauge size={11} /> One policy service
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Stored candidates, the simulator and the Copilot all call the same classifier. No screen recomputes
            thresholds in the browser.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <CircleHelp size={11} /> Why a band
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Measurement uncertainty comes from the calibration profile and pixel geometry. A size close to a threshold
            should not flip class on a rounding difference.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <Info size={11} /> Not a verdict
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            A high classification is a prompt for human review. It does not command a crusher, and it does not assert
            that a jam will occur.
          </p>
        </div>
      </div>
    </div>
  );
}
