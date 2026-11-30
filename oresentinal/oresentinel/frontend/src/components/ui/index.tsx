import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";
import type { DataOrigin, MetricEnvelope } from "../../services/types";
import { ORIGIN_LABEL, originTone } from "../../lib/format";
import { cn } from "./cn";

export { cn };

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-copper/12 text-mineral border-copper/60 hover:bg-copper/20 hover:border-copper/80 shadow-[0_1px_0_rgba(238,231,221,0.06)_inset]",
  secondary: "bg-elevated/60 text-mineral border-line hover:border-[#4a555c] hover:bg-elevated",
  ghost: "border-transparent text-muted hover:text-mineral hover:border-line",
  danger: "bg-critical/10 text-critical border-critical/50 hover:bg-critical/20",
};

const SIZES: Record<Size, string> = {
  sm: "h-7 px-2.5 text-[11px] tracking-[0.02em]",
  md: "h-9 px-3.5 text-[12.5px]",
  lg: "h-11 px-5 text-[13px]",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  children,
  loading,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[2px] border font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {loading ? <span className="h-2 w-2 animate-pulse rounded-full bg-copper" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-transparent text-muted transition-colors hover:border-line hover:bg-elevated/60 hover:text-mineral",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
  flush,
  as: Tag = "section",
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  flush?: boolean;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag
      className={cn(
        "relative flex min-w-0 flex-col border border-line/70 bg-graphite/80",
        "shadow-[0_1px_0_rgba(238,231,221,0.03)_inset]",
        className,
      )}
    >
      {title ? (
        <header className="flex items-start justify-between gap-3 border-b border-line/60 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="truncate text-[11px] font-medium uppercase tracking-[0.16em] text-muted">{title}</h2>
            {subtitle ? <p className="mt-0.5 truncate text-[11.5px] text-muted/70">{subtitle}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-1.5">{action}</div> : null}
        </header>
      ) : null}
      <div className={cn(flush ? "" : "p-4", "min-w-0 flex-1", bodyClassName)}>{children}</div>
    </Tag>
  );
}

export function Badge({
  tone = "neutral",
  children,
  dot,
  className,
  title,
}: {
  tone?: "critical" | "warning" | "healthy" | "info" | "unknown" | "copper" | "neutral";
  children: ReactNode;
  dot?: boolean;
  className?: string;
  title?: string;
}) {
  const tones: Record<string, string> = {
    critical: "border-critical/35 bg-critical/10 text-critical",
    warning: "border-warning/35 bg-warning/10 text-warning",
    healthy: "border-healthy/35 bg-healthy/10 text-healthy",
    info: "border-info/35 bg-info/10 text-info",
    unknown: "border-line bg-elevated/50 text-unknown",
    copper: "border-copper/40 bg-copper/10 text-copper",
    neutral: "border-line bg-elevated/40 text-muted",
  };
  const dots: Record<string, string> = {
    critical: "bg-critical",
    warning: "bg-warning",
    healthy: "bg-healthy",
    info: "bg-info",
    unknown: "bg-unknown",
    copper: "bg-copper",
    neutral: "bg-muted",
  };
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[2px] border px-1.5 py-[2px] text-[10px] font-medium uppercase tracking-[0.1em]",
        tones[tone],
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", dots[tone])} aria-hidden /> : null}
      {children}
    </span>
  );
}

export function OriginBadge({ origin, compact }: { origin: DataOrigin; compact?: boolean }) {
  const tone = originTone(origin);
  return (
    <Badge
      tone={tone}
      title={
        origin === "DEMO"
          ? "Synthetic demonstration record created by the seed script."
          : origin === "MEASURED"
            ? "Computed by the application from a file supplied in this session."
            : "See the data provenance panel for what this origin means."
      }
    >
      {compact ? origin : ORIGIN_LABEL[origin] ?? origin}
    </Badge>
  );
}

export function Empty({
  icon,
  title,
  children,
  action,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "py-6" : "py-12",
      )}
    >
      {icon ? <div className="mb-1 text-line">{icon}</div> : null}
      <p className="text-[13px] font-medium text-mineral/80">{title}</p>
      {children ? <p className="max-w-[42ch] text-[12px] leading-relaxed text-muted">{children}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-muted" role="status">
      <span className="h-3 w-3 animate-spin rounded-full border border-line border-t-copper" aria-hidden />
      {label}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-3 w-full", className)} aria-hidden />;
}

export function Metric({
  label,
  value,
  unit,
  note,
  unavailable,
  onExplain,
  tone,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string | null;
  note?: ReactNode;
  unavailable?: boolean;
  onExplain?: () => void;
  tone?: "critical" | "warning" | "healthy" | "info" | "copper";
  className?: string;
}) {
  const toneText = tone ? `text-${tone}` : "text-mineral";
  return (
    <div className={cn("group relative min-w-0", className)}>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</span>
        {onExplain ? (
          <button
            onClick={onExplain}
            className="text-line opacity-0 transition-opacity hover:text-copper group-hover:opacity-100 focus-visible:opacity-100"
            aria-label={`Explain ${label}`}
          >
            <Info size={11} />
          </button>
        ) : null}
      </div>
      <div className={cn("mt-1 flex items-baseline gap-1.5", unavailable && "opacity-50")}>
        <span className={cn("numeric text-[24px] leading-none font-light tracking-tight", toneText)}>
          {unavailable ? "—" : value}
        </span>
        {unit && !unavailable ? <span className="text-[11px] text-muted">{unit}</span> : null}
      </div>
      {note ? <div className="mt-1 text-[10.5px] leading-snug text-muted/80">{note}</div> : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[10px] uppercase tracking-[0.14em] text-muted">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-critical">{error}</p>
      ) : hint ? (
        <p className="text-[11px] leading-snug text-muted/70">{hint}</p>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full rounded-[2px] border border-line bg-void/60 px-2.5 py-[7px] text-[12.5px] text-mineral placeholder:text-muted/40 transition-colors hover:border-[#465157] focus:border-copper/70 focus:outline-none disabled:opacity-50";

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(inputBase, className)} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(inputBase, "min-h-[80px] resize-y", className)} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cn(inputBase, "cursor-pointer appearance-none pr-7", className)}>
      {children}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3", disabled && "cursor-not-allowed opacity-50")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-[2px] h-4 w-8 shrink-0 rounded-full border transition-colors",
          checked ? "border-copper/70 bg-copper/30" : "border-line bg-elevated",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] h-[10px] w-[10px] rounded-full transition-all",
            checked ? "left-[17px] bg-copper" : "left-[3px] bg-muted",
          )}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[12px] text-mineral">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-snug text-muted">{description}</span> : null}
      </span>
    </label>
  );
}

