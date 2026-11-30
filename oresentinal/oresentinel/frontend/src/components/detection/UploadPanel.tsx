import { useRef, useState } from "react";
import { FileImage, Film, ShieldAlert, UploadCloud } from "lucide-react";
import { api, ApiError } from "../../services/api";
import { useCalibration, useEquipment, useMeta, useSources } from "../../services/queries";
import type { DetectionRun } from "../../services/types";
import { Badge, Button, Field, InlineStatus, Panel, Select, Textarea, cn } from "../ui";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"];

export function UploadPanel({ onCreated }: { onCreated: (run: DetectionRun) => void }) {
  const meta = useMeta();
  const equipment = useEquipment();
  const sources = useSources();
  const calibration = useCalibration();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"image" | "video">("image");
  const [file, setFile] = useState<File | null>(null);
  const [equipmentId, setEquipmentId] = useState<string>("");
  const [sourceId, setSourceId] = useState<string>("");
  const [calibrationId, setCalibrationId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedEquipment =
    equipment.data?.equipment.find((item) => String(item.id) === (equipmentId || String(equipment.data?.equipment[0]?.id))) ??
    equipment.data?.equipment[0];
  const effectiveEquipmentId = equipmentId || String(equipment.data?.equipment[0]?.id ?? "");

  const matchingProfiles = (calibration.data?.profiles ?? []).filter(
    (profile) =>
      profile.is_active &&
      selectedEquipment &&
      (profile.applicable_stage === selectedEquipment.stage || profile.applicable_stage === "all"),
  );

  function validate(candidate: File | null): string | null {
    if (!candidate) return "Choose a file to analyse.";
    const limitMb = meta.data?.limits.max_upload_mb ?? 25;
    if (candidate.size > limitMb * 1024 * 1024) return `File is larger than the ${limitMb} MB limit.`;
    const allowed = mode === "image" ? IMAGE_TYPES : VIDEO_TYPES;
    if (!allowed.includes(candidate.type)) {
      return mode === "image"
        ? "Use a JPEG, PNG or WebP image. Other formats are rejected rather than guessed."
        : "Use an MP4, MOV, AVI or WebM video.";
    }
    return null;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validate(file);
    if (problem) {
      setError(problem);
      return;
    }
    if (!effectiveEquipmentId) {
      setError("Select the equipment this footage belongs to.");
      return;
    }
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("equipment_id", effectiveEquipmentId);
    form.append(mode === "image" ? "image" : "video", file as File);
    if (sourceId) form.append("source_id", sourceId);
    if (calibrationId) form.append("calibration_profile_id", calibrationId);
    if (mode === "image" && notes.trim()) form.append("notes", notes.trim());
    try {
      const result = mode === "image" ? await api.analyzeImage(form) : await api.analyzeVideo(form);
      setFile(null);
      setNotes("");
      setError(null);
      onCreated(result.run);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Analysis failed. The run was not stored.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="New analysis"
      subtitle={`Local classical baseline · ${meta.data?.limits.max_upload_mb ?? "—"} MB limit`}
      action={
        <div className="flex border border-line/60">
          <button
            onClick={() => {
              setMode("image");
              setFile(null);
              setError(null);
            }}
            className={cn(
              "flex h-6 items-center gap-1 px-2 text-[10px] uppercase tracking-[0.08em]",
              mode === "image" ? "bg-copper/12 text-copper" : "text-muted hover:text-mineral",
            )}
          >
            <FileImage size={11} /> Still frame
          </button>
          <button
            onClick={() => {
              setMode("video");
              setFile(null);
              setError(null);
            }}
            className={cn(
              "flex h-6 items-center gap-1 px-2 text-[10px] uppercase tracking-[0.08em]",
              mode === "video" ? "bg-copper/12 text-copper" : "text-muted hover:text-mineral",
            )}
          >
            <Film size={11} /> Clip
          </button>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = event.dataTransfer.files[0] ?? null;
            setFile(dropped);
            setError(validate(dropped));
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center border border-dashed px-4 py-7 text-center transition-colors",
            dragging ? "border-copper/70 bg-copper/[0.06]" : "border-line/70 hover:border-copper/40 hover:bg-elevated/20",
          )}
        >
          <UploadCloud size={20} className={dragging ? "text-copper" : "text-line"} />
          <p className="mt-2 text-[12.5px] text-mineral/90">
            {file ? file.name : mode === "image" ? "Drop a still frame, or choose a file" : "Drop a short clip, or choose a file"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted/70">
            {file
              ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · ${file.type || "unknown type"}`
              : mode === "image"
                ? "JPEG, PNG or WebP · analysed at the resolution supplied"
                : `MP4, MOV, AVI or WebM · up to ${meta.data?.limits.max_video_frames ?? "—"} sampled frames`}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept={mode === "image" ? IMAGE_TYPES.join(",") : VIDEO_TYPES.join(",")}
            className="sr-only"
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              setFile(chosen);
              setError(validate(chosen));
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Equipment" htmlFor="upload-equipment">
            <Select
              id="upload-equipment"
              value={effectiveEquipmentId}
              onChange={(event) => setEquipmentId(event.target.value)}
              required
            >
              <option value="">Select equipment</option>
              {(equipment.data?.equipment ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Material source" htmlFor="upload-source">
            <Select id="upload-source" value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="">Not specified</option>
              {(sources.data?.sources ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Calibration profile"
          htmlFor="upload-calibration"
          hint={
            matchingProfiles.length
              ? "Applies only when the frame resolution matches the profile exactly. Otherwise the run is marked insufficient data."
              : `No active profile for the ${selectedEquipment?.stage ?? "selected"} stage. Physical millimetres will be unavailable.`
          }
        >
          <Select id="upload-calibration" value={calibrationId} onChange={(event) => setCalibrationId(event.target.value)}>
            <option value="">No calibration — pixels only</option>
            {matchingProfiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.code} · {profile.px_per_mm.toFixed(2)} px/mm · {profile.image_width}×{profile.image_height} ·{" "}
                {profile.verification_status}
              </option>
            ))}
          </Select>
        </Field>

        {mode === "image" ? (
          <Field label="Analyst note" htmlFor="upload-notes" hint="Stored with the run and shown in the evidence trail.">
            <Textarea
              id="upload-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Camera position, material condition, anything the next reviewer should know"
              maxLength={500}
            />
          </Field>
        ) : null}

        {selectedEquipment ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line/50 pt-2">
            <Badge tone={selectedEquipment.threshold_verified ? "healthy" : "warning"}>
              {selectedEquipment.warning_threshold_mm} mm warn
            </Badge>
            <Badge tone="critical">{selectedEquipment.max_threshold_mm} mm max</Badge>
            <Badge tone="neutral">{selectedEquipment.threshold_source}</Badge>
          </div>
        ) : null}

        {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}

        <div className="flex items-center justify-between gap-2">
          <p className="flex items-start gap-1.5 text-[10px] leading-snug text-muted/60">
            <ShieldAlert size={11} className="mt-0.5 shrink-0" />
            Analysis produces decision support only. Nothing is sent to machinery or to an external model.
          </p>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? "Analysing…" : "Analyse"}
          </Button>
        </div>
      </form>

      <div className="mt-3 border-t border-line/50 pt-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-[10.5px] text-muted">
          <input type="checkbox" defaultChecked className="accent-[#d28c5b]" />
          Save the uploaded frame to the local media store for review
        </label>
        <p className="mt-1 text-[10px] leading-snug text-muted/50">
          Files stay on this machine under the configured media directory. Do not upload plant footage you are not
          permitted to store.
        </p>
      </div>
    </Panel>
  );
}

export function DetectionEmptyIllustration() {
  return (
    <div className="relative flex h-[140px] items-center justify-center overflow-hidden border border-line/50 bg-void/40">
      <div className="absolute inset-0 grid-hairline opacity-40" />
      <svg viewBox="0 0 220 120" className="relative h-[110px] w-[210px]" role="img" aria-label="Illustration of a crusher feed opening with a detected boulder outline">
        <path d="M30 30 L190 30 L160 90 L60 90 Z" fill="none" stroke="#3a4449" strokeWidth="1.2" />
        <path d="M52 55 L96 48 L132 62 L120 82 L70 84 Z" fill="rgba(210,140,91,0.06)" stroke="#d28c5b" strokeWidth="1" strokeDasharray="3 2" />
        <path d="M120 82 L132 62 L158 70 L146 88 Z" fill="none" stroke="#75a9c5" strokeWidth="0.9" />
        <line x1="20" y1="100" x2="200" y2="100" stroke="#2c3437" />
        <text x="110" y="112" textAnchor="middle" fill="#5d666b" fontSize="7" fontFamily="Plex Mono, monospace">
          AWAITING EVIDENCE
        </text>
      </svg>
    </div>
  );
}
