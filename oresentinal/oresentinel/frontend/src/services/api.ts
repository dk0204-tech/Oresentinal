import type {
  AlertRecord,
  Assessment,
  CalibrationProfile,
  CopilotConversation,
  CopilotMessage,
  Cpis,
  DetectionRun,
  DowntimeSummary,
  Equipment,
  EvaluationDatasetSummary,
  IncidentDetail,
  IncidentList,
  MaterialSource,
  Meta,
  NotificationItem,
  Overview,
  Performance,
  RiskAssessmentRow,
  SettingsPayload,
  SystemHealth,
  User,
} from "./types";

const BASE = "/api/v1";

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: {
      ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init.headers ?? {}),
    },
    ...init,
  });
  if (!response.ok) {
    let payload: { error?: { code: string; message: string; details?: Record<string, unknown> } } = {};
    try {
      payload = await response.json();
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(
      response.status,
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `Request failed (${response.status}).`,
      payload.error?.details ?? {},
    );
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return (await response.text()) as unknown as T;
  }
  return (await response.json()) as T;
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export interface FiltersInput {
  days?: number;
  includeDemo?: boolean;
  equipmentId?: number | null;
}

export const api = {
  meta: () => request<Meta>("/meta"),
  me: () => request<{ user: User }>("/auth/me"),
  login: (email: string, password: string) =>
    request<{ user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  users: () => request<{ users: (User & { is_active: boolean; last_login_at: string | null })[] }>("/auth/users"),

  equipment: () => request<{ equipment: Equipment[] }>("/equipment"),
  updateEquipment: (id: number, body: Record<string, unknown>) =>
    request<{ equipment: Equipment }>(`/equipment/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  sources: () => request<{ sources: MaterialSource[] }>("/sources"),
  calibration: () => request<{ profiles: CalibrationProfile[] }>("/calibration"),
  createCalibration: (body: Record<string, unknown>) =>
    request<{ profile: CalibrationProfile }>("/calibration", { method: "POST", body: JSON.stringify(body) }),

  analyzeImage: (form: FormData) =>
    request<{ run: DetectionRun }>("/detection/analyze", { method: "POST", body: form }),
  analyzeVideo: (form: FormData) =>
    request<{ run: DetectionRun }>("/detection/video", { method: "POST", body: form }),
  runs: (
    filters: FiltersInput & {
      status?: string;
      origin?: string;
      mediaKind?: string;
      onDate?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ) =>
    request<{
      runs: DetectionRun[];
      page: number;
      page_size: number;
      total: number;
      pages: number;
      window_days: number;
    }>(
      `/detection/runs${query({
        equipment_id: filters.equipmentId ?? undefined,
        days: filters.days,
        status: filters.status,
        origin: filters.origin,
        media_kind: filters.mediaKind,
        on_date: filters.onDate,
        page: filters.page,
        page_size: filters.pageSize,
      })}`,
    ),
  run: (id: string) => request<{ run: DetectionRun }>(`/detection/runs/${id}`),
  detectionSummary: (days = 30) =>
    request<{
      total: number;
      by_status: Record<string, number>;
      by_equipment: { equipment: string; count: number }[];
      median_processing_ms: number | null;
      demo_runs: number;
      measured_runs: number;
    }>(`/detection/summary?days=${days}`),

  assessments: (filters: FiltersInput & { classification?: string; limit?: number } = {}) =>
    request<{ assessments: RiskAssessmentRow[]; count: number }>(
      `/risk/assessments${query({
        equipment_id: filters.equipmentId ?? undefined,
        classification: filters.classification,
        days: filters.days,
        limit: filters.limit,
      })}`,
    ),
  candidate: (id: number) =>
    request<{ candidate: DetectionRun["candidates"] extends (infer C)[] | undefined ? C : never; equipment: Equipment }>(
      `/risk/candidates/${id}`,
    ),
  simulate: (body: { equipment_id: number; size_mm: number; uncertainty_mm: number }) =>
    request<{ assessment: Assessment; equipment: Equipment; hypothetical: boolean; notice: string }>("/risk/simulate", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  incidents: (params: Record<string, string | number | undefined> = {}) =>
    request<IncidentList>(`/incidents${query(params)}`),
  incident: (code: string) => request<{ incident: IncidentDetail }>(`/incidents/${code}`),
  createIncident: (body: { candidate_id: number; equipment_id: number; title: string; summary?: string }) =>
    request<{ incident: IncidentDetail }>("/incidents", { method: "POST", body: JSON.stringify(body) }),
  transition: (
    code: string,
    body: { to_status: string; note?: string; downtime_minutes?: number | null; intervention?: string },
  ) => request<{ incident: IncidentDetail }>(`/incidents/${code}/transition`, { method: "POST", body: JSON.stringify(body) }),
  incidentNote: (code: string, note: string) =>
    request<{ incident: IncidentDetail }>(`/incidents/${code}/notes`, { method: "POST", body: JSON.stringify({ note }) }),
  incidentOutcome: (code: string, body: Record<string, unknown>) =>
    request<{ incident: IncidentDetail }>(`/incidents/${code}/outcomes`, { method: "POST", body: JSON.stringify(body) }),

  alerts: (params: { state?: string; days?: number } = {}) =>
    request<{ alerts: AlertRecord[]; note: string }>(`/alerts${query(params)}`),
  acknowledgeAlert: (id: number) =>
    request<{ alert: AlertRecord }>(`/alerts/${id}/acknowledge`, { method: "POST" }),
  dispatchAlerts: () => request<{ result: Record<string, number> }>("/alerts/dispatch", { method: "POST" }),

  overview: (filters: FiltersInput = {}) =>
    request<Overview>(
      `/analytics/overview${query({
        equipment_id: filters.equipmentId ?? undefined,
        days: filters.days,
        include_demo: filters.includeDemo,
      })}`,
    ),
  equipmentAnalytics: (days = 30, includeDemo = true) =>
    request<{ equipment: Overview["equipment"]; window_days: number }>(
      `/analytics/equipment${query({ days, include_demo: includeDemo })}`,
    ),
  alertTimeline: (days = 30, equipmentId?: number | null) =>
    request<{
      series: { date: string; created: number; delivered: number; failed: number; unverified: number }[];
      metric: Overview["metrics"][string];
      states: Record<string, number>;
    }>(`/analytics/alerts${query({ days, equipment_id: equipmentId ?? undefined })}`),
  downtime: (days = 90, equipmentId?: number | null) =>
    request<DowntimeSummary>(`/analytics/downtime${query({ days, equipment_id: equipmentId ?? undefined })}`),
  downtimeComparison: (periodDays = 30, equipmentId?: number | null) =>
    request<{
      period_days: number;
      current: { hours: number; records: number; from: string };
      previous: { hours: number; records: number; from: string };
      difference_hours: number;
      percent_change: number | null;
      available: boolean;
      notes: string[];
    }>(`/analytics/downtime-comparison${query({ period_days: periodDays, equipment_id: equipmentId ?? undefined })}`),
  performance: (includeDemo = true) => request<Performance>(`/analytics/performance?include_demo=${includeDemo}`),
  cpis: (environment: "DEMO" | "MEASURED", days = 90, equipmentId?: number | null) =>
    request<Cpis>(`/analytics/cpis${query({ environment, days, equipment_id: equipmentId ?? undefined })}`),
  provenance: (days = 90) => request<Record<string, unknown>>(`/analytics/provenance?days=${days}`),
  scenario: (body: Record<string, number>) =>
    request<{
      inputs: Record<string, number>;
      results: Record<string, number | null>;
      currency: string;
      hypothetical: boolean;
      notes: string[];
      data_origin: string;
      verification_status: string;
    }>("/analytics/scenario", { method: "POST", body: JSON.stringify(body) }),
  datasets: () => request<{ datasets: EvaluationDatasetSummary[] }>("/analytics/datasets"),
  evaluations: () => request<{ evaluations: Record<string, unknown>[] }>("/analytics/evaluations"),
  evaluate: (body: { dataset_id: number; iou_threshold: number; calibration_profile_id?: number }) =>
    request<{ evaluation: Record<string, unknown> }>("/analytics/evaluate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  exportAnalyticsUrl: (days: number, includeDemo: boolean) =>
    `${BASE}/analytics/export?days=${days}&include_demo=${includeDemo}`,

  health: () => request<SystemHealth>("/system-health"),
  drainQueue: () => request<{ result: Record<string, number>; health: SystemHealth["queue"] }>("/system-health/queue/drain", { method: "POST" }),

  notifications: () => request<{ notifications: NotificationItem[]; count: number }>("/notifications"),

  settings: () => request<SettingsPayload>("/settings"),
  updateSettings: (body: Record<string, unknown>) =>
    request<{ settings: SettingsPayload["settings"] }>("/settings", { method: "PATCH", body: JSON.stringify(body) }),
  audit: (limit = 50) =>
    request<{
      records: {
        id: number;
        actor_id: number | null;
        action: string;
        entity_type: string;
        entity_id: string | null;
        detail: Record<string, unknown>;
        created_at: string;
      }[];
    }>(`/audit?limit=${limit}`),
  resetDemo: (confirm: string) => request<Record<string, unknown>>("/demo/reset", { method: "POST", body: JSON.stringify({ confirm }) }),

  copilotSuggestions: () =>
    request<{ suggestions: string[]; mode: string; provider_configured: boolean; notice: string }>("/copilot/suggestions"),
  conversations: () => request<{ conversations: CopilotConversation[] }>("/copilot/conversations"),
  conversation: (id: string) =>
    request<{ id: string; title: string; messages: CopilotMessage[] }>(`/copilot/conversations/${id}`),
  createConversation: (title = "New conversation") =>
    request<{ id: string; title: string }>("/copilot/conversations", {
      method: "POST",
      body: JSON.stringify({ title }),
    }),
  deleteConversation: (id: string) =>
    request<{ deleted: boolean }>(`/copilot/conversations/${id}`, { method: "DELETE" }),
};

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `/api/v1/media/${path}`;
}

export interface StreamEvent {
  type: "delta" | "tool" | "sources" | "done" | "error";
  text?: string;
  name?: string;
  status?: string;
  summary?: string;
  sources?: CopilotMessage["sources"];
  message?: string;
  content?: string;
  provider?: string;
  message_id?: number;
  tool_calls?: CopilotMessage["tool_calls"];
}

export async function streamCopilotMessage(
  conversationId: string,
  content: string,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${BASE}/copilot/conversations/${conversationId}/messages`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
    signal,
  });
  if (!response.ok || !response.body) {
    let message = "The assistant could not be reached.";
    try {
      const payload = await response.json();
      message = payload.error?.message ?? message;
    } catch {
      /* ignore */
    }
    throw new ApiError(response.status, "COPILOT_FAILED", message);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.split("\n").find((entry) => entry.startsWith("data: "));
      if (!line) continue;
      try {
        onEvent(JSON.parse(line.slice(6)) as StreamEvent);
      } catch {
        /* ignore malformed frame */
      }
    }
  }
}
