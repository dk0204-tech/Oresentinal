import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../ui/cn";

const AXIS = "#5d666b";
const GRID = "rgba(238,231,221,0.07)";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(Math.max(220, entry.contentRect.width));
    });
    observer.observe(node);
    setWidth(Math.max(220, node.clientWidth));
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  area?: boolean;
}

export interface ChartRow {
  label: string;
  [key: string]: number | string;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  const step = normalized <= 1.2 ? 1.2 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function LineChart({
  rows,
  series,
  height = 190,
  yUnit = "",
  formatY,
  ariaLabel,
  onPointClick,
  emptyLabel = "No records in this window.",
  xTickEvery,
}: {
  rows: ChartRow[];
  series: SeriesDef[];
  height?: number;
  yUnit?: string;
  formatY?: (value: number) => string;
  ariaLabel: string;
  onPointClick?: (row: ChartRow, index: number) => void;
  emptyLabel?: string;
  xTickEvery?: number;
}) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 12, bottom: 24, left: 40 };
  const innerW = Math.max(40, width - pad.left - pad.right);
  const innerH = Math.max(40, height - pad.top - pad.bottom);

  const maxValue = useMemo(() => {
    let max = 0;
    rows.forEach((row) =>
      series.forEach((def) => {
        const value = Number(row[def.key] ?? 0);
        if (Number.isFinite(value)) max = Math.max(max, value);
      }),
    );
    return niceMax(max);
  }, [rows, series]);

  const x = (index: number) =>
    pad.left + (rows.length <= 1 ? innerW / 2 : (index / (rows.length - 1)) * innerW);
  const y = (value: number) => pad.top + innerH - (Math.max(0, value) / maxValue) * innerH;

  const tickCount = 3;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, index) => (maxValue / tickCount) * index);
  const tickEvery = xTickEvery ?? Math.max(1, Math.ceil(rows.length / 6));

  const summary = rows.length
    ? `${ariaLabel}. ${rows.length} points. ` +
      series
        .map((def) => {
          const total = rows.reduce((sum, row) => sum + Number(row[def.key] ?? 0), 0);
          return `${def.label} total ${formatY ? formatY(total) : total}`;
        })
        .join("; ")
    : ariaLabel;

  if (!rows.length) {
    return (
      <div ref={ref} className="flex items-center justify-center border border-dashed border-line/50 text-[11.5px] text-muted" style={{ height }}>
        {emptyLabel}
      </div>
    );
  }

  return (
    <figure ref={ref} className="relative m-0" role="group" aria-label={ariaLabel}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={summary}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const relative = event.clientX - bounds.left - pad.left;
          const index = Math.round((relative / innerW) * Math.max(1, rows.length - 1));
          setHover(Math.min(rows.length - 1, Math.max(0, index)));
        }}
        onClick={() => {
          if (hover !== null) onPointClick?.(rows[hover], hover);
        }}
        className={onPointClick ? "cursor-crosshair" : undefined}
      >
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={pad.left + innerW} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth={1} />
            <text x={pad.left - 7} y={y(tick) + 3} textAnchor="end" fill={AXIS} fontSize={9.5} fontFamily="Plex Mono, monospace">
              {formatY ? formatY(tick) : Math.round(tick)}
            </text>
          </g>
        ))}
        {rows.map((row, index) =>
          index % tickEvery === 0 || index === rows.length - 1 ? (
            <text
              key={`x-${index}`}
              x={x(index)}
              y={height - 6}
              textAnchor={index === 0 ? "start" : index === rows.length - 1 ? "end" : "middle"}
              fill={AXIS}
              fontSize={9.5}
              fontFamily="Plex Mono, monospace"
            >
              {row.label}
            </text>
          ) : null,
        )}
        {series.map((def) => {
          const points = rows.map((row, index) => `${x(index)},${y(Number(row[def.key] ?? 0))}`).join(" ");
          const areaPoints = `${pad.left},${y(0)} ${points} ${x(rows.length - 1)},${y(0)}`;
          return (
            <g key={def.key}>
              {def.area ? <polygon points={areaPoints} fill={def.color} opacity={0.1} /> : null}
              <polyline
                points={points}
                fill="none"
                stroke={def.color}
                strokeWidth={1.6}
                strokeDasharray={def.dashed ? "4 3" : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          );
        })}
        {hover !== null ? (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="rgba(238,231,221,0.35)"
              strokeDasharray="2 3"
            />
            {series.map((def) => (
              <circle
                key={def.key}
                cx={x(hover)}
                cy={y(Number(rows[hover][def.key] ?? 0))}
                r={2.6}
                fill="#0c0b0a"
                stroke={def.color}
                strokeWidth={1.6}
              />
            ))}
          </g>
        ) : null}
      </svg>
      <figcaption className="sr-only">{summary}</figcaption>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        {series.map((def) => (
          <span key={def.key} className="inline-flex items-center gap-1.5 text-[10.5px] text-muted">
            <span className="h-[2px] w-3" style={{ background: def.color }} aria-hidden />
            {def.label}
          </span>
        ))}
        {yUnit ? <span className="ml-auto text-[10px] text-muted/60">{yUnit}</span> : null}
      </div>
      {hover !== null ? (
        <div
          className="pointer-events-none absolute z-10 border border-line bg-obsidian/95 px-2.5 py-2 shadow-lg"
          style={{
            left: Math.min(Math.max(8, x(hover) - 60), Math.max(8, width - 150)),
            top: 4,
          }}
        >
          <div className="mb-1 text-[10px] uppercase tracking-[0.1em] text-muted">{rows[hover].label}</div>
          {series.map((def) => (
            <div key={def.key} className="flex items-center justify-between gap-3 text-[10.5px]">
              <span className="text-muted">{def.label}</span>
              <span className="numeric text-mineral">{Number(rows[hover][def.key] ?? 0)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </figure>
  );
}

export function BarChart({
  data,
  height = 190,
  ariaLabel,
  color = "#d28c5b",
  unit = "",
  onBarClick,
  horizontal,
}: {
  data: { label: string; value: number; tone?: string }[];
  height?: number;
  ariaLabel: string;
  color?: string;
  unit?: string;
  onBarClick?: (item: { label: string; value: number }) => void;
  horizontal?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...data.map((item) => item.value)));

  if (!data.length) {
    return (
      <div className="flex items-center justify-center border border-dashed border-line/50 py-10 text-[11.5px] text-muted">
        No records to compare.
      </div>
    );
  }

  if (horizontal) {
    return (
      <div role="img" aria-label={`${ariaLabel}. ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`}>
        <div className="space-y-2.5">
          {data.map((item, index) => (
            <button
              key={item.label}
              onClick={() => onBarClick?.(item)}
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
              className="group flex w-full items-center gap-3 text-left"
            >
              <span className="w-[92px] shrink-0 truncate text-[11px] text-muted group-hover:text-mineral">{item.label}</span>
              <span className="relative h-[7px] flex-1 overflow-hidden bg-elevated/60">
                <span
                  className="absolute inset-y-0 left-0 transition-[width] duration-500"
                  style={{ width: `${(item.value / max) * 100}%`, background: item.tone ?? color }}
                />
              </span>
              <span className={cn("numeric w-10 text-right text-[11px]", hover === index ? "text-mineral" : "text-muted")}>
                {item.value}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <figure className="m-0" role="img" aria-label={`${ariaLabel}. ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`}>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((item, index) => (
          <button
            key={`${item.label}-${index}`}
            className="group relative flex h-full flex-1 flex-col justify-end"
            onMouseEnter={() => setHover(index)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onBarClick?.(item)}
            title={`${item.label}: ${item.value}${unit}`}
          >
            <span
              className="w-full transition-[height] duration-500"
              style={{
                height: `${Math.max(2, (item.value / max) * 100)}%`,
                background: item.tone ?? color,
                opacity: hover === null || hover === index ? 1 : 0.55,
              }}
            />
            {hover === index ? (
              <span className="absolute -top-6 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap border border-line bg-obsidian px-1.5 py-0.5 text-[10px] numeric text-mineral">
                {item.value}
                {unit}
              </span>
            ) : null}
            <span className="mt-1.5 block truncate text-center text-[9.5px] text-muted">{item.label}</span>
          </button>
        ))}
      </div>
    </figure>
  );
}

export function RiskBar({
  distribution,
  onSelect,
  showLegend = true,
}: {
  distribution: { classification: string; count: number }[];
  onSelect?: (classification: string) => void;
  showLegend?: boolean;
}) {
  const total = distribution.reduce((sum, item) => sum + item.count, 0);
  const colors: Record<string, string> = {
    LOW: "#48b88b",
    MEDIUM: "#e8b34b",
    HIGH: "#ef5350",
    INSUFFICIENT_DATA: "#899096",
  };
  const labels: Record<string, string> = {
    LOW: "Low",
    MEDIUM: "Medium",
    HIGH: "High",
    INSUFFICIENT_DATA: "Insufficient data",
  };
  if (!total) {
    return <p className="py-3 text-[11.5px] text-muted">No assessments in this window.</p>;
  }
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden bg-elevated/50" role="img" aria-label={`Risk distribution: ${distribution.map((d) => `${labels[d.classification] ?? d.classification} ${d.count}`).join(", ")}`}>
        {distribution.map((item) =>
          item.count ? (
            <button
              key={item.classification}
              onClick={() => onSelect?.(item.classification)}
              className="h-full transition-opacity hover:opacity-80"
              style={{ width: `${(item.count / total) * 100}%`, background: colors[item.classification] ?? "#899096" }}
              aria-label={`${labels[item.classification] ?? item.classification}: ${item.count}`}
            />
          ) : null,
        )}
      </div>
      {showLegend ? (
        <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
          {distribution.map((item) => (
            <button
              key={item.classification}
              onClick={() => onSelect?.(item.classification)}
              className="flex items-center justify-between gap-2 text-left text-[10.5px] text-muted transition-colors hover:text-mineral"
            >
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5" style={{ background: colors[item.classification] ?? "#899096" }} aria-hidden />
                {labels[item.classification] ?? item.classification}
              </span>
              <span className="numeric">{item.count}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}


export function Gauge({
  value,
  label,
  coverage,
  size = 132,
}: {
  value: number | null;
  label: string;
  coverage?: number;
  size?: number;
}) {
  const radius = size / 2 - 8;
  const circumference = Math.PI * radius;
  const filled = value === null ? 0 : Math.min(1, Math.max(0, value)) * circumference;
  return (
    <div className="flex flex-col items-start" role="img" aria-label={`${label}: ${value === null ? "unavailable" : `${Math.round(value * 100)} percent`}`}>
      <svg width={size} height={size / 2 + 14} viewBox={`0 0 ${size} ${size / 2 + 14}`}>
        <path
          d={`M 8 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 8} ${size / 2}`}
          fill="none"
          stroke="#2a3134"
          strokeWidth={6}
          strokeLinecap="round"
        />
        <path
          d={`M 8 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 8} ${size / 2}`}
          fill="none"
          stroke={value === null ? "#899096" : "#d28c5b"}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className="transition-[stroke-dasharray] duration-700"
        />
        <text x={8} y={size / 2 + 6} fill="#5d666b" fontSize={8.5} fontFamily="Plex Mono, monospace">
          0
        </text>
        <text x={size - 8} y={size / 2 + 6} textAnchor="end" fill="#5d666b" fontSize={8.5} fontFamily="Plex Mono, monospace">
          100
        </text>
      </svg>
      <div className="-mt-2 flex items-baseline gap-1.5">
        <span className="numeric text-[26px] font-light leading-none text-mineral">
          {value === null ? "—" : Math.round(value * 100)}
        </span>
        <span className="text-[10.5px] text-muted">/ 100</span>
      </div>
      {coverage !== undefined ? (
        <span className="mt-1 text-[10px] uppercase tracking-[0.1em] text-muted/70">
          {Math.round(coverage * 100)}% evidence coverage
        </span>
      ) : null}
    </div>
  );
}
