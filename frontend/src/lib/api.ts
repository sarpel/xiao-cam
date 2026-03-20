export interface User {
  id: string;
  username: string;
}

export interface GroupedDayRow {
  date_folder: string;
  count: number;
  total_size: number;
}

export interface RecordingRow {
  id: number;
  filename: string;
  date_folder: string;
  file_path: string;
  start_time: string;
  duration_sec: number;
  file_size_bytes: number;
  has_audio: number;
  created_at: string;
}

export interface RecordingStats {
  total_count: number;
  total_size_mb: number;
  oldest_date: string | null;
  disk_free_mb: number;
}

export interface RecorderStatus {
  state: 'recording' | 'idle' | 'error';
  since: string | null;
  file: string | null;
  pid: number | null;
}

export interface ScheduleRow {
  id: number;
  name: string;
  cron_start: string;
  duration_minutes: number;
  enabled: number;
  created_at: string;
  updated_at: string;
}

export interface SystemStatus {
  esp32: {
    online: boolean;
    ip: string | null;
  };
  go2rtc: {
    online: boolean;
  };
  recorder: RecorderStatus;
  disk: {
    totalMb: number;
    usedMb: number;
    freeMb: number;
  };
  schedules: {
    total: number;
    enabled: number;
  };
  uptime_sec: number;
  now: string;
}

export interface Esp32Status {
  sensor: string;
  resolution: string;
  quality: number;
  fps: number;
  wifi_rssi: number;
  free_heap: number;
  free_psram: number;
  uptime_sec: number;
  ip: string;
}

export interface SnapshotResult {
  filePath: string;
  dateFolder: string;
  filename: string;
}

interface ApiError {
  error?: string;
}

export interface ScheduleUpsertPayload {
  name: string;
  cron_start: string;
  duration_minutes: number;
  enabled: number;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include',
  });

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}`;
    try {
      const errorData = (await response.json()) as ApiError;
      if (errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Ignore parse errors
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

export const authApi = {
  login: (password: string) =>
    apiFetch<User>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password }),
    }),
  logout: () => apiFetch<{ ok: true }>('/auth/logout', { method: 'POST' }),
  me: () => apiFetch<User>('/auth/me'),
  changePassword: (current: string, newPass: string) =>
    apiFetch<{ ok: true }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: current, newPassword: newPass }),
    }),
};

export const recordingsApi = {
  list: () => apiFetch<GroupedDayRow[]>('/recordings'),
  listByDate: (date: string) => apiFetch<RecordingRow[]>(`/recordings/${date}`),
  getStats: () => apiFetch<RecordingStats>('/recordings/stats'),
  deleteFile: (date: string, file: string) => apiFetch<{ ok: true }>(`/recordings/${date}/${file}`, { method: 'DELETE' }),
  deleteDate: (date: string) => apiFetch<{ ok: true }>(`/recordings/${date}`, { method: 'DELETE' }),
};

export const schedulerApi = {
  list: () => apiFetch<ScheduleRow[]>('/scheduler'),
  create: (schedule: ScheduleUpsertPayload) =>
    apiFetch<ScheduleRow>('/scheduler', { method: 'POST', body: JSON.stringify(schedule) }),
  update: (id: number, schedule: Partial<ScheduleUpsertPayload>) =>
    apiFetch<ScheduleRow>(`/scheduler/${id}`, { method: 'PUT', body: JSON.stringify(schedule) }),
  delete: (id: number) => apiFetch<{ ok: true }>(`/scheduler/${id}`, { method: 'DELETE' }),
};

export const recorderApi = {
  start: () => apiFetch<{ ok: true; status: RecorderStatus }>('/recorder/start', { method: 'POST' }),
  stop: () => apiFetch<{ ok: true; status: RecorderStatus }>('/recorder/stop', { method: 'POST' }),
  status: () => apiFetch<RecorderStatus>('/recorder/status'),
};

export const snapshotsApi = {
  liveUrl: () => '/api/snapshots/live',
  take: () => apiFetch<SnapshotResult>('/snapshots/take', { method: 'POST' }),
};

export const systemApi = {
  status: () => apiFetch<SystemStatus>('/system/status'),
  esp32Status: () => apiFetch<Esp32Status>('/system/esp32'),
  restartGo2rtc: () => apiFetch<{ ok: true }>('/system/restart-go2rtc', { method: 'POST' }),
  logs: () => apiFetch<{ lines: string[] }>('/system/logs'),
};
