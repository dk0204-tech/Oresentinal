import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, Database, RefreshCw, ServerCog } from "lucide-react";
import { api, ApiError } from "../services/api";
import { useHealth } from "../services/queries";
import { BarChart, LineChart } from "../components/charts/charts";
import {
  Badge,
  Button,
  Empty,
  InlineStatus,
  Panel,
  SectionTitle,
  Skeleton,
  cn,
} from "../components/ui";
import { formatDateTime, relativeTime } from "../lib/format";

const STATUS_TONE: Record<string, "healthy" | "warning" | "critical" | "unknown" | "info"> = {
  HEALTHY: "healthy",
  DEGRADED: "warning",
  OFFLINE: "critical",
  NOT_CONFIGURED: "unknown",
  SIMULATED: "info",
  UNKNOWN: "unknown",
};

export default function SystemHealth() {
  const health = useHealth();
  const queryClient = useQueryClient();
  const [draining, setDraining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function drain() {
    setDraining(true);
    setError(null);
    try {
      await api.drainQueue();
      await queryClient.invalidateQueries({ queryKey: ["health"] });
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The queue could not be drained.");
    } finally {
      setDraining(false);
    }
  }

  const services = health.data?.services ?? [];
  const history = health.data?.history ?? [];
  const hours = Array.from(new Set(history.map((row) => row.hour))).sort();

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Detection performance and reliability"
        title="System health"
        description="What is configured, what is reachable, and what is only simulated. Checks run on request and their outcomes are stored."
        action={
          <div className="flex gap-1.5">
            <Button variant="ghost" onClick={() => health.refetch()} loading={health.isFetching}>
              <RefreshCw size={12} /> Re-check
            </Button>
            <Button variant="secondary" onClick={drain} loading={draining}>
              <Database size={12} /> Drain event queue
            </Button>
          </div>
        }
      />

      {error ? (
        <div className="mt-3">
          <InlineStatus tone="critical">{error}</InlineStatus>
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title="Services"
          subtitle={health.data ? `Checked ${relativeTime(health.data.checked_at)}` : "Checking"}
          action={
            health.data ? (
              <Badge tone={STATUS_TONE[health.data.overall] ?? "unknown"} dot>
                {health.data.overall}
              </Badge>
            ) : null
          }
          bodyClassName="p-0"
        >
          {health.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-12" />
              ))}
            </div>
          ) : services.length ? (
            <ul className="divide-y divide-line/40">
              {services.map((service) => (
                <li key={service.id} className="flex items-start gap-3 px-4 py-2.5">
                  <span
                    className={cn(
                      "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                      service.status === "HEALTHY"
                        ? "bg-healthy"
                        : service.status === "DEGRADED"
                          ? "bg-warning"
                          : service.status === "OFFLINE"
                            ? "bg-critical"
                            : service.status === "SIMULATED"
                              ? "bg-info"
                              : "bg-unknown",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] text-mineral">{service.name}</span>
                      <Badge tone={STATUS_TONE[service.status] ?? "unknown"}>{service.status.replace(/_/g, " ")}</Badge>
                      {service.depth !== undefined ? (
                        <span className="mono text-[9.5px] text-muted/50">depth {service.depth}</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{service.detail}</p>
                    <div className="mono mt-0.5 flex flex-wrap gap-x-3 text-[9px] text-muted/50">
                      <span>{service.kind}</span>
                      <span>source: {service.source}</span>
                      {service.version ? <span>v{service.version}</span> : null}
                      {service.latency_ms !== null ? <span>{service.latency_ms} ms</span> : null}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[9px] uppercase tracking-[0.1em] text-muted/40">
                      {service.configured ? "configured" : "not configured"}
                    </div>
                    <div className="mono text-[9px] text-muted/50">
                      {service.last_check ? formatDateTime(service.last_check) : "not checked"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No health checks reported" icon={<ServerCog size={20} />}>
              The endpoint returned no services.
            </Empty>
          )}
        </Panel>

        <div className="flex flex-col gap-3 xl:col-span-4">
          <Panel title="Event queue" subtitle="Durable SQLite queue">
            {health.data ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["Pending", health.data.queue.pending, "text-warning"],
                    ["Retry", health.data.queue.retry, "text-warning"],
                    ["Sent", health.data.queue.sent, "text-healthy"],
                    ["Dead", health.data.queue.dead, "text-critical"],
                  ].map(([label, value, tone]) => (
                    <div key={String(label)} className="border border-line/50 px-2 py-1.5">
                      <div className="text-[9px] uppercase tracking-[0.1em] text-muted/60">{label}</div>
                      <div className={cn("numeric text-[18px] font-light", String(tone))}>{value as number}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[10px] text-muted/60">
                  <span>Total events</span>
                  <span className="numeric text-muted">{health.data.queue.total}</span>
                </div>
                <p className="mt-2 border-t border-line/50 pt-2 text-[10px] leading-relaxed text-muted/60">
                  Pending events survive a restart. Dead events keep their last failure reason and are never silently
                  discarded.
                </p>
              </>
            ) : (
              <Skeleton className="h-20" />
            )}
          </Panel>

          <Panel title="Environment">
            {health.data ? (
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Database</dt>
                  <dd className="mono text-mineral">{health.data.environment.database_url_kind}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Auto-create schema</dt>
                  <dd className="text-mineral">{health.data.environment.auto_create_schema ? "enabled" : "disabled"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Copilot provider</dt>
                  <dd className="text-mineral">{health.data.environment.copilot_configured ? "configured" : "local summariser"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Last incident</dt>
                  <dd className="text-mineral">{health.data.last_incident_at ? relativeTime(health.data.last_incident_at) : "none"}</dd>
                </div>
              </dl>
            ) : (
              <Skeleton className="h-16" />
            )}
          </Panel>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-7" title="Check history" subtitle="Rolling hourly observations">
          {history.length ? (
            <>
              <LineChart
                ariaLabel="Service check success rate over time"
                rows={hours.map((hour) => {
                  const rows = history.filter((row) => row.hour === hour);
                  const checks = rows.reduce((sum, row) => sum + row.checks, 0);
                  const healthy = rows.reduce((sum, row) => sum + row.healthy, 0);
                  return {
                    label: new Date(hour).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
                    success: checks ? Math.round((healthy / checks) * 100) : 0,
                    checks,
                  };
                })}
                height={180}
                formatY={(value) => `${value}%`}
                series={[{ key: "success", label: "Healthy share", color: "#48b88b", area: true }]}
              />
              <p className="mt-2 text-[10px] leading-relaxed text-muted/60">
                History is stored by the health service, including checks that failed. Missing hours mean no check was
                requested, not that the system was healthy.
              </p>
            </>
          ) : (
            <Empty title="No history yet" compact>
              Open this page again after a check to build a series.
            </Empty>
          )}
        </Panel>

        <Panel className="xl:col-span-5" title="What is simulated" subtitle="Read before trusting a badge">
          <ul className="space-y-1.5 text-[11px] leading-relaxed text-muted">
            <li>· The camera is a stored file, not a live feed.</li>
            <li>· The notification channel is an in-process test receiver; delivery is only claimed when a receipt is stored.</li>
            <li>· No SCADA, PLC or crusher controller connection exists in this build.</li>
            <li>· Health checks probe the application's own database and queue, not plant hardware.</li>
          </ul>
          <div className="mt-2 border-t border-line/50 pt-2">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted/60">
              <Activity size={11} /> Overall status
            </div>
            <p className="mt-1 text-[11px] text-muted">
              A green service here means the application component answered. It is not a safety certification.
            </p>
          </div>
        </Panel>
      </div>

      {health.data ? (
        <div className="mt-3">
          <Panel title="Checks by service" subtitle="Share of successful checks in the last 72 hours">
            <BarChart
              horizontal
              ariaLabel="Success share by service"
              data={Array.from(new Set(history.map((row) => row.service))).map((service) => {
                const rows = history.filter((row) => row.service === service);
                const checks = rows.reduce((sum, row) => sum + row.checks, 0);
                const healthy = rows.reduce((sum, row) => sum + row.healthy, 0);
                return {
                  label: service,
                  value: checks ? Math.round((healthy / checks) * 100) : 0,
                  tone: "#75a9c5",
                };
              })}
              unit="%"
            />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
