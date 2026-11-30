import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  Download,
  FileImage,
  Film,
  History,
  Info,
  ScanLine,
  TriangleAlert,
} from "lucide-react";
import { useIncidents, useMe, useRun, useRuns, useMeta } from "../services/queries";
import { api, ApiError } from "../services/api";
import type { Candidate, DetectionRun, VideoObservation } from "../services/types";
import { useUi } from "../stores/ui";
import { UploadPanel, DetectionEmptyIllustration } from "../components/detection/UploadPanel";
import { EvidenceViewer } from "../components/detection/EvidenceViewer";
import { CandidateInspector } from "../components/detection/CandidateInspector";
import {
  Badge,
  Button,
  Empty,
  InlineStatus,
  KeyValue,
  OriginBadge,
  Panel,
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
  pctOrDash,
  relativeTime,
} from "../lib/format";

const STATUS_TONE: Record<string, "healthy" | "warning" | "critical" | "unknown" | "info"> = {
  COMPLETED: "healthy",
  NO_CANDIDATES: "info",
  INSUFFICIENT_QUALITY: "warning",
  FAILED: "critical",
};

export default function Detection() {
  const { runId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const equipmentId = useUi((state) => state.equipmentId);
  const days = useUi((state) => state.days);
  const meta = useMeta();
  const me = useMe();
  const run = useRun(runId ?? null);
  const runs = useRuns({
    days: Math.max(days, 30),
    equipmentId,
    status: params.get("status") ?? undefined,
    origin: params.get("origin") ?? undefined,
    mediaKind: params.get("media") ?? undefined,
    pageSize: 40,
  });
  const incidents = useIncidents({ pageSize: 40, equipmentId });
  const [candidateId, setCandidateId] = useState<number | null>(null);
  const [observation, setObservation] = useState<VideoObservation | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"candidates" | "record" | "quality">("candidates");

  const candidates = run.data?.run.candidates ?? [];
  const visibleCandidates = useMemo(() => {
    if (!observation) return candidates;
    return candidates.filter((candidate) => candidate.frame_index === observation.frame_index);
  }, [candidates, observation]);

  useEffect(() => {
    setCandidateId(null);
    setObservation(null);
    setError(null);
    setDetailTab("candidates");
  }, [runId]);

  useEffect(() => {
    if (candidateId === null && visibleCandidates.length) {
      const preferred =
        visibleCandidates.find((candidate) => candidate.assessment?.classification === "HIGH") ??
        visibleCandidates[0];
      setCandidateId(preferred.id);
    }
  }, [visibleCandidates, candidateId]);

  const selected = candidates.find((candidate) => candidate.id === candidateId) ?? null;
  const existingIncident = selected
    ? incidents.data?.incidents.find((incident) => incident.candidate_id === selected.id)
    : undefined;

  function selectCandidate(candidate: Candidate | null) {
    setCandidateId(candidate?.id ?? null);
  }

  async function createIncident() {
    if (!selected || !run.data) return;
    if (existingIncident) {
      navigate(`/incidents/${existingIncident.code}`);
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const assessment = selected.assessment;
      const title = `${run.data.run.equipment.code} oversized material ${
        selected.size_mm !== null ? `${selected.size_mm.toFixed(0)} mm` : "candidate"
      }`;
      const result = await api.createIncident({
        candidate_id: selected.id,
        equipment_id: run.data.run.equipment.id,
        title,
        summary: assessment?.rationale ?? "",
      });
      await queryClient.invalidateQueries({ queryKey: ["incidents"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      navigate(`/incidents/${result.incident.code}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The incident could not be created.");
    } finally {
      setCreating(false);
    }
  }

  if (!runId) {
    return (
      <div className="workspace-page">
        <SectionTitle
          eyebrow="Visual perception"
          title="Detection"
          description="Feed-frame analysis, measurement and candidate evidence. Every run is stored with its algorithm version, calibration decision and provenance."
        />
        <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <UploadPanel
              onCreated={(created) => {
                queryClient.invalidateQueries({ queryKey: ["runs"] });
                queryClient.invalidateQueries({ queryKey: ["overview"] });
                navigate(`/detection/${created.public_id}`);
              }}
            />
            <div className="mt-3 border border-line/60 bg-graphite/50 p-4">
              <h3 className="text-[10px] uppercase tracking-[0.16em] text-muted">How a run is produced</h3>
              <ol className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
                <li>
                  <span className="mono mr-1.5 text-copper/70">01</span> The frame is validated for type, size and
                  decodability, then hashed.
                </li>
                <li>
                  <span className="mono mr-1.5 text-copper/70">02</span> Image quality is measured. Frames below the
                  quality gate stop here rather than producing fabricated detections.
                </li>
                <li>
                  <span className="mono mr-1.5 text-copper/70">03</span> The classical contour baseline proposes
                  regions; each region carries its pixel geometry.
                </li>
                <li>
                  <span className="mono mr-1.5 text-copper/70">04</span> Millimetres are computed only when a matching,
                  active calibration exists.
                </li>
                <li>
                  <span className="mono mr-1.5 text-copper/70">05</span> The risk policy classifies each candidate and
                  records both the point estimate and the uncertainty band.
                </li>
              </ol>
            </div>
          </div>
          <div className="xl:col-span-7">
            <Panel
              title="Recent runs"
              subtitle={runs.data ? `${runs.data.total} records in the window` : "Loading"}
              action={
                <div className="flex gap-1">
                  <Select
                    aria-label="Filter by status"
                    className="h-7 w-[132px] text-[10.5px]"
                    value={params.get("status") ?? ""}
                    onChange={(event) => {
                      const next = new URLSearchParams(params);
                      if (event.target.value) next.set("status", event.target.value);
                      else next.delete("status");
                      setParams(next);
                    }}
                  >
                    <option value="">Any status</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="NO_CANDIDATES">No candidates</option>
                    <option value="INSUFFICIENT_QUALITY">Insufficient quality</option>
                    <option value="FAILED">Failed</option>
                  </Select>
                  <Select
                    aria-label="Filter by origin"
                    className="h-7 w-[110px] text-[10.5px]"
                    value={params.get("origin") ?? ""}
                    onChange={(event) => {
                      const next = new URLSearchParams(params);
                      if (event.target.value) next.set("origin", event.target.value);
                      else next.delete("origin");
                      setParams(next);
                    }}
                  >
                    <option value="">Any origin</option>
                    <option value="MEASURED">Measured</option>
                    <option value="DEMO">Demo</option>
                  </Select>
                </div>
              }
              bodyClassName="p-0"
            >
              {runs.isLoading ? (
                <div className="space-y-2 p-3">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Skeleton key={index} className="h-12" />
                  ))}
                </div>
              ) : runs.data?.runs.length ? (
                <ul className="divide-y divide-line/40">
                  {runs.data.runs.map((item) => (
                    <li key={item.public_id}>
                      <Link
                        to={`/detection/${item.public_id}`}
                        className="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-elevated/40"
                      >
                        <div className="h-11 w-16 shrink-0 overflow-hidden bg-void">
                          {item.image.thumb_url ? (
                            <img src={item.image.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover opacity-80" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mono text-[10.5px] text-mineral/90">{item.public_id}</span>
                            <Badge tone={STATUS_TONE[item.status]}>{item.status.replace(/_/g, " ")}</Badge>
                            <OriginBadge origin={item.data_origin} compact />
                            {item.media_kind === "video" ? <Badge tone="neutral">clip</Badge> : null}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted/70">
                            <span>{item.equipment.code}</span>
                            <span>·</span>
                            <span>{item.candidate_count} candidates</span>
                            <span>·</span>
                            <span>{formatDateTime(item.created_at)}</span>
                            {item.calibration_state !== "APPLIED" ? (
                              <>
                                <span>·</span>
                                <span className="text-unknown">no physical scale</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <ChevronLeft size={13} className="rotate-180 text-line" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No runs in this window" icon={<History size={20} />}>
                  Nothing matches these filters. Upload a frame, or widen the time range in the top bar.
                </Empty>
              )}
            </Panel>
            {!runs.data?.runs.length && !runs.isLoading ? (
              <div className="mt-3">
                <DetectionEmptyIllustration />
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="border border-line/60 bg-graphite/50 p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
                  <ScanLine size={11} /> Baseline detector
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  {meta.data ? `${meta.data.demo_notice}` : ""} The detector is a versioned classical baseline, not a
                  trained industrial model. Confusion-matrix figures come from the held-out synthetic set only.
                </p>
              </div>
              <div className="border border-line/60 bg-graphite/50 p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
                  <Info size={11} /> What is not claimed
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  No live camera latency, no plant accuracy and no automated crusher action. A human must interpret
                  every result.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (run.isLoading) {
    return (
      <div className="workspace-page">
        <Skeleton className="h-6 w-52" />
        <div className="mt-4 grid grid-cols-12 gap-3">
          <Skeleton className="col-span-8 h-[420px]" />
          <Skeleton className="col-span-4 h-[420px]" />
        </div>
      </div>
    );
  }

  if (run.isError || !run.data) {
    return (
      <div className="workspace-page">
        <Empty
          title="Run not found"
          action={
            <Link to="/detection">
              <Button>Back to detection</Button>
            </Link>
          }
        >
          The identifier is unknown, or the record was removed from this deployment.
        </Empty>
      </div>
    );
  }

  const record: DetectionRun = run.data.run;
  const quality = record.quality;
  const calibration = record.calibration_check;
  const canAnalyze = Boolean(me.data?.user.permissions.can_analyze);

  return (
    <div className="workspace-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/detection"
            className="mb-1 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-muted/60 hover:text-copper"
          >
            <ChevronLeft size={11} /> All runs
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="display text-[24px] text-mineral">{record.public_id}</h1>
            <Badge tone={STATUS_TONE[record.status]}>{record.status.replace(/_/g, " ")}</Badge>
            <OriginBadge origin={record.data_origin} />
            {record.media_kind === "video" ? (
              <Badge tone="neutral">
                <Film size={10} /> clip
              </Badge>
            ) : (
              <Badge tone="neutral">
                <FileImage size={10} /> still
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[11.5px] text-muted">
            {record.equipment.code} · {record.equipment.name} · {formatDateTime(record.created_at)} ·{" "}
            {record.processed_ms} ms processing
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <a href={`/api/v1/detection/runs/${record.public_id}/export?fmt=csv`} download>
            <Button size="sm" variant="ghost">
              <Download size={12} /> CSV
            </Button>
          </a>
          <a href={`/api/v1/detection/runs/${record.public_id}/export?fmt=json`} download>
            <Button size="sm" variant="ghost">
              <Download size={12} /> JSON
            </Button>
          </a>
          <Link to="/detection">
            <Button size="sm" variant="primary">
              <ScanLine size={12} /> New analysis
            </Button>
          </Link>
        </div>
      </div>

      {record.status === "INSUFFICIENT_QUALITY" ? (
        <div className="mt-3">
          <InlineStatus tone="warning">
            <span className="font-medium">Insufficient image quality.</span> {quality.reasons.join(" ")} No
            candidates were produced, because a detections list from this frame would not be trustworthy.
          </InlineStatus>
        </div>
      ) : null}
      {!calibration.usable ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-unknown/30 bg-unknown/[0.05] px-3 py-2">
          <div className="flex items-start gap-2 text-[11.5px] text-unknown">
            <TriangleAlert size={13} className="mt-0.5 shrink-0" />
            <span>
              <span className="font-medium">Calibration required.</span> {calibration.reason} Candidates carry pixel
              geometry and are classified as insufficient data.
            </span>
          </div>
          <Link to="/settings" className="text-[10.5px] uppercase tracking-[0.1em] text-muted hover:text-copper">
            Calibration profiles
          </Link>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <InlineStatus tone="critical">{error}</InlineStatus>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-8" bodyClassName="p-0" flush>
          <EvidenceViewer
            run={record}
            candidates={visibleCandidates}
            selectedId={candidateId}
            onSelect={selectCandidate}
            observation={observation}
            onObservation={(item) => {
              setObservation(item);
              setCandidateId(null);
            }}
          />
        </Panel>
        <Panel
          className="xl:col-span-4"
          title="Candidate record"
          subtitle={`${candidates.length} candidate${candidates.length === 1 ? "" : "s"} · policy ${selected?.assessment?.policy_version ?? "—"}`}
          bodyClassName="p-0"
        >
          <CandidateInspector
            run={record}
            candidate={selected}
            onCreateIncident={createIncident}
            creating={creating}
            canAnalyze={canAnalyze}
          />
          {existingIncident ? (
            <div className="border-t border-line/60 px-3 py-2 text-[11px] text-muted">
              Linked incident{" "}
              <Link to={`/incidents/${existingIncident.code}`} className="text-copper hover:underline">
                {existingIncident.code}
              </Link>{" "}
              · {existingIncident.status.toLowerCase().replace(/_/g, " ")}
            </div>
          ) : null}
        </Panel>
      </div>

      <div className="mt-3">
        <Panel bodyClassName="p-0">
          <div className="px-3 pt-1">
            <Tabs
              tabs={[
                { id: "candidates", label: "Candidates", count: candidates.length },
                { id: "record", label: "Run record" },
                { id: "quality", label: "Quality gate" },
              ]}
              value={detailTab}
              onChange={setDetailTab}
            />
          </div>
          {detailTab === "candidates" ? (
            candidates.length ? (
              <div className="overflow-x-auto">
                <table className="table-dense w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="text-muted">
                      <th className="px-3 py-1.5">#</th>
                      <th className="px-2 py-1.5">Size</th>
                      <th className="px-2 py-1.5">± mm</th>
                      <th className="px-2 py-1.5">Class</th>
                      <th className="px-2 py-1.5">Geometric quality</th>
                      <th className="px-2 py-1.5">Box (px)</th>
                      <th className="px-2 py-1.5">Measurement</th>
                      <th className="px-2 py-1.5">Frame</th>
                      <th className="px-2 py-1.5">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((candidate) => {
                      const classification = candidate.assessment?.classification ?? "INSUFFICIENT_DATA";
                      return (
                        <tr
                          key={candidate.id}
                          onClick={() => {
                            setObservation(null);
                            setCandidateId(candidate.id);
                          }}
                          className={cn(
                            "cursor-pointer transition-colors hover:bg-elevated/40",
                            candidate.id === candidateId && "bg-elevated/60",
                          )}
                        >
                          <td className="mono px-3 py-1.5 text-muted">{String(candidate.index + 1).padStart(2, "0")}</td>
                          <td className="numeric px-2 py-1.5 text-mineral">
                            {candidate.size_mm !== null ? candidate.size_mm.toFixed(0) : "—"}
                          </td>
                          <td className="numeric px-2 py-1.5 text-muted">
                            {candidate.uncertainty_mm !== null ? candidate.uncertainty_mm.toFixed(0) : "—"}
                          </td>
                          <td className="px-2 py-1.5">
                            <Badge tone={RISK_TONE[classification]}>{RISK_LABEL[classification]}</Badge>
                          </td>
                          <td className="numeric px-2 py-1.5 text-muted">{candidate.geometric_quality.toFixed(3)}</td>
                          <td className="numeric px-2 py-1.5 text-muted/80">
                            {candidate.bbox.w}×{candidate.bbox.h}
                          </td>
                          <td className="px-2 py-1.5 text-[10.5px] text-muted/80">
                            {MEASUREMENT_LABEL[candidate.measurement_status]}
                          </td>
                          <td className="numeric px-2 py-1.5 text-muted/70">{candidate.frame_index ?? "—"}</td>
                          <td className="px-2 py-1.5 text-[10.5px] text-unknown">Unavailable</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-4 py-8">
                <Empty title="No valid candidates found.">
                  {quality.verdict === "INSUFFICIENT"
                    ? "The frame did not pass the quality gate, so nothing was proposed."
                    : "The baseline found no region above its geometric acceptance rules in this frame."}
                </Empty>
              </div>
            )
          ) : null}

          {detailTab === "record" ? (
            <div className="grid grid-cols-1 gap-x-8 gap-y-1 px-4 py-3 md:grid-cols-2">
              <div>
                <KeyValue label="Algorithm">{`${record.algorithm} · ${record.model_version}`}</KeyValue>
                <KeyValue label="Equipment">{`${record.equipment.code} · ${record.equipment.name}`}</KeyValue>
                <KeyValue label="Material source">{record.source ? `${record.source.code} · ${record.source.name}` : "Not specified"}</KeyValue>
                <KeyValue label="Calibration">
                  {record.calibration ? `${record.calibration.code} (${record.calibration.verification_status})` : "None"}
                </KeyValue>
                <KeyValue label="Calibration decision">{calibration.status.replace(/_/g, " ")}</KeyValue>
                <KeyValue label="Processing">{`${record.processed_ms} ms`}</KeyValue>
              </div>
              <div>
                <KeyValue label="Frame">{`${record.image.width}×${record.image.height} px`}</KeyValue>
                <KeyValue label="SHA-256">
                  <span className="mono text-[10px]">{record.image.sha256.slice(0, 32)}…</span>
                </KeyValue>
                <KeyValue label="Data origin">{record.data_origin}</KeyValue>
                <KeyValue label="Verification">{record.verification_status}</KeyValue>
                <KeyValue label="Created">{formatDateTime(record.created_at)}</KeyValue>
                <KeyValue label="Media">{record.media_kind}</KeyValue>
              </div>
              {record.notes.length ? (
                <div className="mt-2 border-t border-line/50 pt-2 md:col-span-2">
                  <div className="text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Run notes</div>
                  <ul className="mt-1 space-y-0.5 text-[11.5px] text-muted">
                    {record.notes.map((note, index) => (
                      <li key={index}>· {note}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {detailTab === "quality" ? (
            <div className="grid grid-cols-1 gap-4 px-4 py-3 md:grid-cols-[1fr_1fr]">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-muted">Verdict</span>
                  <Badge tone={quality.verdict === "ADEQUATE" ? "healthy" : "warning"}>{quality.verdict}</Badge>
                </div>
                <KeyValue label="Brightness">{quality.brightness.toFixed(1)}</KeyValue>
                <KeyValue label="Contrast">{quality.contrast.toFixed(1)}</KeyValue>
                <KeyValue label="Sharpness">{quality.sharpness.toFixed(1)}</KeyValue>
                <KeyValue label="Saturated fraction">{pctOrDash(quality.saturated_fraction * 100)}</KeyValue>
                <KeyValue label="Gate version">{quality.version}</KeyValue>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-muted">Reasons</div>
                {quality.reasons.length ? (
                  <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
                    {quality.reasons.map((reason, index) => (
                      <li key={index} className="flex gap-1.5">
                        <TriangleAlert size={11} className="mt-0.5 shrink-0 text-warning" />
                        {reason}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11.5px] text-muted">All measured quality checks passed.</p>
                )}
                <p className="mt-3 border-t border-line/50 pt-2 text-[10px] leading-relaxed text-muted/60">
                  Quality describes the frame, not the risk of what it contains. A clean frame can still show benign
                  material; a poor frame never yields a confident size.
                </p>
              </div>
            </div>
          ) : null}
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="text-[10px] uppercase tracking-[0.14em] text-muted">Candidate summary</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="numeric text-[20px] font-light text-mineral">{formatNumber(candidates.length)}</span>
            <span className="text-[10.5px] text-muted">regions</span>
          </div>
          <p className="mt-1 text-[10.5px] text-muted/70">
            {candidates.filter((candidate) => candidate.assessment?.classification === "HIGH").length} high ·{" "}
            {candidates.filter((candidate) => candidate.assessment?.classification === "MEDIUM").length} medium ·{" "}
            {candidates.filter((candidate) => candidate.assessment?.classification === "LOW").length} low ·{" "}
            {candidates.filter((candidate) => candidate.assessment?.classification === "INSUFFICIENT_DATA").length}{" "}
            insufficient
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="text-[10px] uppercase tracking-[0.14em] text-muted">Frame quality</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="numeric text-[20px] font-light text-mineral">{quality.sharpness.toFixed(0)}</span>
            <span className="text-[10.5px] text-muted">sharpness index</span>
          </div>
          <p className="mt-1 text-[10.5px] text-muted/70">
            Threshold {quality.verdict === "ADEQUATE" ? "met" : "not met"} · gate {quality.version}
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="text-[10px] uppercase tracking-[0.14em] text-muted">Stored evidence</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="numeric text-[20px] font-light text-mineral">{record.image.width}×{record.image.height}</span>
          </div>
          <p className="mt-1 text-[10.5px] text-muted/70">
            Source file retained locally · uploaded {relativeTime(record.created_at)}
          </p>
        </div>
      </div>
    </div>
  );
}
