export type DashboardSection =
  | 'overview'
  | 'live-monitoring'
  | 'users'
  | 'security-alerts'
  | 'access-history'
  | 'integration';

export type ATAMSFeature =
  | 'Face Recognition'
  | 'Live Monitoring'
  | 'User Registration'
  | 'Security Alerts'
  | 'Access History'
  | 'Email Notifications';

export interface BackendHealthStatus {
  connected: boolean;
  checkedAt: string;
  baseUrl: string;
  engine?: string;
  cameraActive?: boolean;
  registeredCount?: number;
  message: string;
}

export interface RecognitionDetection {
  id: string;
  timestamp: string;
  personName: string;
  userId?: string;
  authorized: boolean;
  confidence: number;
  cameraZone: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface RegisteredUser {
  id: string;
  fullName: string;
  identifier: string;
  role: string;
  department: string;
  accessLevel: 'Standard' | 'Restricted' | 'Administrator';
  email: string;
  enrolledAt: string;
  faceEncoded: boolean;
  photoPreviewUrl?: string;
}

export interface RegisterUserPayload {
  fullName: string;
  identifier: string;
  role: string;
  department: string;
  accessLevel: 'Standard' | 'Restricted' | 'Administrator';
  email: string;
  photoFile?: File | null;
}

export interface SecurityAlert {
  id: string;
  timestamp: string;
  severity: 'High' | 'Medium' | 'Low';
  type: 'Unknown Face' | 'Unauthorized Zone' | 'Spoof Attempt' | 'Camera Offline';
  zone: string;
  description: string;
  resolved: boolean;
  emailDispatched: boolean;
}

export interface AccessLogRecord {
  id: string;
  timestamp: string;
  userName: string;
  identifier: string;
  zone: string;
  method: 'Facial Biometrics' | 'Manual Override';
  decision: 'Granted' | 'Denied';
  confidence?: number;
  photoUrl?: string | null;
}

export interface EmailNotificationConfig {
  enabled: boolean;
  recipientEmails: string[];
  alertOnUnknownFace: boolean;
  alertOnUnauthorizedZone: boolean;
  minimumConfidenceThreshold: number;
}
