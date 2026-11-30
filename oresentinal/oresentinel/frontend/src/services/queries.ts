import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { FiltersInput } from "./api";

export const qk = {
  meta: ["meta"] as const,
  me: ["me"] as const,
  equipment: ["equipment"] as const,
  sources: ["sources"] as const,
  calibration: ["calibration"] as const,
  runs: (params: Record<string, unknown>) => ["runs", params] as const,
  run: (id: string) => ["run", id] as const,
  overview: (params: FiltersInput) => ["overview", params] as const,
  assessments: (params: Record<string, unknown>) => ["assessments", params] as const,
  incidents: (params: Record<string, unknown>) => ["incidents", params] as const,
  incident: (code: string) => ["incident", code] as const,
  health: ["health"] as const,
  notifications: ["notifications"] as const,
  cpis: (env: string, days: number, equipmentId: number | null) => ["cpis", env, days, equipmentId] as const,
  performance: (includeDemo: boolean) => ["performance", includeDemo] as const,
  downtime: (days: number, equipmentId: number | null) => ["downtime", days, equipmentId] as const,
  comparison: (days: number, equipmentId: number | null) => ["comparison", days, equipmentId] as const,
  alertTimeline: (days: number, equipmentId: number | null) => ["alertTimeline", days, equipmentId] as const,
  evaluations: ["evaluations"] as const,
  datasets: ["datasets"] as const,
  settings: ["settings"] as const,
  audit: ["audit"] as const,
  conversations: ["conversations"] as const,
  conversation: (id: string) => ["conversation", id] as const,
  suggestions: ["copilot", "suggestions"] as const,
};

export function useMeta() {
  return useQuery({ queryKey: qk.meta, queryFn: api.meta, staleTime: 60_000 });
}
export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: api.me, retry: false, staleTime: 30_000 });
}
export function useEquipment() {
  return useQuery({ queryKey: qk.equipment, queryFn: api.equipment, staleTime: 60_000 });
}
export function useCalibration() {
  return useQuery({ queryKey: qk.calibration, queryFn: api.calibration, staleTime: 60_000 });
}
export function useSources() {
  return useQuery({ queryKey: qk.sources, queryFn: api.sources, staleTime: 120_000 });
}
export function useRuns(params: Record<string, unknown>) {
  return useQuery({
    queryKey: qk.runs(params),
    queryFn: () =>
      api.runs({
        days: Number(params.days ?? 30),
        equipmentId: (params.equipmentId as number | null) ?? undefined,
        status: params.status as string | undefined,
        origin: params.origin as string | undefined,
        mediaKind: params.mediaKind as string | undefined,
        onDate: params.onDate as string | undefined,
        page: Number(params.page ?? 1),
        pageSize: Number(params.pageSize ?? 20),
      }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}
export function useRun(id: string | null) {
  return useQuery({
    queryKey: qk.run(id ?? ""),
    queryFn: () => api.run(id as string),
    enabled: Boolean(id),
  });
}
export function useOverview(params: FiltersInput) {
  return useQuery({
    queryKey: qk.overview(params),
    queryFn: () => api.overview(params),
    staleTime: 20_000,
  });
}
export function useAssessments(params: Record<string, unknown>) {
  return useQuery({
    queryKey: qk.assessments(params),
    queryFn: () =>
      api.assessments({
        days: Number(params.days ?? 30),
        equipmentId: (params.equipmentId as number | null) ?? undefined,
        classification: params.classification as string | undefined,
        limit: Number(params.limit ?? 40),
      }),
    staleTime: 15_000,
  });
}
export function useIncidents(params: Record<string, unknown>) {
  return useQuery({
    queryKey: qk.incidents(params),
    queryFn: () =>
      api.incidents({
        q: params.q as string | undefined,
        equipment_id: (params.equipmentId as number | null) ?? undefined,
        risk: params.risk as string | undefined,
        status: params.status as string | undefined,
        origin: params.origin as string | undefined,
        date_from: params.dateFrom as string | undefined,
        date_to: params.dateTo as string | undefined,
        sort: params.sort as string | undefined,
        page: Number(params.page ?? 1),
        page_size: Number(params.pageSize ?? 12),
      }),
    placeholderData: keepPreviousData,
  });
}
export function useIncident(code: string | null) {
  return useQuery({
    queryKey: qk.incident(code ?? ""),
    queryFn: () => api.incident(code as string),
    enabled: Boolean(code),
  });
}
export function useHealth(enabled = true) {
  return useQuery({ queryKey: qk.health, queryFn: api.health, enabled, refetchInterval: 60_000 });
}
export function useNotifications() {
  return useQuery({ queryKey: qk.notifications, queryFn: api.notifications, refetchInterval: 90_000 });
}
export function useCpis(environment: "DEMO" | "MEASURED", days: number, equipmentId: number | null) {
  return useQuery({
    queryKey: qk.cpis(environment, days, equipmentId),
    queryFn: () => api.cpis(environment, days, equipmentId),
    staleTime: 30_000,
  });
}
export function usePerformance(includeDemo: boolean) {
  return useQuery({
    queryKey: qk.performance(includeDemo),
    queryFn: () => api.performance(includeDemo),
    staleTime: 30_000,
  });
}
export function useDowntime(days: number, equipmentId: number | null) {
  return useQuery({ queryKey: qk.downtime(days, equipmentId), queryFn: () => api.downtime(days, equipmentId) });
}
export function useDowntimeComparison(days: number, equipmentId: number | null) {
  return useQuery({
    queryKey: qk.comparison(days, equipmentId),
    queryFn: () => api.downtimeComparison(days, equipmentId),
  });
}
export function useAlertTimeline(days: number, equipmentId: number | null) {
  return useQuery({
    queryKey: qk.alertTimeline(days, equipmentId),
    queryFn: () => api.alertTimeline(days, equipmentId),
  });
}
export function useEvaluations() {
  return useQuery({ queryKey: qk.evaluations, queryFn: api.evaluations });
}
export function useDatasets() {
  return useQuery({ queryKey: qk.datasets, queryFn: api.datasets });
}
export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: api.settings });
}
export function useAudit() {
  return useQuery({ queryKey: qk.audit, queryFn: () => api.audit(60) });
}
export function useConversations() {
  return useQuery({ queryKey: qk.conversations, queryFn: api.conversations });
}
export function useConversation(id: string | null) {
  return useQuery({
    queryKey: qk.conversation(id ?? ""),
    queryFn: () => api.conversation(id as string),
    enabled: Boolean(id),
  });
}
export function useSuggestions() {
  return useQuery({ queryKey: qk.suggestions, queryFn: api.copilotSuggestions });
}

export function useInvalidate() {
  const client = useQueryClient();
  return (keys: string[]) =>
    Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [key] })));
}

export function useTransitionIncident() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      code,
      ...body
    }: {
      code: string;
      to_status: string;
      note?: string;
      downtime_minutes?: number | null;
      intervention?: string;
    }) => api.transition(code, body),
    onSuccess: (_data, variables) => {
      client.invalidateQueries({ queryKey: qk.incident(variables.code) });
      client.invalidateQueries({ queryKey: ["incidents"] });
      client.invalidateQueries({ queryKey: ["overview"] });
      client.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}
