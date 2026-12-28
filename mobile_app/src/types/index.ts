// src/types/index.ts
export type UserRole = 'ADMIN' | 'USER' | 'VIEWER';

export interface User {
  id: number | string;
  username: string;
  full_name: string;
  role: UserRole;
  email?: string;
}

export interface SensorReading {
  time: string;
  temperature: number;
  humidity: number;
  lux: number;
  soil: number;
}

export interface Device {
  id: string;
  name: string;
  description: string;
  type: 'pump' | 'fan' | 'sensor';
  active: boolean;
  pumpName?: 'BOM_1' | 'BOM_2' | 'BOM_3';
  crop?: 'OT';
  lastValue?: string;
}

export interface SprayLog {
  id: string | number;
  time: string;
  pump_name: string;
  action_type: string;
  duration_sec: number;
  note: string;
  source: string;
}

export interface AiDetection {
  id: string | number;
  time: string;
  crop: string;
  label: string;
  confidence: number;
  severity_level?: number;
  action_taken?: string;
  image_url?: string;
}

export interface AlertItemData {
  id: string;
  time: string;
  level: 'info' | 'warning' | 'danger';
  message: string;
}

export interface AlertAction {
  id: 'ack' | 'snooze_5m' | 'snooze_10m' | 'resolved' | 'ignore' | 'call_security' | string;
  label: string;
}

export interface EscalationAlertPayload {
  event_type?: string;
  incident_id?: string;
  level: number;
  severity: 'normal' | 'attention' | 'critical' | string;
  sound?: string;
  vibration?: string;
  priority?: string;
  title: string;
  body: string;
  actions?: AlertAction[];
  snapshot_url?: string;
  elapsed_minutes?: number;
  time_hhmm?: string;
}

export interface AlertStateData {
  state: 'IDLE' | 'CONFIRMING' | 'ACTIVE' | string;
  alert_level: number;
  elapsed_sec?: number;
  snooze_remaining_sec?: number;
  cooldown_reset_remaining_sec?: number;
  latest_notification?: EscalationAlertPayload | null;
}

export interface HarvestAdvice {
  crop: string;
  ready_to_harvest: boolean;
  environment_score: number;
  status: string;
  advice: string;
  metrics?: {
    temp?: number;
    humid?: number;
    lux?: number;
    soil_pct?: number;
  };
}
