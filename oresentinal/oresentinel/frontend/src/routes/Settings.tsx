import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Database,
  Gauge,
  RefreshCcw,
  Ruler,
  Save,
  ShieldCheck,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import {
  useAudit,
  useCalibration,
  useEquipment,
  useMe,
  useMeta,
  useSettings,
  useSources,
} from "../services/queries";
import { useUi } from "../stores/ui";
import type { QualityTier } from "../stores/ui";
import {
  Badge,
  Button,
  Empty,
  Field,
  InlineStatus,
  KeyValue,
  Panel,
  SectionTitle,
  Select,
  Skeleton,
  Tabs,
  TextInput,
  Textarea,
  Toggle,
  cn,
} from "../components/ui";
import { formatDateTime } from "../lib/format";

function EquipmentSettings() {
  const queryClient = useQueryClient();
  const equipment = useEquipment();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState({ warning: "", max: "", source: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = equipment.data?.equipment.find((item) => item.id === selectedId) ?? equipment.data?.equipment[0];

  useEffect(() => {
    if (!selected) return;
    setForm({
      warning: String(selected.warning_threshold_mm),
      max: String(selected.max_threshold_mm),
      source: selected.threshold_source,
      notes: selected.notes,
    });
    setMessage(null);
    setError(null);
  }, [selected?.id]);

  async function save() {
    if (!selected) return;
    const warning = Number(form.warning);
    const max = Number(form.max);
    if (!Number.isFinite(warning) || !Number.isFinite(max) || warning <= 0 || max <= 0) {
      setError("Both thresholds must be positive numbers.");
      return;
    }
    if (max <= warning) {
      setError("The maximum threshold must be greater than the warning threshold.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.updateEquipment(selected.id, {
        warning_threshold_mm: warning,
        max_threshold_mm: max,
        threshold_source: form.source,
        notes: form.notes,
      });
      await queryClient.invalidateQueries({ queryKey: ["equipment"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      setMessage("Equipment profile updated. Existing assessments keep their original policy results.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The profile could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel className="xl:col-span-4" title="Equipment profiles" bodyClassName="p-0">
        {equipment.isLoading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-10" />
            ))}
          </div>
        ) : (
          <ul className="max-h-[440px] overflow-y-auto">
            {equipment.data?.equipment.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    "w-full border-b border-line/40 px-3 py-2 text-left transition-colors hover:bg-elevated/40",
                    item.id === selected?.id && "bg-elevated/60",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-mineral">{item.code}</span>
                    <Badge tone={item.threshold_verified ? "healthy" : "warning"}>
                      {item.threshold_verified ? "verified" : "demo"}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted">
                    {item.warning_threshold_mm} / {item.max_threshold_mm} mm · {item.stage}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        className="xl:col-span-8"
        title={selected ? `${selected.code} · ${selected.name}` : "Profile"}
        subtitle={selected ? `${selected.location} · ${selected.kind}` : ""}
      >
        {selected ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Warning threshold (mm)"
                htmlFor="threshold-warning"
                hint="Candidates whose uncertainty band reaches this value are escalated for review."
              >
                <TextInput
                  id="threshold-warning"
                  type="number"
                  min={1}
                  value={form.warning}
                  onChange={(event) => setForm({ ...form, warning: event.target.value })}
                />
              </Field>
              <Field
                label="Maximum threshold (mm)"
                htmlFor="threshold-max"
                hint="The conservative band reaching this value is classified high."
              >
                <TextInput
                  id="threshold-max"
                  type="number"
                  min={1}
                  value={form.max}
                  onChange={(event) => setForm({ ...form, max: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Threshold source" htmlFor="threshold-source" hint="Where these values came from. A named document or person is stronger than 'engineering'.">
              <TextInput
                id="threshold-source"
                value={form.source}
                onChange={(event) => setForm({ ...form, source: event.target.value })}
              />
            </Field>
            <Field label="Operating notes" htmlFor="threshold-notes">
              <Textarea
                id="threshold-notes"
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                className="min-h-[70px]"
              />
            </Field>
            {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
            {message ? <InlineStatus tone="healthy">{message}</InlineStatus> : null}
            <div className="flex items-center justify-between gap-2 border-t border-line/50 pt-2">
              <p className="max-w-[52ch] text-[10px] leading-snug text-muted/60">
                Thresholds are read by the single backend policy service. Changing them does not rewrite past
                assessments, which retain their policy version.
              </p>
              <Button variant="primary" onClick={save} loading={busy}>
                <Save size={12} /> Save profile
              </Button>
            </div>
          </div>
        ) : (
          <Skeleton className="h-32" />
        )}
      </Panel>
    </div>
  );
}

function CalibrationSettings() {
  const calibration = useCalibration();
  const sources = useSources();
  const me = useMe();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    code: "",
    name: "",
    method: "reference_object",
    px_per_mm: "",
    width: "1600",
    height: "900",
    uncertainty: "2.5",
    evidence: "",
    stage: "primary",
    source: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.createCalibration({
        code: form.code.trim(),
        name: form.name.trim(),
        method: form.method,
        px_per_mm: Number(form.px_per_mm),
        image_width: Number(form.width),
        image_height: Number(form.height),
        uncertainty_pct: Number(form.uncertainty),
        reference_evidence: form.evidence,
        applicable_stage: form.stage,
        source_id: form.source ? Number(form.source) : null,
        verification_status: "UNVERIFIED",
      });
      setMessage("Calibration profile created as unverified. It applies only to frames of the stated resolution.");
      setForm({ ...form, code: "", name: "", px_per_mm: "", evidence: "" });
      await queryClient.invalidateQueries({ queryKey: ["calibration"] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The profile could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel className="xl:col-span-7" title="Calibration profiles" subtitle="Physical measurement depends on these" bodyClassName="p-0">
        {calibration.isLoading ? (
          <Skeleton className="m-3 h-24" />
        ) : calibration.data?.profiles.length ? (
          <div className="overflow-x-auto">
            <table className="table-dense w-full min-w-[620px] text-left">
              <thead>
                <tr>
                  <th className="px-3 py-1.5">Code</th>
                  <th className="px-2 py-1.5">px/mm</th>
                  <th className="px-2 py-1.5">Resolution</th>
                  <th className="px-2 py-1.5">Uncertainty</th>
                  <th className="px-2 py-1.5">Stage</th>
                  <th className="px-2 py-1.5">Verification</th>
                  <th className="px-2 py-1.5">Active</th>
                </tr>
              </thead>
              <tbody>
                {calibration.data.profiles.map((profile) => (
                  <tr key={profile.id}>
                    <td className="px-3 py-1.5 text-[11px] text-mineral">{profile.code}</td>
                    <td className="numeric px-2 py-1.5">{profile.px_per_mm.toFixed(2)}</td>
                    <td className="numeric px-2 py-1.5 text-[10.5px] text-muted">
                      {profile.image_width}×{profile.image_height}
                    </td>
                    <td className="numeric px-2 py-1.5">{profile.uncertainty_pct.toFixed(1)}%</td>
                    <td className="px-2 py-1.5 text-[10.5px] text-muted">{profile.applicable_stage}</td>
                    <td className="px-2 py-1.5">
                      <Badge tone={profile.verification_status === "VERIFIED" ? "healthy" : "warning"}>
                        {profile.verification_status.toLowerCase()}
                      </Badge>
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-muted">{profile.is_active ? "yes" : "no"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No calibration profiles" compact>
            Every candidate will be reported in pixels until a profile exists.
          </Empty>
        )}
        <div className="border-t border-line/50 px-3 py-2">
          <p className="text-[10px] leading-relaxed text-muted/60">
            A profile is applied only when its source resolution equals the frame's. A 1920×1080 frame against a
            1600×900 profile is refused rather than rescaled silently.
          </p>
        </div>
      </Panel>

      <Panel className="xl:col-span-5" title="Add a calibration profile" subtitle="Stored as unverified unless evidence is checked">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Code" htmlFor="cal-code">
              <TextInput id="cal-code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} placeholder="CAL-CAM-02" />
            </Field>
            <Field label="Name" htmlFor="cal-name">
              <TextInput id="cal-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Primary camera" />
            </Field>
          </div>
          <Field label="Method" htmlFor="cal-method">
            <Select id="cal-method" value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>
              <option value="reference_object">Reference object</option>
              <option value="survey">Survey</option>
              <option value="camera_matrix">Camera matrix</option>
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="px / mm" htmlFor="cal-scale">
              <TextInput id="cal-scale" type="number" step={0.01} value={form.px_per_mm} onChange={(event) => setForm({ ...form, px_per_mm: event.target.value })} />
            </Field>
            <Field label="Width" htmlFor="cal-width">
              <TextInput id="cal-width" type="number" value={form.width} onChange={(event) => setForm({ ...form, width: event.target.value })} />
            </Field>
            <Field label="Height" htmlFor="cal-height">
              <TextInput id="cal-height" type="number" value={form.height} onChange={(event) => setForm({ ...form, height: event.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Uncertainty %" htmlFor="cal-uncertainty">
              <TextInput id="cal-uncertainty" type="number" step={0.1} value={form.uncertainty} onChange={(event) => setForm({ ...form, uncertainty: event.target.value })} />
            </Field>
            <Field label="Stage" htmlFor="cal-stage">
              <Select id="cal-stage" value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value })}>
                <option value="primary">Primary</option>
                <option value="secondary">Secondary</option>
                <option value="tertiary">Tertiary</option>
                <option value="all">All stages</option>
              </Select>
            </Field>
          </div>
          <Field label="Material source" htmlFor="cal-source">
            <Select id="cal-source" value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })}>
              <option value="">Not specified</option>
              {(sources.data?.sources ?? []).map((source) => (
                <option key={source.id} value={source.id}>
                  {source.code} · {source.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference evidence" htmlFor="cal-evidence" hint="How the scale was derived. Be specific; this field is shown with every measurement.">
            <Textarea id="cal-evidence" value={form.evidence} onChange={(event) => setForm({ ...form, evidence: event.target.value })} className="min-h-[60px]" />
          </Field>
          {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
          {message ? <InlineStatus tone="healthy">{message}</InlineStatus> : null}
          <Button
            variant="secondary"
            className="w-full"
            loading={busy}
            disabled={!me.data?.user.permissions.can_configure}
            onClick={create}
          >
            <Ruler size={12} /> Create profile
          </Button>
          {!me.data?.user.permissions.can_configure ? (
            <p className="text-center text-[10px] text-muted/60">Administrator role required.</p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}

function InterfaceSettings() {
  const settings = useSettings();
  const queryClient = useQueryClient();
  const quality = useUi((state) => state.quality);
  const setQuality = useUi((state) => state.setQuality);
  const reduceMotion = useUi((state) => state.reduceMotion);
  const setReduceMotion = useUi((state) => state.setReduceMotion);
  const days = useUi((state) => state.days);
  const setDays = useUi((state) => state.setDays);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function persist(patch: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.updateSettings(patch);
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
      setMessage("Interface defaults saved for this account.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Settings could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel className="xl:col-span-7" title="Interface" subtitle="Stored locally and on your account">
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-[0.14em] text-muted">Graphics quality</div>
            <div className="flex flex-wrap gap-1">
              {(["HIGH", "BALANCED", "LOW", "STATIC"] as QualityTier[]).map((tier) => (
                <button
                  key={tier}
                  onClick={() => {
                    setQuality(tier);
                    persist({ interface_defaults: { graphics_quality: tier } });
                  }}
                  className={cn(
                    "border px-2.5 py-1.5 text-[10.5px] uppercase tracking-[0.08em]",
                    quality === tier ? "border-copper/60 bg-copper/10 text-copper" : "border-line/60 text-muted hover:text-mineral",
                  )}
                >
                  {tier}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-muted/60">
              STATIC disables WebGL entirely; every function remains available.
            </p>
          </div>
          <Toggle
            checked={reduceMotion}
            onChange={(value) => {
              setReduceMotion(value);
              persist({ interface_defaults: { reduce_motion: value } });
            }}
            label="Reduce motion"
            description="Removes camera transitions, particle movement and most animation. The introduction switches to a static composition."
          />
          <Field label="Default analytics window" htmlFor="default-days">
            <Select
              id="default-days"
              value={days}
              onChange={(event) => {
                setDays(Number(event.target.value));
                persist({ analytics_defaults: { default_days: Number(event.target.value) } });
              }}
              className="w-[180px]"
            >
              {[7, 30, 90, 180].map((value) => (
                <option key={value} value={value}>
                  {value} days
                </option>
              ))}
            </Select>
          </Field>
          {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
          {message ? <InlineStatus tone="healthy">{message}</InlineStatus> : null}
          {busy ? <p className="text-[10px] text-muted/60">Saving…</p> : null}
        </div>
      </Panel>

      <Panel className="xl:col-span-5" title="Stored defaults" subtitle="Server-side preferences">
        {settings.data ? (
          <div className="space-y-0.5">
            <KeyValue label="Detector">{settings.data.settings.detection.default_algorithm}</KeyValue>
            <KeyValue label="Overlays on by default">
              {settings.data.settings.detection.show_overlays_by_default ? "yes" : "no"}
            </KeyValue>
            <KeyValue label="Overlay opacity">{settings.data.settings.detection.overlay_opacity}</KeyValue>
            <KeyValue label="Calibration required for incident">
              {settings.data.settings.detection.require_calibration_for_incident ? "yes" : "no"}
            </KeyValue>
            <KeyValue label="Default environment">{settings.data.settings.analytics.default_environment}</KeyValue>
            <KeyValue label="Alert target">{settings.data.settings.analytics.alert_target_seconds} s</KeyValue>
            <KeyValue label="Demo mode">{settings.data.settings.demo_mode ? "enabled" : "disabled"}</KeyValue>
            <div className="mt-2 border-t border-line/50 pt-2">
              <div className="mb-1 text-[9.5px] uppercase tracking-[0.12em] text-muted/60">Integrations</div>
              {Object.entries(settings.data.integrations).map(([name, value]) => (
                <div key={name} className="flex items-center justify-between py-0.5 text-[10.5px]">
                  <span className="text-muted">{name}</span>
                  <Badge tone={value.configured ? "healthy" : "unknown"}>
                    {value.configured ? "configured" : "not configured"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Skeleton className="h-24" />
        )}
      </Panel>
    </div>
  );
}

function DemoAndAudit() {
  const me = useMe();
  const meta = useMeta();
  const audit = useAudit();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = me.data?.user.role === "ADMINISTRATOR";

  const auditRows = useMemo(() => audit.data?.records ?? [], [audit.data]);

  async function reset() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.resetDemo(confirm);
      setMessage("Demo records rebuilt. Measured uploads were left untouched.");
      setConfirm("");
      await queryClient.invalidateQueries();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The reset was refused.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel className="xl:col-span-5" title="Demonstration data" subtitle="Clearly separated from measured uploads">
        <p className="text-[11.5px] leading-relaxed text-muted">
          This build ships with deterministic synthetic records so every screen has evidence to show. They are marked{" "}
          <span className="mono text-info">DEMO</span> everywhere and never mixed into a measured figure.
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="info">Demo environment</Badge>
          <Badge tone="neutral">{meta.data?.version}</Badge>
          <Badge tone="neutral">{meta.data?.equipment_count} equipment profiles</Badge>
        </div>
        <div className="mt-3 border-t border-line/50 pt-2">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <RefreshCcw size={11} /> Rebuild demo records
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted/70">
            Re-runs the seed inside the existing database. Measured uploads and their assessments are kept. Type{" "}
            <span className="mono text-mineral">RESET DEMO DATA</span> to confirm.
          </p>
          <div className="mt-2 flex gap-2">
            <TextInput
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="RESET DEMO DATA"
              aria-label="Confirm demo reset"
              disabled={!isAdmin}
            />
            <Button
              variant="danger"
              loading={busy}
              disabled={!isAdmin || confirm !== "RESET DEMO DATA"}
              onClick={reset}
            >
              Reset
            </Button>
          </div>
          {!isAdmin ? (
            <p className="mt-1.5 text-[10px] text-warning">Administrator role required for this action.</p>
          ) : null}
          {message ? <div className="mt-2"><InlineStatus tone="healthy">{message}</InlineStatus></div> : null}
          {error ? <div className="mt-2"><InlineStatus tone="critical">{error}</InlineStatus></div> : null}
        </div>
        <div className="mt-3 flex items-start gap-2 border border-warning/25 bg-warning/[0.04] px-2.5 py-2 text-[10px] leading-snug text-warning/90">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          Never present these records as plant history. The interface labels them at every level.
        </div>
      </Panel>

      <Panel className="xl:col-span-7" title="Audit trail" subtitle="Recent privileged actions" bodyClassName="p-0">
        {auditRows.length ? (
          <div className="max-h-[420px] overflow-y-auto">
            <table className="table-dense w-full text-left">
              <thead>
                <tr>
                  <th className="px-3 py-1.5">Action</th>
                  <th className="px-2 py-1.5">Entity</th>
                  <th className="px-2 py-1.5">Actor</th>
                  <th className="px-2 py-1.5">When</th>
                </tr>
              </thead>
              <tbody>
                {auditRows.map((record) => (
                  <tr key={record.id}>
                    <td className="px-3 py-1.5 text-[11px] text-mineral/90">{record.action}</td>
                    <td className="mono px-2 py-1.5 text-[10px] text-muted">
                      {record.entity_type}
                      {record.entity_id ? ` · ${record.entity_id}` : ""}
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-muted">{record.actor_id ?? "system"}</td>
                    <td className="px-2 py-1.5 text-[10px] text-muted/60">{formatDateTime(record.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No audit records" compact />
        )}
      </Panel>
    </div>
  );
}

export default function SettingsPage() {
  const [tab, setTab] = useState<"equipment" | "calibration" | "interface" | "demo">("equipment");
  const me = useMe();

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Configuration"
        title="Settings"
        description="Thresholds, calibration and display preferences. All policy changes are recorded against your account."
        action={
          <div className="flex items-center gap-1.5">
            <Badge tone={me.data?.user.role === "ADMINISTRATOR" ? "copper" : "neutral"}>{me.data?.user.role}</Badge>
            <Badge tone="info" dot>
              demo environment
            </Badge>
          </div>
        }
      />

      <div className="mt-4 border-b border-line/60">
        <Tabs
          tabs={[
            { id: "equipment", label: "Equipment" },
            { id: "calibration", label: "Calibration" },
            { id: "interface", label: "Interface" },
            { id: "demo", label: "Demo & audit" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="mt-3">
        {tab === "equipment" ? <EquipmentSettings /> : null}
        {tab === "calibration" ? <CalibrationSettings /> : null}
        {tab === "interface" ? <InterfaceSettings /> : null}
        {tab === "demo" ? <DemoAndAudit /> : null}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <ShieldCheck size={11} /> Roles
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Viewer reads. Analyst uploads, transitions incidents and records outcomes. Administrator configures
            thresholds, calibration and demo data.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <Gauge size={11} /> Policy versions
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Each assessment stores the policy version that produced it. Updating a threshold never rewrites history.
          </p>
        </div>
        <div className="border border-line/60 bg-graphite/50 p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
            <Database size={11} /> Data location
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            SQLite with foreign keys enforced and WAL enabled. Uploaded media stays in the configured local directory.
          </p>
        </div>
      </div>
    </div>
  );
}
