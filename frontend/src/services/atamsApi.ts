import type {
  AccessLogRecord,
  BackendHealthStatus,
  EmailNotificationConfig,
  RecognitionDetection,
  RegisterUserPayload,
  RegisteredUser,
  SecurityAlert,
} from '../types/atams';

const STORAGE_KEY = 'atams_backend_base_url';
const DEFAULT_API_URL =
  (import.meta.env.VITE_ATAMS_API_URL as string | undefined)?.trim() ||
  'http://localhost:5000';

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_API_URL;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return saved && saved.trim().length > 0 ? saved.trim().replace(/\/+$/, '') : DEFAULT_API_URL;
}

export function setApiBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, normalized);
  }
  return normalized;
}

export function getVideoStreamUrl(): string {
  return `${getApiBaseUrl()}/video_feed`;
}

export function getRecognitionWebSocketUrl(): string {
  const base = getApiBaseUrl();
  const wsBase = base.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  return `${wsBase}/ws/recognition`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3500
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export const atamsApi = {
  async checkHealth(): Promise<BackendHealthStatus> {
    const baseUrl = getApiBaseUrl();
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetchWithTimeout(`${baseUrl}/api/health`);
      if (!response.ok) {
        return {
          connected: false,
          checkedAt,
          baseUrl,
          message: `Backend responded with HTTP ${response.status}.`,
        };
      }
      const data = (await response.json()) as Partial<BackendHealthStatus>;
      return {
        connected: true,
        checkedAt,
        baseUrl,
        engine: data.engine ?? 'Python / OpenCV Face Recognition',
        cameraActive: data.cameraActive ?? false,
        registeredCount: data.registeredCount,
        message: data.message ?? 'Connected to Python/OpenCV ATAMS backend.',
      };
    } catch {
      return {
        connected: false,
        checkedAt,
        baseUrl,
        message: 'No active Python/OpenCV backend detected at this endpoint.',
      };
    }
  },

  async getLiveRecognition(): Promise<{
    connected: boolean;
    detections: RecognitionDetection[];
  }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/live-recognition`);
      if (!res.ok) return { connected: false, detections: [] };
      const data = (await res.json()) as { detections?: RecognitionDetection[] };
      return { connected: true, detections: data.detections ?? [] };
    } catch {
      return { connected: false, detections: [] };
    }
  },

  async processRecognitionFrame(
    sessionId: string,
    frame: Blob
  ): Promise<{
    ok: boolean;
    faceDetected?: boolean;
    authorized?: boolean;
    status?: string;
    personName?: string;
    userId?: string | null;
    confidence?: number;
    error?: string;
  }> {
    try {
      const formData = new FormData();
      formData.append('sessionId', sessionId);
      formData.append('frame', frame, 'camera-frame.jpg');

      const res = await fetchWithTimeout(
        `${getApiBaseUrl()}/api/recognition/frame`,
        { method: 'POST', body: formData },
        10000
      );

      const data = await res.json();

      if (!res.ok) {
        return { ok: false, error: data.error ?? `HTTP ${res.status}` };
      }

      return { ok: true, ...data };
    } catch {
      return {
        ok: false,
        error: 'Could not connect to the recognition backend.',
      };
    }
  },


  async getUsers(): Promise<{ connected: boolean; users: RegisteredUser[] }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/users`);
      if (!res.ok) return { connected: false, users: [] };
      const data = (await res.json()) as { users?: RegisteredUser[] };
      return { connected: true, users: data.users ?? [] };
    } catch {
      return { connected: false, users: [] };
    }
  },

  async startEnrollmentCamera(): Promise<boolean> {
    try {
      const response = await fetchWithTimeout(`${getApiBaseUrl()}/api/enrollment/camera-session`, { method: 'POST' });
      return response.ok;
    } catch { return false; }
  },

  async endEnrollmentCamera(): Promise<void> {
    try { await fetchWithTimeout(`${getApiBaseUrl()}/api/enrollment/camera-session/end`, { method: 'POST' }); } catch { /* best effort */ }
  },

  async registerUser(payload: RegisterUserPayload & { faceSamples: Blob[] }): Promise<{
    ok: boolean;
    user?: RegisteredUser;
    error?: string;
  }> {
    try {
      const formData = new FormData();
      formData.append('fullName', payload.fullName);
      formData.append('identifier', payload.identifier);
      formData.append('role', payload.role);
      formData.append('department', payload.department);
      formData.append('accessLevel', payload.accessLevel);
      formData.append('email', payload.email);
      if (payload.photoFile) formData.append('photo', payload.photoFile);
      payload.faceSamples.forEach((sample, index) => formData.append('faceSamples', sample, `face_sample_${index + 1}.jpg`));

      const res = await fetchWithTimeout(
        `${getApiBaseUrl()}/api/users`,
        {
          method: 'POST',
          body: formData,
        },
        60000
      );

      if (!res.ok) {
        const problem = await res.json().catch(() => ({})) as { error?: string };
        return { ok: false, error: problem.error ?? `Backend rejected registration (HTTP ${res.status}).` };
      }

      const data = (await res.json()) as { user?: RegisteredUser };
      return { ok: true, user: data.user };
    } catch {
      return {
        ok: false,
        error:
          'Unable to reach the Python/OpenCV backend. Start your ATAMS Python API server or update the endpoint in Integration Settings.',
      };
    }
  },

  async deleteUser(userId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        return { ok: false, error: `Failed to delete user (HTTP ${res.status}).` };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Python/OpenCV backend is not reachable.' };
    }
  },

  async getSecurityAlerts(): Promise<{ connected: boolean; alerts: SecurityAlert[] }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/alerts`);
      if (!res.ok) return { connected: false, alerts: [] };
      const data = (await res.json()) as { alerts?: SecurityAlert[] };
      return { connected: true, alerts: data.alerts ?? [] };
    } catch {
      return { connected: false, alerts: [] };
    }
  },

  async resolveAlert(alertId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetchWithTimeout(
        `${getApiBaseUrl()}/api/alerts/${encodeURIComponent(alertId)}/resolve`,
        { method: 'PATCH' }
      );
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Python/OpenCV backend is not reachable.' };
    }
  },

  async getAccessHistory(): Promise<{ connected: boolean; records: AccessLogRecord[] }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/access-history`);
      if (!res.ok) return { connected: false, records: [] };
      const data = (await res.json()) as { records?: AccessLogRecord[] };
      return { connected: true, records: data.records ?? [] };
    } catch {
      return { connected: false, records: [] };
    }
  },

  async getNotificationConfig(): Promise<{
    connected: boolean;
    config?: EmailNotificationConfig;
  }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/notifications`);
      if (!res.ok) return { connected: false };
      const data = (await res.json()) as EmailNotificationConfig;
      return { connected: true, config: data };
    } catch {
      return { connected: false };
    }
  },

  async saveNotificationConfig(config: EmailNotificationConfig): Promise<{
    ok: boolean;
    error?: string;
  }> {
    try {
      const res = await fetchWithTimeout(`${getApiBaseUrl()}/api/notifications`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Python/OpenCV backend is offline. Configuration will sync once connected.',
      };
    }
  },
};
