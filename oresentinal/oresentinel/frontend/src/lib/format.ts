import type { AlertState, DataOrigin, IncidentStatus, MeasurementStatus, RiskClass } from "../services/types";

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatValue(value: number | null | undefined, unit: string | null = null, digits = 0): string {
  if (value === null || value === undefined) return "Unavailable";
  return `${formatNumber(value, digits)}${unit ? ` ${unit}` : ""}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.endsWith("Z") ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.endsWith("Z") ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function relativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.endsWith("Z") ? value : `${value}Z`);
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 36) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return `${days} d ago`;
  return formatDate(value);
}

export const RISK_LABEL: Record<RiskClass, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  INSUFFICIENT_DATA: "Insufficient data",
};

export const RISK_TONE: Record<RiskClass, "healthy" | "warning" | "critical" | "unknown"> = {
  LOW: "healthy",
  MEDIUM: "warning",
  HIGH: "critical",
  INSUFFICIENT_DATA: "unknown",
};

export const INCIDENT_LABEL: Record<IncidentStatus, string> = {
  DETECTED: "Detected",
  ALERTED: "Alerted",
  ACKNOWLEDGED: "Acknowledged",
  UNDER_REVIEW: "Under review",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const ALERT_LABEL: Record<AlertState, string> = {
  CREATED: "Created",
  QUEUED: "Queued",
  SIMULATED: "Simulated",
  DELIVERY_UNVERIFIED: "Delivery unverified",
  DELIVERED: "Delivered",
  FAILED: "Failed",
  ACKNOWLEDGED: "Acknowledged",
};

export function alertTone(state: AlertState): "critical" | "warning" | "healthy" | "info" | "unknown" {
  switch (state) {
    case "DELIVERED":
    case "ACKNOWLEDGED":
      return "healthy";
    case "FAILED":
      return "critical";
    case "QUEUED":
    case "CREATED":
      return "warning";
    case "SIMULATED":
      return "info";
    default:
      return "unknown";
  }
}

export const ORIGIN_LABEL: Record<DataOrigin, string> = {
  MEASURED: "Measured",
  OPERATOR_RECORDED: "Operator recorded",
  IMPORTED: "Imported",
  ESTIMATED: "Estimated",
  SIMULATED: "Simulated",
  DEMO: "Demo",
  UNKNOWN: "Unknown",
};

export function originTone(origin: DataOrigin): "healthy" | "info" | "warning" | "unknown" {
  if (origin === "MEASURED") return "healthy";
  if (origin === "DEMO" || origin === "SIMULATED") return "info";
  if (origin === "ESTIMATED" || origin === "UNKNOWN") return "warning";
  return "unknown";
}

export const MEASUREMENT_LABEL: Record<MeasurementStatus, string> = {
  PIXEL_ONLY: "Pixel measurement only",
  PHYSICAL_VERIFIED: "Physical size (verified calibration)",
  PHYSICAL_UNVERIFIED: "Physical size (unverified calibration)",
  SIMULATED: "Simulated size",
  UNAVAILABLE: "Measurement unavailable",
};

export function toneClass(tone: "critical" | "warning" | "healthy" | "info" | "unknown" | "copper" | "neutral"): string {
  switch (tone) {
    case "critical":
      return "text-critical";
    case "warning":
      return "text-warning";
    case "healthy":
      return "text-healthy";
    case "info":
      return "text-info";
    case "copper":
      return "text-copper";
    case "unknown":
      return "text-unknown";
    default:
      return "text-muted";
  }
}

export function numberOrDash(value: number | null | undefined, unit = "", digits = 0): string {
  if (value === null || value === undefined) return "—";
  return `${formatNumber(value, digits)}${unit ? ` ${unit}` : ""}`;
}

export function pctOrDash(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value.toFixed(1)}%`;
}

export function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 60) return `${seconds.toFixed(0)} s`;
  if (seconds < 3600) return `${(seconds / 60).toFixed(1)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}
