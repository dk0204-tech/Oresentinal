export type Role = "VIEWER" | "ANALYST" | "ADMINISTRATOR";
export type RiskClass = "LOW" | "MEDIUM" | "HIGH" | "INSUFFICIENT_DATA";
export type IncidentStatus =
  | "DETECTED"
  | "ALERTED"
  | "ACKNOWLEDGED"
  | "UNDER_REVIEW"
  | "RESOLVED"
  | "CLOSED";
export type AlertState =
  | "CREATED"
  | "QUEUED"
  | "SIMULATED"
  | "DELIVERY_UNVERIFIED"
  | "DELIVERED"
  | "FAILED"
  | "ACKNOWLEDGED";
export type DataOrigin =
  | "MEASURED"
  | "OPERATOR_RECORDED"
  | "IMPORTED"
  | "ESTIMATED"
  | "SIMULATED"
  | "DEMO"
  | "UNKNOWN";
export type VerificationStatus = "VERIFIED" | "UNVERIFIED" | "PARTIAL" | "NOT_APPLICABLE";
export type DetectionStatus =
  | "COMPLETED"
  | "NO_CANDIDATES"
  | "INSUFFICIENT_QUALITY"
  | "FAILED";
export type MeasurementStatus =
  | "PIXEL_ONLY"
  | "PHYSICAL_VERIFIED"
  | "PHYSICAL_UNVERIFIED"
  | "SIMULATED"
  | "UNAVAILABLE";

export interface PermissionSet {
  can_analyze: boolean;
  can_configure: boolean;
}
export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  permissions: PermissionSet;
}

export interface Meta {
  name: string;
  version: string;
  environment: string;
  demo_notice: string;
  copilot: { configured: boolean; model: string | null; mode: "provider" | "local-summarizer" };
  limits: { max_upload_mb: number; max_video_frames: number; session_ttl_hours: number };
  equipment_count: number;
  role: Role;
}

export interface Equipment {
  id: number;
  code: string;
  name: string;
  kind: string;
  stage: string;
  location: string;
  warning_threshold_mm: number;
  max_threshold_mm: number;
  threshold_source: string;
  threshold_verified: boolean;
  nominal_capacity_tph: number | null;
  feed_opening_mm: number | null;
  is_active: boolean;
  notes: string;
  updated_at: string | null;
}

export interface MaterialSource {
  id: number;
  code: string;
  name: string;
  kind: string;
  location: string;
  description: string;
  is_active: boolean;
}

export interface CalibrationProfile {
  id: number;
  code: string;
  name: string;
  source_id: number | null;
  source: MaterialSource | null;
  method: string;
  px_per_mm: number;
  image_width: number;
  image_height: number;
  uncertainty_pct: number;
  reference_evidence: string;
  verification_status: VerificationStatus;
  data_origin: DataOrigin;
  applicable_stage: string;
  notes: string;
  is_active: boolean;
  created_at: string | null;
}

export interface CalibrationCheck {
  usable: boolean;
  status: string;
  reason: string;
  px_per_mm: number | null;
  uncertainty_pct: number | null;
  verified: boolean;
}

export interface Assessment {
  id: number;
  classification: RiskClass;
  base_classification: RiskClass;
  observed_size_mm: number | null;
  observed_size_px: number | null;
  uncertainty_mm: number | null;
  warning_threshold_mm: number;
  max_threshold_mm: number;
  measurement_status: MeasurementStatus;
  boundary_uncertain: boolean;
  rationale: string;
  policy_version: string;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
}

export interface Candidate {
  id: number;
  index: number;
  label: string;
  bbox: { x: number; y: number; w: number; h: number };
  contour?: number[][];
  area_px: number;
  perimeter_px: number;
  equivalent_diameter_px: number;
  major_axis_px: number;
  minor_axis_px: number;
  aspect_ratio: number;
  solidity: number;
  edge_strength: number;
  geometric_quality: number;
  detection_confidence: number | null;
  confidence_source: string;
  width_mm: number | null;
  height_mm: number | null;
  size_mm: number | null;
  uncertainty_mm: number | null;
  measurement_status: MeasurementStatus;
  calibration_profile_id: number | null;
  frame_index: number | null;
  timestamp_ms: number | null;
  track_id: string | null;
  touches_border: boolean;
  assessment: Assessment | null;
}

export interface QualityReport {
  brightness: number;
  contrast: number;
  sharpness: number;
  saturated_fraction: number;
  verdict: "ADEQUATE" | "INSUFFICIENT";
  reasons: string[];
  version: string;
}

export interface VideoObservation {
  index: number;
  frame_index: number;
  timestamp_ms: number;
  status: DetectionStatus;
  candidate_count: number;
  thumbnail: string;
  quality: QualityReport;
}

