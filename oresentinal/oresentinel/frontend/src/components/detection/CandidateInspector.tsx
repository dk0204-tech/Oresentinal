import { Link } from "react-router-dom";
import { ArrowUpRight, Info, Ruler, ShieldAlert, TriangleAlert } from "lucide-react";
import type { Candidate, DetectionRun } from "../../services/types";
import { Badge, Button, InlineStatus, KeyValue, OriginBadge } from "../ui";
import {
  MEASUREMENT_LABEL,
  RISK_LABEL,
  RISK_TONE,
  formatNumber,
  numberOrDash,
} from "../../lib/format";

export function CandidateInspector({
  run,
  candidate,
  onCreateIncident,
  creating,
  canAnalyze,
}: {
  run: DetectionRun;
  candidate: Candidate | null;
  onCreateIncident: () => void;
  creating: boolean;
  canAnalyze: boolean;
}) {
  if (!candidate) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <Info size={18} className="text-line" />
        <p className="text-[12px] text-muted">No region selected.</p>
        <p className="max-w-[28ch] text-[11px] text-muted/60">
          Select a box in the frame or a row below to read its measurement and risk rationale.
        </p>
      </div>
    );
  }

  const assessment = candidate.assessment;
  const classification = assessment?.classification ?? "INSUFFICIENT_DATA";
  const mismatch = !run.calibration_check.usable;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line/60 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="mono text-[10px] uppercase tracking-[0.12em] text-muted/60">
            Candidate {String(candidate.index + 1).padStart(2, "0")}
          </span>
          <Badge tone={RISK_TONE[classification]}>{RISK_LABEL[classification]}</Badge>
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="numeric text-[24px] font-light leading-none text-mineral">
            {candidate.size_mm !== null ? formatNumber(candidate.size_mm, 0) : "—"}
          </span>
          <span className="text-[11px] text-muted">mm longest axis</span>
        </div>
        <div className="mt-0.5 text-[10.5px] text-muted/70">
          {candidate.uncertainty_mm !== null ? `± ${candidate.uncertainty_mm.toFixed(1)} mm measurement uncertainty` : "No physical scale"}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2.5 text-[11.5px]">
        {assessment?.boundary_uncertain ? (
          <div className="mb-2">
            <InlineStatus tone="warning">
              The uncertainty band crosses a threshold. The point estimate is {RISK_LABEL[assessment.base_classification].toLowerCase()},
              but the conservative band is reported.
            </InlineStatus>
          </div>
        ) : null}
        {mismatch ? (
          <div className="mb-2 flex items-start gap-1.5 border border-unknown/30 bg-unknown/[0.06] px-2 py-1.5 text-[10.5px] leading-snug text-unknown">
            <TriangleAlert size={12} className="mt-0.5 shrink-0" />
            {run.calibration_check.reason}
          </div>
        ) : null}

        <div className="space-y-0">
          <KeyValue label="Observed size">{numberOrDash(assessment?.observed_size_mm, "mm", 1)}</KeyValue>
          <KeyValue label="Uncertainty">{numberOrDash(candidate.uncertainty_mm, "mm", 1)}</KeyValue>
          <KeyValue label="Measurement">
            <span className="text-[10.5px]">{MEASUREMENT_LABEL[candidate.measurement_status]}</span>
          </KeyValue>
          <KeyValue label="Calibration">
            {run.calibration ? `${run.calibration.code} · ${run.calibration.px_per_mm.toFixed(2)} px/mm` : "None applied"}
          </KeyValue>
          <KeyValue label="Warning / max">
            {assessment ? `${assessment.warning_threshold_mm} / ${assessment.max_threshold_mm} mm` : "—"}
          </KeyValue>
          <KeyValue label="Policy">{assessment?.policy_version ?? "—"}</KeyValue>
        </div>

        <div className="mt-3 border-t border-line/50 pt-2">
          <div className="mb-1 text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Rationale</div>
          <p className="leading-relaxed text-muted/90">
            {assessment?.rationale ?? "No assessment was produced for this region."}
          </p>
        </div>

        <div className="mt-3 border-t border-line/50 pt-2">
          <div className="mb-1 flex items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] text-muted/60">
            <Ruler size={10} /> Geometry (pixels)
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <KeyValue label="Box">{`${candidate.bbox.w}×${candidate.bbox.h}`}</KeyValue>
            <KeyValue label="Area">{formatNumber(candidate.area_px)} px²</KeyValue>
            <KeyValue label="Major axis">{candidate.major_axis_px.toFixed(1)} px</KeyValue>
            <KeyValue label="Minor axis">{candidate.minor_axis_px.toFixed(1)} px</KeyValue>
            <KeyValue label="Solidity">{candidate.solidity.toFixed(3)}</KeyValue>
            <KeyValue label="Aspect">{candidate.aspect_ratio.toFixed(2)}</KeyValue>
            <KeyValue label="Edge strength">{candidate.edge_strength.toFixed(1)}</KeyValue>
            <KeyValue label="Touches border">{candidate.touches_border ? "Yes" : "No"}</KeyValue>
          </div>
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[10px] text-muted/70">
              <span>Geometric quality</span>
              <span className="numeric text-mineral">{candidate.geometric_quality.toFixed(3)}</span>
            </div>
            <div className="mt-1 h-1 w-full bg-elevated">
              <div className="h-full bg-[#75a9c5]" style={{ width: `${candidate.geometric_quality * 100}%` }} />
            </div>
            <p className="mt-1 text-[9.5px] leading-snug text-muted/50">
              Shape regularity only. This is not a model confidence and is never used as one.
            </p>
          </div>
        </div>

        <div className="mt-3 border-t border-line/50 pt-2">
          <div className="mb-1 text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Detection</div>
          <KeyValue label="Detector">{`${run.algorithm} · ${run.model_version}`}</KeyValue>
          <KeyValue label="Confidence">
            <span className="text-unknown">
              {candidate.detection_confidence === null ? "Unavailable" : candidate.detection_confidence.toFixed(3)}
            </span>
          </KeyValue>
          <KeyValue label="Source">{candidate.confidence_source.replace(/_/g, " ").toLowerCase()}</KeyValue>
          <KeyValue label="Track">{candidate.track_id ?? "—"}</KeyValue>
          <KeyValue label="Frame">{candidate.frame_index ?? "—"}</KeyValue>
        </div>

        <div className="mt-3 border-t border-line/50 pt-2">
          <div className="mb-1 text-[9.5px] uppercase tracking-[0.14em] text-muted/60">Provenance</div>
          <div className="flex flex-wrap gap-1.5">
            <OriginBadge origin={run.data_origin} />
            <Badge tone={run.verification_status === "VERIFIED" ? "healthy" : "unknown"}>{run.verification_status}</Badge>
          </div>
          <p className="mt-1.5 mono text-[9.5px] leading-snug text-muted/50">
            SHA-256 {run.image.sha256.slice(0, 32)}…
          </p>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-line/60 p-2.5">
        <Link to={`/risk?candidate=${candidate.id}`} className="block">
          <Button variant="secondary" size="sm" className="w-full justify-between">
            Open in risk analysis <ArrowUpRight size={12} />
          </Button>
        </Link>
        {canAnalyze ? (
          <Button
            variant="primary"
            size="sm"
            className="w-full justify-between"
            loading={creating}
            onClick={onCreateIncident}
            disabled={!assessment || assessment.classification === "INSUFFICIENT_DATA"}
            title={
              assessment?.classification === "INSUFFICIENT_DATA"
                ? "A physical measurement is required before an incident can be opened."
                : "Create an incident record from this candidate"
            }
          >
            <ShieldAlert size={12} /> Create incident
          </Button>
        ) : (
          <p className="text-center text-[10px] text-muted/60">Viewer role cannot create incident records.</p>
        )}
      </div>
    </div>
  );
}
