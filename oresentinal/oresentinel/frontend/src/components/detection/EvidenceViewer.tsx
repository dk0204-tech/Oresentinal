import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Columns2,
  Crosshair,
  Expand,
  Grid3X3,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  ScanLine,
} from "lucide-react";
import type { Candidate, DetectionRun, VideoObservation } from "../../services/types";
import { mediaUrl } from "../../services/api";
import { cn } from "../ui";
import { RISK_TONE } from "../../lib/format";

const RISK_STROKE: Record<string, string> = {
  HIGH: "#ef5350",
  MEDIUM: "#e8b34b",
  LOW: "#48b88b",
  INSUFFICIENT_DATA: "#899096",
};

const NICE_MM = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function EvidenceViewer({
  run,
  candidates,
  selectedId,
  onSelect,
  observation,
  onObservation,
}: {
  run: DetectionRun;
  candidates: Candidate[];
  selectedId: number | null;
  onSelect: (candidate: Candidate | null) => void;
  observation?: VideoObservation | null;
  onObservation?: (observation: VideoObservation) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [renderWidth, setRenderWidth] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [compare, setCompare] = useState(false);
  const [overlays, setOverlays] = useState({ boxes: true, contours: true, labels: true, grid: false });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const source = observation ? mediaUrl(observation.thumbnail) : run.image.url;
  const width = run.image.width;
  const height = run.image.height;

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setRenderWidth(entry.contentRect.width));
    observer.observe(node);
    setRenderWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [run.public_id, observation?.index]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const zoom = useCallback((factor: number) => {
    setScale((current) => clamp(current * factor, 1, 8));
    setScale((current) => {
      if (current <= 1.01) setOffset({ x: 0, y: 0 });
      return current;
    });
  }, []);

  const fit = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const actualSize = () => {
    if (!renderWidth) return;
    setScale(clamp(width / renderWidth, 1, 8));
    setOffset({ x: 0, y: 0 });
  };

  const pxPerMm = run.calibration_check.usable ? run.calibration?.px_per_mm ?? null : null;
  const displayFactor = renderWidth ? (renderWidth / width) * scale : 1;
  const scaleBar = useMemo(() => {
    if (!pxPerMm) return null;
    const mm = NICE_MM.find((value) => value * pxPerMm * displayFactor >= 70) ?? 2000;
    return { mm, px: mm * pxPerMm * displayFactor };
  }, [pxPerMm, displayFactor]);

  const fontSize = Math.max(9, 1600 / 90);

  return (
    <div className="flex h-full min-h-[360px] flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-line/50 px-2 py-1.5">
        <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted/70">
          <ScanLine size={11} /> Evidence
        </span>
        <ViewerToggle active={overlays.boxes} onClick={() => setOverlays((value) => ({ ...value, boxes: !value.boxes }))}>
          Boxes
        </ViewerToggle>
        <ViewerToggle
          active={overlays.contours}
          onClick={() => setOverlays((value) => ({ ...value, contours: !value.contours }))}
        >
          Contours
        </ViewerToggle>
        <ViewerToggle active={overlays.labels} onClick={() => setOverlays((value) => ({ ...value, labels: !value.labels }))}>
          Labels
        </ViewerToggle>
        <ViewerToggle active={overlays.grid} onClick={() => setOverlays((value) => ({ ...value, grid: !value.grid }))}>
          <Grid3X3 size={11} /> Grid
        </ViewerToggle>
        <div className="mx-1 h-4 w-px bg-line/60" />
        <button
          onMouseDown={() => setCompare(true)}
          onMouseUp={() => setCompare(false)}
          onMouseLeave={() => setCompare(false)}
          onTouchStart={() => setCompare(true)}
          onTouchEnd={() => setCompare(false)}
          className={cn(
            "inline-flex h-6 items-center gap-1 border px-1.5 text-[10px] transition-colors",
            compare ? "border-copper/60 bg-copper/10 text-copper" : "border-line/50 text-muted hover:text-mineral",
          )}
          title="Hold to see the source image without overlays"
        >
          <Columns2 size={11} /> Original
        </button>
        <div className="ml-auto flex items-center gap-0.5">
          <ViewerIcon label="Zoom out" onClick={() => zoom(1 / 1.3)}>
            <Minus size={12} />
          </ViewerIcon>
          <span className="mono w-9 text-center text-[9.5px] text-muted">{Math.round(scale * 100)}%</span>
          <ViewerIcon label="Zoom in" onClick={() => zoom(1.3)}>
            <Plus size={12} />
          </ViewerIcon>
          <ViewerIcon label="Fit to frame" onClick={fit}>
            <RotateCcw size={12} />
          </ViewerIcon>
          <ViewerIcon label="Actual pixels" onClick={actualSize}>
            <Crosshair size={12} />
          </ViewerIcon>
          <ViewerIcon
            label={fullscreen ? "Exit full screen" : "Full screen"}
            onClick={async () => {
              const node = containerRef.current?.parentElement;
              if (!node) return;
              if (document.fullscreenElement) await document.exitFullscreen();
              else await node.requestFullscreen().catch(() => undefined);
            }}
          >
            <Maximize2 size={12} />
          </ViewerIcon>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden bg-[#08090a]">
        <div
          ref={containerRef}
          className="image-checker relative flex h-full w-full items-center justify-center overflow-hidden"
          onWheel={(event) => {
            event.preventDefault();
            const bounds = event.currentTarget.getBoundingClientRect();
            const cx = event.clientX - bounds.left - bounds.width / 2;
            const cy = event.clientY - bounds.top - bounds.height / 2;
            const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
            const next = clamp(scale * factor, 1, 8);
            const ratio = next / scale;
            setOffset((current) => ({
              x: cx - (cx - current.x) * ratio,
              y: cy - (cy - current.y) * ratio,
            }));
            setScale(next);
            if (next <= 1.01) setOffset({ x: 0, y: 0 });
          }}
          onPointerDown={(event) => {
            if (scale <= 1) return;
            (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            setOffset({
              x: drag.current.ox + (event.clientX - drag.current.x),
              y: drag.current.oy + (event.clientY - drag.current.y),
            });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerLeave={() => {
            drag.current = null;
          }}
          onDoubleClick={() => (scale > 1 ? fit() : zoom(2))}
          style={{ cursor: scale > 1 ? "grab" : "default" }}
        >
          <div
            className="relative"
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              maxWidth: "100%",
              maxHeight: "100%",
              transition: drag.current ? "none" : "transform 120ms ease-out",
            }}
          >
            {source ? (
              <img
                src={source}
                alt={`${run.equipment.code} material sample, ${width} by ${height} pixels`}
                className="block max-h-[66vh] w-auto max-w-full select-none object-contain"
                draggable={false}
              />
            ) : (
              <div className="flex h-[300px] w-[480px] items-center justify-center text-[12px] text-muted">
                Evidence image is unavailable.
              </div>
            )}
            {!compare ? (
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden
              >
                {overlays.grid
                  ? Array.from({ length: 11 }).map((_, index) => (
                      <g key={index} stroke="rgba(238,231,221,0.12)" strokeWidth={1}>
                        <line x1={(width / 10) * index} y1={0} x2={(width / 10) * index} y2={height} />
                        <line x1={0} y1={(height / 10) * index} x2={width} y2={(height / 10) * index} />
                      </g>
                    ))
                  : null}
                {candidates.map((candidate) => {
                  const classification = candidate.assessment?.classification ?? "INSUFFICIENT_DATA";
                  const color = RISK_STROKE[classification] ?? RISK_STROKE.INSUFFICIENT_DATA;
                  const active = candidate.id === selectedId;
                  const { x, y, w, h } = candidate.bbox;
                  return (
                    <g key={candidate.id}>
                      {overlays.contours && candidate.contour?.length ? (
                        <polygon
                          points={candidate.contour.map(([px, py]) => `${px},${py}`).join(" ")}
                          fill={active ? `${color}22` : "transparent"}
                          stroke={color}
                          strokeWidth={active ? 3 : 1.6}
                          strokeOpacity={active ? 0.95 : 0.5}
                        />
                      ) : null}
                      {overlays.boxes ? (
                        <>
                          <rect
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            fill="none"
                            stroke={color}
                            strokeWidth={active ? fontSize / 5 : fontSize / 8}
                            strokeOpacity={active ? 1 : 0.72}
                          />
                          {active ? (
                            <>
                              <line x1={x - 14} y1={y} x2={x} y2={y} stroke={color} strokeWidth={2} />
                              <line x1={x + w} y1={y} x2={x + w + 14} y2={y} stroke={color} strokeWidth={2} />
                              <line x1={x} y1={y - 14} x2={x} y2={y} stroke={color} strokeWidth={2} />
                              <line x1={x} y1={y + h} x2={x} y2={y + h + 14} stroke={color} strokeWidth={2} />
                            </>
                          ) : null}
                        </>
                      ) : null}
                      {overlays.labels ? (
                        <g>
                          <rect
                            x={x}
                            y={Math.max(0, y - fontSize * 1.5)}
                            width={fontSize * (candidate.assessment?.observed_size_mm ? 9 : 5)}
                            height={fontSize * 1.4}
                            fill="rgba(8,9,10,0.82)"
                            stroke={color}
                            strokeOpacity={0.5}
                            strokeWidth={1}
                          />
                          <text
                            x={x + fontSize * 0.4}
                            y={Math.max(fontSize, y - fontSize * 0.5)}
                            fill={color}
                            fontSize={fontSize}
                            fontFamily="Plex Mono, monospace"
                          >
                            {String(candidate.index + 1).padStart(2, "0")}
                            {candidate.size_mm !== null
                              ? ` · ${candidate.size_mm.toFixed(0)}±${(candidate.uncertainty_mm ?? 0).toFixed(0)} mm`
                              : " · no scale"}
                          </text>
                        </g>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
            ) : null}
            {!compare
              ? candidates.map((candidate) => {
                  const { x, y, w, h } = candidate.bbox;
                  return (
                    <button
                      key={`hit-${candidate.id}`}
                      onClick={() => onSelect(candidate)}
                      aria-label={`Candidate ${candidate.index + 1}`}
                      className="absolute border-0 bg-transparent"
                      style={{
                        left: `${(x / width) * 100}%`,
                        top: `${(y / height) * 100}%`,
                        width: `${(w / width) * 100}%`,
                        height: `${(h / height) * 100}%`,
                      }}
                    />
                  );
                })
              : null}
          </div>
        </div>

        <div className="pointer-events-none absolute left-2 top-2 flex flex-col gap-1">
          <span className="mono border border-line/60 bg-void/80 px-1.5 py-0.5 text-[9.5px] text-muted">
            {width}×{height} px · {run.image.sha256.slice(0, 10)}
          </span>
          {observation ? (
            <span className="mono border border-line/60 bg-void/80 px-1.5 py-0.5 text-[9.5px] text-muted">
              frame {observation.frame_index} · {(observation.timestamp_ms / 1000).toFixed(2)} s
            </span>
          ) : null}
        </div>

        <div className="pointer-events-none absolute bottom-2 left-2 flex items-end gap-2">
          {scaleBar ? (
            <div className="border border-line/60 bg-void/80 px-2 py-1">
              <div className="measure-ruler h-1.5" style={{ width: `${scaleBar.px}px` }} />
              <div className="mono mt-0.5 text-[9px] text-muted">
                {scaleBar.mm} mm · {pxPerMm?.toFixed(2)} px/mm
                {run.calibration?.verification_status !== "VERIFIED" ? " (unverified)" : ""}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 border border-line/60 bg-void/80 px-2 py-1 text-[9.5px] text-unknown">
              <Ruler size={11} /> No usable scale
            </div>
          )}
        </div>

        {!candidates.length ? (
          <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-10">
            <span className="border border-line/60 bg-void/90 px-3 py-1.5 text-[11.5px] text-muted">
              No valid candidates found.
            </span>
          </div>
        ) : null}
      </div>

      {run.media_kind === "video" && run.video_meta ? (
        <div className="border-t border-line/60">
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[10px] uppercase tracking-[0.12em] text-muted/70">
              Sampled frames · {run.video_meta.observations.length} of {run.video_meta.frame_count} ·{" "}
              {run.video_meta.fps.toFixed(1)} fps
            </span>
            {observation ? (
              <span className="mono text-[9.5px] text-muted/60">
                {(observation.timestamp_ms / 1000).toFixed(2)} s / {run.video_meta.duration_s.toFixed(2)} s
              </span>
            ) : null}
          </div>
          <div className="flex gap-1 overflow-x-auto px-3 pb-2">
            {run.video_meta.observations.map((item) => {
              const thumb = mediaUrl(item.thumbnail);
              return (
                <button
                  key={item.index}
                  onClick={() => onObservation?.(item)}
                  className={cn(
                    "group relative h-[46px] w-[78px] shrink-0 overflow-hidden border bg-void",
                    observation?.index === item.index ? "border-copper" : "border-line/50 hover:border-line",
                  )}
                  aria-label={`Frame ${item.frame_index}`}
                >
                  {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover opacity-70" /> : null}
                  <span className="mono absolute bottom-0 left-0 right-0 bg-void/80 px-1 text-[8.5px] text-muted">
                    {item.frame_index}
                  </span>
                  <span
                    className={cn(
                      "absolute right-1 top-1 h-1.5 w-1.5 rounded-full",
                      item.status === "COMPLETED" ? "bg-healthy" : item.status === "NO_CANDIDATES" ? "bg-unknown" : "bg-warning",
                    )}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="sr-only" aria-live="polite">
        {selectedId ? `Candidate ${selectedId} selected` : ""}
      </div>
      <span className="hidden">{fullscreen ? "fullscreen" : ""}</span>
    </div>
  );
}

function ViewerToggle({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-6 items-center gap-1 border px-1.5 text-[10px] transition-colors",
        active ? "border-line bg-elevated/70 text-mineral" : "border-transparent text-muted/60 hover:text-muted",
      )}
    >
      {children}
    </button>
  );
}

function ViewerIcon({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="inline-flex h-6 w-6 items-center justify-center text-muted transition-colors hover:bg-elevated/60 hover:text-mineral"
    >
      {children}
    </button>
  );
}