export interface VideoMeta {
  fps: number;
  frame_count: number;
  duration_s: number;
  observations: VideoObservation[];
  tracks: { track_id: string; first_timestamp_ms: number; appearances: number }[];
}

export interface DetectionRun {
  id: number;
  public_id: string;
  status: DetectionStatus;
  status_reason: string;
  algorithm: string;
  model_version: string;
  equipment: Equipment;
  source: MaterialSource | null;
  calibration: CalibrationProfile | null;
  calibration_check: CalibrationCheck;
  image: {
    path: string;
    thumb_path: string | null;
    width: number;
    height: number;
    sha256: string;
    url: string;
    thumb_url: string | null;
  };
  quality: QualityReport;
  candidate_count: number;
  processed_ms: number;
  notes: string[];
  calibration_state: string;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
  media_kind: "image" | "video";
  video_meta: VideoMeta | null;
  created_at: string;
  created_by: number | null;
  candidates?: Candidate[];
}

export interface MetricEnvelope {
  key: string;
  label: string;
  value: number | null;
  unit: string | null;
  available: boolean;
  sample_size: number;
  definition: string;
  formula: string;
  source: string;
  verification: string;
  limitations: string;
  disclaimer: string;
}

export interface EquipmentAnalytics {
  id: number;
  code: string;
  name: string;
  kind: string;
  stage: string;
  warning_threshold_mm: number;
  max_threshold_mm: number;
  threshold_source: string;
  threshold_verified: boolean;
  detections: number;
  candidates: number;
  high_risk: number;
  incidents: number;
  pending_reviews: number;
  last_detection_at: string | null;
}

export interface Overview {
  window: { days: number; from: string; to: string };
  filters: { equipment_id: number | null; days: number; include_demo: boolean; origins: string[] };
  generated_at: string;
  counts: {
    detections: number;
    candidates: number;
    high_risk: number;
    medium_risk: number;
    low_risk: number;
    insufficient_data: number;
    incidents: number;
    pending_reviews: number;
    alerts: number;
    delivered_alerts: number;
  };
  metrics: Record<string, MetricEnvelope>;
  risk_distribution: { classification: RiskClass; count: number }[];
  detection_activity: { date: string; detections: number; candidates: number; high_risk: number }[];
  equipment: EquipmentAnalytics[];
  coverage: {
    temporal_percent: number;
    days_with_records: number;
    days_in_window: number;
    origins: Record<string, number>;
    demo_runs: number;
    measured_runs: number;
    demo_share_percent: number | null;
  };
  alerts: {
    created: number;
    delivered: number;
    unverified: number;
    failed: number;
    queued: number;
    acknowledged: number;
    median_latency_ms: number | null;
    within_target_percent: number | null;
  };
}

export interface CpisComponent {
  key: "R" | "T" | "D" | "A" | "S";
  label: string;
  weight: number;
  value: number | null;
  available: boolean;
  sample_size: number;
  detail: string;
  contribution: number | null;
}

export interface Cpis {
  calculation_version: string;
  environment: "DEMO" | "MEASURED";
  weights: Record<string, number>;
  score: number | null;
  score_percent: number | null;
  coverage: number;
  coverage_percent: number;
  complete: boolean;
  available: boolean;
  components: CpisComponent[];
  missing: string[];
  sensitivity: { name: string; score: number | null; weights: Record<string, number> }[];
  range: { min: number | null; max: number | null };
  window: { days: number; from: string; to: string };
  notes: string[];
  metrics: Record<string, MetricEnvelope>;
}

export interface EvaluationResultSummary {
  id: number;
  dataset_id: number;
  model_version: string;
  matching_iou: number;
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  sample_count: number;
  measurement_error_mm: number | null;
  measurement_error_n: number;
  data_origin: DataOrigin;
  created_at: string;
  notes: string;
}

export interface Performance {
  available: boolean;
  reason?: string;
  dataset?: {
    code: string;
    name: string;
    split: string;
    version: string;
    data_origin: DataOrigin;
    sample_count: number;
  };
  results: EvaluationResultSummary[];
  metrics: Record<string, MetricEnvelope>;
}

export interface EvaluationDatasetSummary {
  id: number;
  code: string;
  name: string;
  version: string;
  split: string;
  description: string;
  license: string;
  source: string;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
  item_count: number;
  object_count: number;
  items: {
    id: number;
    image: string;
    width: number;
    height: number;
    objects: Record<string, number | string>[];
    notes: string;
  }[];
}