export function RangeInput({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className="numeric text-[12px] text-mineral">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-line accent-[#d28c5b] [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-copper"
      />
      {hint ? <p className="mt-1 text-[10.5px] text-muted/70">{hint}</p> : null}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1 border-b border-line/60", className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "relative -mb-px border-b px-3.5 py-2 text-[11px] uppercase tracking-[0.1em] transition-colors",
            value === tab.id
              ? "border-copper text-mineral"
              : "border-transparent text-muted hover:text-mineral/80",
          )}
        >
          {tab.label}
          {tab.count !== undefined ? <span className="ml-1.5 text-[10px] text-muted/70">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = 460,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  width?: number;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-void/70 backdrop-blur-[2px]" onClick={onClose} aria-label="Close panel" />
      <div
        ref={ref}
        tabIndex={-1}
        style={{ width }}
        className="relative flex h-full max-w-full flex-col border-l border-line bg-graphite shadow-[-24px_0_60px_rgba(0,0,0,0.5)] outline-none animate-[drawer_260ms_cubic-bezier(0.22,0.61,0.36,1)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-medium tracking-tight text-mineral">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-[11.5px] text-muted">{subtitle}</div> : null}
          </div>
          <IconButton label="Close panel" onClick={onClose}>
            <X size={15} />
          </IconButton>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <footer className="border-t border-line/70 px-5 py-3">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

export function MetricDrawer({
  metric,
  onClose,
  extra,
}: {
  metric: MetricEnvelope | null;
  onClose: () => void;
  extra?: ReactNode;
}) {
  return (
    <Drawer
      open={Boolean(metric)}
      onClose={onClose}
      title={metric?.label ?? "Metric"}
      subtitle={metric ? `${metric.source}` : undefined}
    >
      {metric ? (
        <div className="space-y-5 text-[12.5px] leading-relaxed text-muted">
          <div className="flex items-baseline gap-2">
            <span className="numeric text-[30px] font-light text-mineral">
              {metric.value === null ? "Unavailable" : metric.value.toLocaleString("en-IN")}
            </span>
            {metric.unit && metric.value !== null ? <span className="text-[12px]">{metric.unit}</span> : null}
          </div>
          <div>
            <h3 className="mb-1 text-[10px] uppercase tracking-[0.14em] text-copper/80">Definition</h3>
            <p className="text-mineral/85">{metric.definition}</p>
          </div>
          <div>
            <h3 className="mb-1 text-[10px] uppercase tracking-[0.14em] text-copper/80">Formula</h3>
            <p className="mono border border-line/60 bg-void/50 px-3 py-2 text-[11.5px] text-mineral/80">
              {metric.formula}
            </p>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 border-t border-line/60 pt-4">
            <dt className="text-muted/70">Sample size</dt>
            <dd className="numeric text-mineral/85">{metric.sample_size}</dd>
            <dt className="text-muted/70">Verification</dt>
            <dd className="text-mineral/85">{metric.verification}</dd>
            <dt className="text-muted/70">Source</dt>
            <dd className="text-mineral/85">{metric.source}</dd>
            <dt className="text-muted/70">Limitations</dt>
            <dd className="text-mineral/85">{metric.limitations || "None recorded."}</dd>
          </dl>
          {extra}
          <p className="border-t border-line/60 pt-3 text-[11px] text-muted/60">{metric.disclaimer}</p>
        </div>
      ) : null}
    </Drawer>
  );
}

export function InlineStatus({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "critical" | "healthy";
  children: ReactNode;
}) {
  const tones = {
    info: "border-info/30 bg-info/[0.06] text-info/90",
    warning: "border-warning/30 bg-warning/[0.06] text-warning/90",
    critical: "border-critical/30 bg-critical/[0.06] text-critical/90",
    healthy: "border-healthy/30 bg-healthy/[0.06] text-healthy/90",
  };
  return (
    <div className={cn("rounded-[2px] border px-3 py-2 text-[11.5px] leading-relaxed", tones[tone])} role="status">
      {children}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 text-[10px] uppercase tracking-[0.2em] text-copper/80">{eyebrow}</div>
        ) : null}
        <h1 className="display text-[26px] text-mineral">{title}</h1>
        {description ? <p className="mt-1 max-w-[70ch] text-[12.5px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/40 py-1.5 last:border-0">
      <span className="text-[10.5px] uppercase tracking-[0.1em] text-muted/80">{label}</span>
      <span className="min-w-0 text-right text-[12px] text-mineral/90">{children}</span>
    </div>
  );
}