export interface IncidentSummary {
  id: number;
  code: string;
  title: string;
  status: IncidentStatus;
  risk_class: RiskClass;
  equipment: { id: number; code: string; name: string } | null;
  opened_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
  alert_count: number;
  candidate_id: number | null;
}

export interface IncidentEvent {
  id: number;
  event_type: string;
  from_status: IncidentStatus | null;
  to_status: IncidentStatus | null;
  note: string;
  actor_label: string;
  meta: Record<string, unknown>;
  occurred_at: string;
}

export interface AlertRecord {
  id: number;
  channel: string;
  destination?: string;
  state: AlertState;
  created_at: string;
  queued_at: string | null;
  sent_at: string | null;
  acknowledged_at: string | null;
  delivery_latency_ms: number | null;
  receipt_id: string | null;
  failure_reason?: string | null;
  evidence?: Record<string, unknown>;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
  incident_code?: string | null;
  equipment?: string | null;
}

export interface OutcomeRecord {
  id: number;
  intervention: string;
  outcome_type: string;
  downtime_minutes: number | null;
  data_origin: DataOrigin;
  verification_status: VerificationStatus;
  notes: string;
  recorded_at: string;
}

export interface GraphNode {
  id: string;
  type: string;
  label: string;
  subtitle: string;
  status: string;
  data_origin: DataOrigin;
}

export interface IncidentDetail extends IncidentSummary {
  summary: string;
  assessment: Assessment | null;
  candidate: Candidate | null;
  run: DetectionRun | null;
  events: IncidentEvent[];
  alerts: AlertRecord[];
  outcomes: OutcomeRecord[];
  allowed_transitions: IncidentStatus[];
  evidence_graph: { nodes: GraphNode[]; edges: { from: string; to: string; label: string }[] };
}

export interface IncidentList {
  incidents: IncidentSummary[];
  page: number;
  page_size: number;
  total: number;
  pages: number;
  counts: { total: number; open: number; pending_review: number; closed: number };
}

export interface DowntimeSummary {
  records: number;
  total_minutes: number;
  total_hours: number;
  verified_records: number;
  verified_hours: number;
  by_equipment: { equipment: string; hours: number }[];
  by_category: { category: string; count: number }[];
  origins: Record<string, number>;
  metrics: Record<string, MetricEnvelope>;
}

export interface HealthService {
  id: string;
  name: string;
  kind: string;
  status: "HEALTHY" | "DEGRADED" | "OFFLINE" | "NOT_CONFIGURED" | "SIMULATED" | "UNKNOWN";
  detail: string;
  latency_ms: number | null;
  last_check: string | null;
  source: string;
  version: string;
  configured: boolean;
  depth?: number;
}

export interface SystemHealth {
  checked_at: string;
  overall: string;
  services: HealthService[];
  queue: { pending: number; retry: number; sent: number; dead: number; synced: number; total: number };
  last_incident_at: string | null;
  history: {
    hour: string;
    service: string;
    checks: number;
    healthy: number;
    degraded: number;
    offline: number;
    success_percent: number;
    mean_latency_ms: number | null;
  }[];
  environment: { database_url_kind: string; auto_create_schema: boolean; copilot_configured: boolean };
}

export interface NotificationItem {
  id: string;
  kind: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  href: string;
  at: string;
}

export interface SettingsPayload {
  settings: {
    detection: {
      default_algorithm: string;
      show_overlays_by_default: boolean;
      overlay_opacity: number;
      require_calibration_for_incident: boolean;
    };
    analytics: { default_days: number; default_environment: string; alert_target_seconds: number };
    interface: { sidebar_expanded: boolean; graphics_quality: string; reduce_motion: boolean };
    demo_mode: boolean;
  };
  integrations: Record<string, { configured: boolean; note: string; model?: string; base_url_kind?: string }>;
  limits: { max_upload_mb: number; max_image_pixels: number; max_video_frames: number };
}

export interface CopilotMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  provider: string;
  status: string;
  tool_calls: { name: string; arguments: Record<string, unknown>; summary: string }[];
  sources: { type: string; id: string; label: string; data_origin?: string; tool?: string }[];
  error: string | null;
  created_at: string;
}

export interface CopilotConversation {
  id: string;
  title: string;
  updated_at: string;
  created_at: string;
  message_count: number;
}

export interface RiskAssessmentRow {
  assessment: Assessment;
  equipment: Equipment;
  candidate: {
    id: number;
    index: number;
    bbox: { x: number; y: number; w: number; h: number };
    size_mm: number | null;
    measurement_status: MeasurementStatus;
    run_public_id: string;
    image_thumb: string | null;
    created_at: string;
    data_origin: DataOrigin;
  } | null;
}

export interface ApiErrorPayload {
  error: { code: string; message: string; details?: Record<string, unknown> };
}
