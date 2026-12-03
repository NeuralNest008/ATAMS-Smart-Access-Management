import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  History,
  LayoutDashboard,
  Mail,
  PlugZap,
  RefreshCw,
  ScanFace,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  atamsApi,
  getApiBaseUrl,
  getRecognitionWebSocketUrl,
  getVideoStreamUrl,
  setApiBaseUrl,
} from '../services/atamsApi';
import type {
  ATAMSFeature,
  AccessLogRecord,
  BackendHealthStatus,
  DashboardSection,
  EmailNotificationConfig,
  RecognitionDetection,
  RegisteredUser,
  SecurityAlert,
} from '../types/atams';

interface AtamsDashboardProps {
  activeSection: DashboardSection;
  selectedFeaturesContext: ATAMSFeature[];
  onChangeSection: (section: DashboardSection) => void;
  onClearContext: () => void;
  onBackToHero: () => void;
}

const SIDEBAR_ITEMS: {
  id: DashboardSection;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live-monitoring', label: 'Live Monitoring', icon: Camera },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'security-alerts', label: 'Security Alerts', icon: ShieldAlert },
  { id: 'access-history', label: 'Access History', icon: History },
  { id: 'integration', label: 'Settings & API', icon: PlugZap },
];

const FEATURE_TO_SECTION: Record<ATAMSFeature, DashboardSection> = {
  'Face Recognition': 'live-monitoring',
  'Live Monitoring': 'live-monitoring',
  'User Registration': 'users',
  'Security Alerts': 'security-alerts',
  'Access History': 'access-history',
  'Email Notifications': 'security-alerts',
};

export function AtamsDashboard({
  activeSection,
  selectedFeaturesContext,
  onChangeSection,
  onClearContext,
  onBackToHero,
}: AtamsDashboardProps) {
  const [health, setHealth] = useState<BackendHealthStatus>({
    connected: false,
    checkedAt: new Date().toISOString(),
    baseUrl: getApiBaseUrl(),
    message: 'Checking Python/OpenCV backend...',
  });
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);

  // Backend-driven data collections (never populated with fake recognition records)
  const [detections, setDetections] = useState<RecognitionDetection[]>([]);
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLogRecord[]>([]);

  // Local browser hardware webcam preview (strictly camera check, no fake recognition)
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const [isLocalCameraOn, setIsLocalCameraOn] = useState(false);
  const [browserRecognitionStatus, setBrowserRecognitionStatus] =
  useState('Waiting for camera...');
const recognitionSessionIdRef = useRef(
  `browser-${Date.now()}-${Math.random().toString(36).slice(2)}`
);
  const [localCameraError, setLocalCameraError] = useState<string | null>(null);

  // User Registration Form State
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState('Staff');
  const [department, setDepartment] = useState('');
  const [accessLevel, setAccessLevel] = useState<'Standard' | 'Restricted' | 'Administrator'>('Standard');
  const [email, setEmail] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const enrollmentVideoRef = useRef<HTMLVideoElement | null>(null);
  const enrollmentStreamRef = useRef<MediaStream | null>(null);
  const [enrollmentCameraOn, setEnrollmentCameraOn] = useState(false);
  const [faceSamples, setFaceSamples] = useState<Blob[]>([]);
  const [isCapturingSamples, setIsCapturingSamples] = useState(false);
  const [sampleProgress, setSampleProgress] = useState(0);
  const [registrationFeedback, setRegistrationFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);

  // Delete User Confirmation Modal State
  const [userPendingDelete, setUserPendingDelete] = useState<RegisteredUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  // Filters & Search
  const [userSearch, setUserSearch] = useState('');
  const [alertSeverityFilter, setAlertSeverityFilter] = useState<'All' | 'High' | 'Medium' | 'Low'>('All');
  const [alertSearch, setAlertSearch] = useState('');
  const [historyDecisionFilter, setHistoryDecisionFilter] = useState<'All' | 'Granted' | 'Denied'>('All');
  const [historySearch, setHistorySearch] = useState('');

  // Email Notification Configuration
  const [notifConfig, setNotifConfig] = useState<EmailNotificationConfig>({
    enabled: true,
    recipientEmails: [],
    alertOnUnknownFace: true,
    alertOnUnauthorizedZone: true,
    minimumConfidenceThreshold: 0.75,
  });
  const [recipientInput, setRecipientInput] = useState('');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  // Backend Endpoint Config
  const [apiUrlInput, setApiUrlInput] = useState(getApiBaseUrl());

  const refreshBackendState = useCallback(async () => {
    setIsCheckingHealth(true);
    const status = await atamsApi.checkHealth();
    setHealth(status);

    if (status.connected) {
      const [liveRes, usersRes, alertsRes, historyRes, notifRes] = await Promise.all([
        atamsApi.getLiveRecognition(),
        atamsApi.getUsers(),
        atamsApi.getSecurityAlerts(),
        atamsApi.getAccessHistory(),
        atamsApi.getNotificationConfig(),
      ]);
      if (liveRes.connected) setDetections(liveRes.detections);
      if (usersRes.connected) setUsers(usersRes.users);
      if (alertsRes.connected) setAlerts(alertsRes.alerts);
      if (historyRes.connected) setAccessLogs(historyRes.records);
      if (notifRes.connected && notifRes.config) {
        setNotifConfig(notifRes.config);
        setRecipientInput(notifRes.config.recipientEmails.join(', '));
      }
    } else {
      setDetections([]);
      setUsers([]);
      setAlerts([]);
      setAccessLogs([]);
    }
    setIsCheckingHealth(false);
  }, []);

  useEffect(() => {
    refreshBackendState();
    // Keep dashboard status, detections, alerts and access history current.
    const refreshTimer = window.setInterval(() => {
      refreshBackendState();
    }, 5000);
    return () => window.clearInterval(refreshTimer);
  }, [refreshBackendState]);

  // Clean up local browser camera stream on unmount
  const stopLocalCamera = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setIsLocalCameraOn(false);
  }, []);

  useEffect(() => {
    return () => {
      stopLocalCamera();
    };
  }, [stopLocalCamera]);

  const toggleLocalCamera = async () => {
    setLocalCameraError(null);
    if (isLocalCameraOn) {
      stopLocalCamera();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setLocalCameraError('Browser camera access is unavailable in this environment.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      localStreamRef.current = stream;
      setIsLocalCameraOn(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch {
      setLocalCameraError('Camera permission was denied or no webcam device was found.');
      setIsLocalCameraOn(false);
    }
  };

  useEffect(() => {
    if (isLocalCameraOn && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [isLocalCameraOn, activeSection]);
useEffect(() => {
  if (!isLocalCameraOn) return;

  let stopped = false;
  let busy = false;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;

  const context = canvas.getContext('2d');

  const sendFrame = async () => {
    const video = localVideoRef.current;

    if (stopped || busy || !video || !context || video.readyState < 2) {
      return;
    }

    busy = true;

    try {
      context.drawImage(video, 0, 0, 640, 480);

      const frame = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.75);
      });

      if (!frame || stopped) return;

      const result = await atamsApi.processRecognitionFrame(
        recognitionSessionIdRef.current,
        frame
      );

      if (stopped) return;

      if (!result.ok) {
        setBrowserRecognitionStatus(result.error ?? 'Backend connection error');
      } else if (!result.faceDetected) {
        setBrowserRecognitionStatus('No face detected');
      } else {
        setBrowserRecognitionStatus(
          result.authorized ? 'ACCESS ALLOWED' : 'ACCESS DENIED'
        );
      }
    } catch {
      setBrowserRecognitionStatus('Recognition error');
    } finally {
      busy = false;
    }
  };

  const timer = window.setInterval(() => {
    void sendFrame();
  }, 700);

  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}, [isLocalCameraOn]);
  const handlePhotoChange = (file: File | null) => {
    setPhotoFile(file);
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    if (file) {
      setPhotoPreview(URL.createObjectURL(file));
    } else {
      setPhotoPreview(null);
    }
  };

  const stopEnrollmentCamera = useCallback(async () => {
    enrollmentStreamRef.current?.getTracks().forEach((track) => track.stop());
    enrollmentStreamRef.current = null;
    if (enrollmentVideoRef.current) enrollmentVideoRef.current.srcObject = null;
    setEnrollmentCameraOn(false);
    await atamsApi.endEnrollmentCamera();
  }, []);

  const startEnrollmentCamera = async () => {
    setRegistrationFeedback(null);
    try {
      const paused = await atamsApi.startEnrollmentCamera();
      if (!paused) throw new Error('Could not pause the recognition camera.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
      enrollmentStreamRef.current = stream;
      setEnrollmentCameraOn(true);
      setFaceSamples([]);
      setSampleProgress(0);
      if (enrollmentVideoRef.current) enrollmentVideoRef.current.srcObject = stream;
    } catch (error) {
      await atamsApi.endEnrollmentCamera();
      setRegistrationFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Camera permission denied or webcam unavailable.' });
    }
  };

  useEffect(() => {
    if (enrollmentCameraOn && enrollmentVideoRef.current && enrollmentStreamRef.current) {
      enrollmentVideoRef.current.srcObject = enrollmentStreamRef.current;
    }
  }, [enrollmentCameraOn]);

  const captureFaceSamples = async () => {
    const video = enrollmentVideoRef.current;
    if (!video || !video.videoWidth) {
      setRegistrationFeedback({ type: 'error', message: 'Wait until the camera preview is visible, then capture.' });
      return;
    }
    setIsCapturingSamples(true);
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const context = canvas.getContext('2d');
    const captured: Blob[] = [];
    for (let index = 0; index < 25; index += 1) {
      if (!enrollmentStreamRef.current || !context) break;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (blob) captured.push(blob);
      setSampleProgress(captured.length);
      await new Promise((resolve) => window.setTimeout(resolve, 220));
    }
    setFaceSamples(captured);
    setIsCapturingSamples(false);
    if (captured.length === 25) setRegistrationFeedback({ type: 'success', message: '25 face samples captured. You can now enroll this user.' });
    else setRegistrationFeedback({ type: 'error', message: 'Camera stopped before all 25 samples were captured. Please try again.' });
  };

  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistrationFeedback(null);

    if (!fullName.trim() || !identifier.trim() || !email.trim()) {
      setRegistrationFeedback({
        type: 'error',
        message: 'Please fill in Full Name, ID, and Email address.',
      });
      return;
    }

    if (faceSamples.length < 25) {
      setRegistrationFeedback({ type: 'error', message: 'Please open the camera and capture all 25 face samples before enrolling.' });
      return;
    }

    setIsSubmittingUser(true);
    // Release the browser webcam before the backend reloads the recognition camera.
    enrollmentStreamRef.current?.getTracks().forEach((track) => track.stop());
    enrollmentStreamRef.current = null;
    setEnrollmentCameraOn(false);
    const result = await atamsApi.registerUser({
      fullName: fullName.trim(),
      identifier: identifier.trim(),
      role: role.trim(),
      department: department.trim(),
      accessLevel,
      email: email.trim(),
      photoFile,
      faceSamples,
    });
    setIsSubmittingUser(false);
    if (!result.ok) await atamsApi.endEnrollmentCamera();

    if (result.ok) {
      setRegistrationFeedback({
        type: 'success',
        message: `${fullName.trim()} was enrolled in the Python/OpenCV backend.`,
      });
      setFullName('');
      setIdentifier('');
      setDepartment('');
      setEmail('');
      handlePhotoChange(null);
      setFaceSamples([]);
      setSampleProgress(0);
      refreshBackendState();
    } else {
      setRegistrationFeedback({
        type: 'error',
        message: result.error ?? 'Failed to register user.',
      });
    }
  };

  const confirmDeleteUser = async () => {
    if (!userPendingDelete) return;
    setIsDeletingUser(true);
    const res = await atamsApi.deleteUser(userPendingDelete.id);
    setIsDeletingUser(false);
    if (res.ok) {
      setUsers((prev) => prev.filter((u) => u.id !== userPendingDelete.id));
    }
    setUserPendingDelete(null);
  };

  const handleResolveAlert = async (alertId: string) => {
    const res = await atamsApi.resolveAlert(alertId);
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, resolved: true } : a))
      );
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifFeedback(null);
    const emails = recipientInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const updated: EmailNotificationConfig = {
      ...notifConfig,
      recipientEmails: emails,
    };
    setNotifConfig(updated);
    const res = await atamsApi.saveNotificationConfig(updated);
    if (res.ok) {
      setNotifFeedback('Notification rules saved to Python/OpenCV backend.');
    } else {
      setNotifFeedback(
        res.error ?? 'Backend unavailable; settings retained locally for this session.'
      );
    }
  };

  const handleSaveBackendUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = setApiBaseUrl(apiUrlInput);
    setApiUrlInput(saved);
    await refreshBackendState();
  };

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'User', 'Identifier', 'Zone', 'Method', 'Decision', 'Confidence'];
    const rows = filteredHistory.map((r) => [
      r.timestamp,
      r.userName,
      r.identifier,
      r.zone,
      r.method,
      r.decision,
      r.confidence !== undefined ? `${(r.confidence * 100).toFixed(1)}%` : '--',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `atams-access-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.identifier.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredAlerts = useMemo(() => {
    const q = alertSearch.trim().toLowerCase();
    return alerts.filter((a) => {
      const matchesSeverity =
        alertSeverityFilter === 'All' || a.severity === alertSeverityFilter;
      const matchesQuery =
        !q ||
        a.type.toLowerCase().includes(q) ||
        a.zone.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q);
      return matchesSeverity && matchesQuery;
    });
  }, [alerts, alertSeverityFilter, alertSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return accessLogs.filter((log) => {
      const matchesDecision =
        historyDecisionFilter === 'All' || log.decision === historyDecisionFilter;
      const matchesQuery =
        !q ||
        log.userName.toLowerCase().includes(q) ||
        log.identifier.toLowerCase().includes(q) ||
        log.zone.toLowerCase().includes(q);
      return matchesDecision && matchesQuery;
    });
  }, [accessLogs, historyDecisionFilter, historySearch]);

  const openAlertsCount = alerts.filter((a) => !a.resolved).length;
  const grantedCount = accessLogs.filter((l) => l.decision === 'Granted').length;
  const deniedCount = accessLogs.filter((l) => l.decision === 'Denied').length;
  const highSeverityCount = alerts.filter((a) => a.severity === 'High' && !a.resolved).length;
  const recentAccessLogs = accessLogs.slice(0, 5);

  const inputClass =
    'w-full px-3 py-2 rounded-lg bg-[#151D29] border border-[#263244] text-sm text-[#F5F7FA] placeholder-[#A5B0BF]/60 focus:outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6] transition-colors';

  return (
    <div className="min-h-screen bg-[#080B10] text-[#F5F7FA] pt-20 [color-scheme:dark]">
      <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <aside className="w-full lg:w-64 shrink-0 space-y-4">
          <div className="bg-[#0B0F16] border border-[#263244] rounded-xl p-3">
            <div className="px-3 py-2 mb-2 border-b border-[#263244] flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider uppercase text-[#A5B0BF]">
                ATAMS Console
              </span>
              <button
                type="button"
                onClick={onBackToHero}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE] hover:text-[#3B82F6] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
            </div>

            <nav
              aria-label="Dashboard modules"
              className="flex flex-row lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0"
            >
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSection(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                      isActive
                        ? 'bg-[#3B82F6] text-[#F5F7FA]'
                        : 'text-[#A5B0BF] hover:bg-[#151D29] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Backend Connection Card */}
          <div className="bg-[#0B0F16] border border-[#263244] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold tracking-wider uppercase text-[#A5B0BF]">
                Python / OpenCV API
              </span>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded border ${
                  health.connected
                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                    : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                }`}
              >
                {health.connected ? 'Connected' : 'Standby'}
              </span>
            </div>
            <p className="text-xs text-[#A5B0BF] leading-relaxed mb-3 break-all font-mono">
              {health.baseUrl}
            </p>
            <button
              type="button"
              onClick={refreshBackendState}
              disabled={isCheckingHealth}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#151D29] border border-[#263244] text-xs font-medium text-[#F5F7FA] hover:bg-[#1A2433] hover:border-[#3B82F6]/60 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#22D3EE] ${isCheckingHealth ? 'animate-spin' : ''}`}
              />
              <span>{isCheckingHealth ? 'Checking...' : 'Check Connection'}</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Retained Selected Features Context Banner */}
          {selectedFeaturesContext.length > 0 && (
            <div className="bg-[#111722] border border-[#3B82F6]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                  Active Module Context
                </p>
                <p className="text-sm text-[#F5F7FA] mt-1">
                  Exploring:{' '}
                  <span className="font-medium">
                    {selectedFeaturesContext.join(', ')}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {selectedFeaturesContext.map((feat) => (
                    <button
                      key={feat}
                      type="button"
                      onClick={() => onChangeSection(FEATURE_TO_SECTION[feat])}
                      className="px-2.5 py-1 rounded-md bg-[#151D29] border border-[#263244] text-xs font-medium text-[#F5F7FA] hover:border-[#3B82F6] transition-colors cursor-pointer"
                    >
                      Open {feat}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={onClearContext}
                className="text-xs font-medium text-[#A5B0BF] hover:text-[#F5F7FA] whitespace-nowrap self-start sm:self-center cursor-pointer"
              >
                Clear context
              </button>
            </div>
          )}

          {/* OVERVIEW SECTION */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                    System Overview
                  </h1>
                  <p className="text-sm text-[#A5B0BF] mt-1">
                    Centralized monitoring and administration for the ATAMS
                    smart access control platform.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeSection('integration')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] text-[#F5F7FA] text-xs font-semibold tracking-wider uppercase hover:bg-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Server className="w-4 h-4" />
                  <span>Configure Python Backend</span>
                </button>
              </div>

              {/* 4-Column Metric Strip (Strictly Backend-Driven, No Fake Data) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-[#111722] border border-[#263244] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#A5B0BF]">
                    Authorized Users
                  </p>
                  <p className="text-2xl font-semibold text-[#F5F7FA] mt-2 tabular-nums">
                    {health.connected ? users.length : '--'}
                  </p>
                  <p className="text-xs text-[#A5B0BF] mt-1">
                    {health.connected ? 'Synced from database' : 'Awaiting backend'}
                  </p>
                </div>

                <div className="bg-[#111722] border border-[#263244] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#A5B0BF]">
                    Recognition Engine
                  </p>
                  <p
                    className={`text-2xl font-semibold mt-2 ${
                      health.connected ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {health.connected ? 'Active' : 'Standby'}
                  </p>
                  <p className="text-xs text-[#A5B0BF] mt-1">
                    {health.connected
                      ? health.engine ?? 'OpenCV Pipeline'
                      : 'Python/OpenCV offline'}
                  </p>
                </div>

                <div className="bg-[#111722] border border-[#263244] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#A5B0BF]">
                    Open Security Alerts
                  </p>
                  <p
                    className={`text-2xl font-semibold mt-2 tabular-nums ${
                      openAlertsCount > 0 ? 'text-[#EF4444]' : 'text-[#F5F7FA]'
                    }`}
                  >
                    {health.connected ? openAlertsCount : '--'}
                  </p>
                  <p className="text-xs text-[#A5B0BF] mt-1">
                    {health.connected ? 'Unresolved incidents' : 'Awaiting backend'}
                  </p>
                </div>

                <div className="bg-[#111722] border border-[#263244] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#A5B0BF]">
                    Recorded Access Events
                  </p>
                  <p className="text-2xl font-semibold text-[#22D3EE] mt-2 tabular-nums">
                    {health.connected ? accessLogs.length : '--'}
                  </p>
                  <p className="text-xs text-[#A5B0BF] mt-1">
                    {health.connected ? 'Audit ledger entries' : 'Awaiting backend'}
                  </p>
                </div>
              </div>

              {/* Security Analysis & Recent Access Events */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Security Analysis Card */}
                <div className="bg-[#111722] border border-[#263244] rounded-xl p-6 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                      <BarChart3 className="w-5 h-5 text-[#22D3EE]" />
                      <h2 className="text-base font-semibold text-[#F5F7FA]">
                        Security Analysis
                      </h2>
                    </div>
                    <span className="text-xs text-[#A5B0BF]">
                      Live Backend Telemetry
                    </span>
                  </div>

                  {!health.connected ? (
                    <div className="bg-[#151D29] border border-[#263244] rounded-lg p-6 text-center my-auto">
                      <p className="text-sm font-medium text-[#F5F7FA]">
                        Analysis Unavailable in Standby
                      </p>
                      <p className="text-xs text-[#A5B0BF] mt-1.5 leading-relaxed">
                        Connect the Python/OpenCV backend to compute live
                        granted vs. denied verification ratios and alert
                        distributions.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Dark Chart / Bar Breakdown */}
                      <div className="bg-[#151D29] border border-[#263244] rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs text-[#A5B0BF]">
                          <span>Access Verification Distribution</span>
                          <span className="font-mono tabular-nums text-[#F5F7FA]">
                            {accessLogs.length} total
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-[#080B10] border border-[#263244] overflow-hidden flex">
                          {accessLogs.length > 0 && (
                            <>
                              <div
                                style={{
                                  width: `${(grantedCount / accessLogs.length) * 100}%`,
                                }}
                                className="h-full bg-[#22C55E]"
                                title={`Granted: ${grantedCount}`}
                              />
                              <div
                                style={{
                                  width: `${(deniedCount / accessLogs.length) * 100}%`,
                                }}
                                className="h-full bg-[#EF4444]"
                                title={`Denied: ${deniedCount}`}
                              />
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-5 text-xs pt-1">
                          <span className="text-[#22C55E] font-medium tabular-nums">
                            Granted: {grantedCount}
                          </span>
                          <span className="text-[#EF4444] font-medium tabular-nums">
                            Denied: {deniedCount}
                          </span>
                          <span className="text-[#F59E0B] font-medium tabular-nums">
                            High-Priority Alerts: {highSeverityCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Recent Access Events Preview */}
                <div className="bg-[#111722] border border-[#263244] rounded-xl p-6 flex flex-col">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                      <History className="w-5 h-5 text-[#3B82F6]" />
                      <h2 className="text-base font-semibold text-[#F5F7FA]">
                        Recent Access Events
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeSection('access-history')}
                      className="text-xs font-medium text-[#22D3EE] hover:text-[#3B82F6] transition-colors cursor-pointer"
                    >
                      View Full Log
                    </button>
                  </div>

                  {recentAccessLogs.length === 0 ? (
                    <div className="bg-[#151D29] border border-[#263244] rounded-lg p-6 text-center my-auto">
                      <p className="text-sm font-medium text-[#F5F7FA]">
                        No Recent Access Events
                      </p>
                      <p className="text-xs text-[#A5B0BF] mt-1.5 leading-relaxed">
                        Verified entry and denial timestamps will populate once
                        recognition events are recorded by the backend.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#263244]">
                      {recentAccessLogs.map((log) => (
                        <li
                          key={log.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#F5F7FA]">
                              {log.userName}
                            </p>
                            <p className="text-[#A5B0BF] font-mono tabular-nums mt-0.5">
                              {log.timestamp} · {log.zone}
                            </p>
                          </div>
                          <span
                            className={`font-semibold px-2.5 py-1 rounded border ${
                              log.decision === 'Granted'
                                ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                            }`}
                          >
                            {log.decision}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Quick Module Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#111722] border border-[#263244] rounded-xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2.5 text-[#F5F7FA] mb-2">
                      <ScanFace className="w-5 h-5 text-[#22D3EE]" />
                      <h2 className="text-base font-semibold">
                        Live Camera &amp; Recognition Stream
                      </h2>
                    </div>
                    <p className="text-sm text-[#A5B0BF] leading-relaxed">
                      Receives MJPEG video frames and face-matching events from
                      your Python/OpenCV service and supports local hardware
                      webcam verification.
                    </p>
                  </div>
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => onChangeSection('live-monitoring')}
                      className="px-4 py-2 rounded-lg bg-[#151D29] border border-[#263244] text-xs font-semibold uppercase tracking-wider text-[#F5F7FA] hover:border-[#3B82F6] hover:bg-[#1A2433] transition-colors cursor-pointer"
                    >
                      Open Live Monitoring
                      <div className="rounded-lg border p-4 text-center">
  <p className="text-sm text-muted-foreground">Recognition Result</p>
  <p className="mt-2 text-xl font-bold">
    {browserRecognitionStatus}
  </p>
</div>
                    </button>
                  </div>
                </div>

                <div className="bg-[#111722] border border-[#263244] rounded-xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2.5 text-[#F5F7FA] mb-2">
                      <UserPlus className="w-5 h-5 text-[#3B82F6]" />
                      <h2 className="text-base font-semibold">
                        Authorized User Enrollment
                      </h2>
                    </div>
                    <p className="text-sm text-[#A5B0BF] leading-relaxed">
                      Register personnel metadata and upload reference face
                      photographs directly to your Python encoding pipeline.
                    </p>
                  </div>
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => onChangeSection('users')}
                      className="px-4 py-2 rounded-lg bg-[#151D29] border border-[#263244] text-xs font-semibold uppercase tracking-wider text-[#F5F7FA] hover:border-[#3B82F6] hover:bg-[#1A2433] transition-colors cursor-pointer"
                    >
                      Manage Users
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LIVE MONITORING SECTION */}
          {activeSection === 'live-monitoring' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                    Live Monitoring
                  </h1>
                  <p className="text-sm text-[#A5B0BF] mt-1">
                    Real-time camera stream and face recognition telemetry from
                    the Python/OpenCV backend.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleLocalCamera}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isLocalCameraOn
                      ? 'bg-[#EF4444] text-[#F5F7FA] hover:bg-[#DC2626]'
                      : 'bg-[#3B82F6] text-[#F5F7FA] hover:bg-[#2563EB]'
                  }`}
                >
                  {isLocalCameraOn ? (
                    <>
                      <CameraOff className="w-4 h-4" />
                      <span>Stop Local Camera Preview</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Test Local Webcam</span>
                    </>
                  )}
                </button>
              </div>

              {localCameraError && (
                <div className="p-4 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-sm text-[#F59E0B]">
                  {localCameraError}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Video Stream Viewport */}
                <div className="xl:col-span-2 bg-[#111722] border border-[#263244] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#263244] bg-[#151D29] flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-[#F5F7FA]">
                      Primary Access Checkpoint Feed
                    </span>
                    <span
                      className={`text-xs font-medium px-2.5 py-0.5 rounded border ${
                        health.connected
                          ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                          : isLocalCameraOn
                          ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30'
                          : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                      }`}
                    >
                      {health.connected
                        ? 'Streaming from Python/OpenCV'
                        : isLocalCameraOn
                        ? 'Local Hardware Preview Only'
                        : 'Backend Stream Standby'}
                    </span>
                  </div>

                  <div className="aspect-video bg-[#080B10] relative flex items-center justify-center text-[#F5F7FA]">
                    {health.connected ? (
                      <img
                        src={getVideoStreamUrl()}
                        alt="ATAMS Python/OpenCV Live Stream"
                        className="w-full h-full object-cover"
                      />
                    ) : isLocalCameraOn ? (
                      <>
                        <video
                          ref={localVideoRef}
                          autoPlay
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-3 left-3 right-3 px-3.5 py-2 rounded-lg bg-[#0B0F16]/90 backdrop-blur-sm text-xs text-[#A5B0BF] border border-[#263244]">
                          Hardware webcam preview active. Connect the Python/OpenCV
                          backend to perform facial feature extraction and access
                          matching.
                        </div>
                      </>
                    ) : (
                      <div className="max-w-md text-center px-6 py-8">
                        <div className="w-12 h-12 rounded-xl bg-[#151D29] border border-[#263244] text-[#22D3EE] flex items-center justify-center mx-auto mb-4">
                          <ScanFace className="w-6 h-6" />
                        </div>
                        <h3 className="text-base font-semibold text-[#F5F7FA] mb-2">
                          Python/OpenCV Recognition Stream Disconnected
                        </h3>
                        <p className="text-xs text-[#A5B0BF] leading-relaxed mb-4">
                          Waiting for video frames from{' '}
                          <code className="text-[#22D3EE] font-mono">
                            {getVideoStreamUrl()}
                          </code>
                          . Start your Python/OpenCV server or test your device
                          webcam above.
                        </p>
                        <button
                          type="button"
                          onClick={() => onChangeSection('integration')}
                          className="px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-[#F5F7FA] text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          View Integration Guide
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Recognition Events Panel */}
                <div className="bg-[#111722] border border-[#263244] rounded-xl flex flex-col">
                  <div className="px-5 py-3.5 border-b border-[#263244] bg-[#151D29] flex items-center justify-between">
                    <span className="text-sm font-medium text-[#F5F7FA]">
                      Recognition Feed
                    </span>
                    <Activity className="w-4 h-4 text-[#22D3EE]" />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    {detections.length === 0 ? (
                      <div className="my-auto text-center py-8">
                        <p className="text-sm font-medium text-[#F5F7FA]">
                          No recognition events received
                        </p>
                        <p className="text-xs text-[#A5B0BF] mt-1.5 leading-relaxed">
                          Real-time identity matches and Access Granted / Access
                          Denied statuses from Python/OpenCV will appear here
                          once connected.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#263244]">
                        {detections.map((item) => (
                          <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-[#F5F7FA]">
                                {item.personName}
                              </span>
                              <span
                                className={`text-xs font-semibold px-2 py-0.5 rounded border ${
                                  item.authorized
                                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                                }`}
                              >
                                {item.authorized ? 'Access Granted' : 'Access Denied'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-[#A5B0BF] mt-1.5 tabular-nums">
                              <span>{item.cameraZone}</span>
                              <span>{(item.confidence * 100).toFixed(1)}%</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* USERS & REGISTRATION SECTION */}
          {activeSection === 'users' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                  Users &amp; Registration
                </h1>
                <p className="text-sm text-[#A5B0BF] mt-1">
                  Enroll authorized individuals with facial reference images and
                  manage access permissions.
                </p>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                {/* Registration Form */}
                <form
                  onSubmit={handleRegisterUser}
                  className="xl:col-span-2 bg-[#111722] border border-[#263244] rounded-xl p-6 space-y-4"
                >
                  <h2 className="text-base font-semibold text-[#F5F7FA]">
                    Register Authorized User
                  </h2>

                  <div>
                    <label
                      htmlFor="atams-full-name"
                      className="block text-xs font-medium text-[#A5B0BF] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="atams-full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Ananya Sharma"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="atams-identifier"
                        className="block text-xs font-medium text-[#A5B0BF] mb-1"
                      >
                        User / ID Number
                      </label>
                      <input
                        id="atams-identifier"
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="e.g. EMP-1042"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="atams-access-level"
                        className="block text-xs font-medium text-[#A5B0BF] mb-1"
                      >
                        Access Level
                      </label>
                      <select
                        id="atams-access-level"
                        value={accessLevel}
                        onChange={(e) =>
                          setAccessLevel(
                            e.target.value as 'Standard' | 'Restricted' | 'Administrator'
                          )
                        }
                        className={inputClass}
                      >
                        <option value="Standard" className="bg-[#111722] text-[#F5F7FA]">
                          Standard
                        </option>
                        <option value="Restricted" className="bg-[#111722] text-[#F5F7FA]">
                          Restricted
                        </option>
                        <option value="Administrator" className="bg-[#111722] text-[#F5F7FA]">
                          Administrator
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="atams-role"
                        className="block text-xs font-medium text-[#A5B0BF] mb-1"
                      >
                        Role
                      </label>
                      <input
                        id="atams-role"
                        type="text"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        placeholder="Faculty / Engineer"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="atams-department"
                        className="block text-xs font-medium text-[#A5B0BF] mb-1"
                      >
                        Department / Zone
                      </label>
                      <input
                        id="atams-department"
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="AI Research Lab"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="atams-email"
                      className="block text-xs font-medium text-[#A5B0BF] mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="atams-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@organization.edu"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="atams-face-photo"
                      className="block text-xs font-medium text-[#A5B0BF] mb-1"
                    >
                      Reference Face Image (for OpenCV Encoding)
                    </label>
                    <label
                      htmlFor="atams-face-photo"
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#151D29] border border-dashed border-[#263244] hover:border-[#3B82F6] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 text-xs text-[#A5B0BF] truncate">
                        <Upload className="w-4 h-4 text-[#22D3EE] shrink-0" />
                        <span className="truncate">
                          {photoFile ? photoFile.name : 'Choose clear frontal portrait...'}
                        </span>
                      </div>
                      {photoPreview && (
                        <img
                          src={photoPreview}
                          alt="Selected face preview"
                          className="w-8 h-8 rounded object-cover border border-[#263244] shrink-0"
                        />
                      )}
                    </label>
                    <input
                      id="atams-face-photo"
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoChange(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </div>
                  <div className="space-y-2 rounded-lg border border-[#263244] bg-[#151D29] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#F5F7FA]">Capture face using webcam</span>
                      <span className="text-[11px] text-[#A5B0BF]">{faceSamples.length}/25 samples</span>
                    </div>
                    {enrollmentCameraOn && <video ref={enrollmentVideoRef} autoPlay muted playsInline className="w-full max-h-56 rounded-md bg-black object-cover" />}
                    <div className="flex flex-wrap gap-2">
                      {!enrollmentCameraOn ? (
                        <button type="button" onClick={startEnrollmentCamera} className="inline-flex items-center gap-2 rounded-md border border-[#3B82F6] px-3 py-2 text-xs font-medium text-[#60A5FA] hover:bg-[#3B82F6]/10"><Camera className="h-4 w-4" /> Open Camera</button>
                      ) : (
                        <>
                          <button type="button" onClick={captureFaceSamples} disabled={isCapturingSamples} className="inline-flex items-center gap-2 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white disabled:opacity-50"><ScanFace className="h-4 w-4" /> {isCapturingSamples ? `Capturing ${sampleProgress}/25...` : 'Capture 25 Samples'}</button>
                          <button type="button" onClick={stopEnrollmentCamera} disabled={isCapturingSamples} className="inline-flex items-center gap-2 rounded-md border border-[#263244] px-3 py-2 text-xs text-[#A5B0BF]"><CameraOff className="h-4 w-4" /> Close Camera</button>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#A5B0BF]">Look straight at the camera, use good lighting, and keep only one face in view. The system needs 25 samples to train the existing face-recognition model.</p>
                  </div>

                  {registrationFeedback && (
                    <div
                      className={`p-3 rounded-lg text-xs leading-relaxed border ${
                        registrationFeedback.type === 'success'
                          ? 'bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30'
                          : 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/30'
                      }`}
                    >
                      {registrationFeedback.message}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmittingUser}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#3B82F6] text-[#F5F7FA] text-xs font-semibold uppercase tracking-wider hover:bg-[#2563EB] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingUser ? 'Submitting to Backend...' : 'Enroll User'}
                  </button>
                </form>

                {/* Registered Users Table */}
                <div className="xl:col-span-3 bg-[#111722] border border-[#263244] rounded-xl flex flex-col">
                  <div className="p-5 border-b border-[#263244] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-[#F5F7FA]">
                      Manage Users &amp; Directory
                    </h2>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#A5B0BF] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, ID, zone..."
                        className="pl-9 pr-3 py-1.5 rounded-lg bg-[#151D29] border border-[#263244] text-sm text-[#F5F7FA] placeholder-[#A5B0BF]/60 focus:outline-none focus:border-[#3B82F6] w-full sm:w-56"
                      />
                    </div>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="p-10 text-center my-auto">
                      <p className="text-sm font-medium text-[#F5F7FA]">
                        {health.connected
                          ? 'No enrolled users match your filter'
                          : 'Awaiting Python/OpenCV Backend'}
                      </p>
                      <p className="text-xs text-[#A5B0BF] mt-1.5 max-w-sm mx-auto leading-relaxed">
                        {health.connected
                          ? 'Use the enrollment form to add an authorized user and generate facial encodings.'
                          : 'Once your Python backend is running, enrolled users from GET /api/users will populate here.'}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#263244] bg-[#151D29] text-xs text-[#A5B0BF] font-medium">
                            <th className="py-3 px-4">User</th>
                            <th className="py-3 px-4">ID</th>
                            <th className="py-3 px-4">Department</th>
                            <th className="py-3 px-4">Access</th>
                            <th className="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#263244]">
                          {filteredUsers.map((user) => (
                            <tr key={user.id} className="hover:bg-[#151D29]/70 transition-colors">
                              <td className="py-3 px-4">
                                <div className="font-medium text-[#F5F7FA]">
                                  {user.fullName}
                                </div>
                                <div className="text-xs text-[#A5B0BF]">{user.email}</div>
                              </td>
                              <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#A5B0BF]">
                                {user.identifier}
                              </td>
                              <td className="py-3 px-4 text-[#A5B0BF]">
                                {user.department || '--'}
                              </td>
                              <td className="py-3 px-4 text-xs font-medium text-[#22D3EE]">
                                {user.accessLevel}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setUserPendingDelete(user)}
                                  aria-label={`Remove ${user.fullName}`}
                                  className="p-1.5 rounded-lg text-[#A5B0BF] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECURITY ALERTS & EMAIL NOTIFICATIONS SECTION */}
          {activeSection === 'security-alerts' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                  Security Alerts &amp; Email Notifications
                </h1>
                <p className="text-sm text-[#A5B0BF] mt-1">
                  Monitor unauthorized access attempts and configure automated
                  administrator email notifications.
                </p>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Alerts Table */}
                <div className="xl:col-span-2 bg-[#111722] border border-[#263244] rounded-xl flex flex-col">
                  <div className="p-5 border-b border-[#263244] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#151D29] border border-[#263244] rounded-lg self-start">
                      {(['All', 'High', 'Medium', 'Low'] as const).map((sev) => (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setAlertSeverityFilter(sev)}
                          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            alertSeverityFilter === sev
                              ? 'bg-[#3B82F6] text-[#F5F7FA]'
                              : 'text-[#A5B0BF] hover:text-[#F5F7FA]'
                          }`}
                        >
                          {sev}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-[#A5B0BF] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={alertSearch}
                        onChange={(e) => setAlertSearch(e.target.value)}
                        placeholder="Filter alerts..."
                        className="pl-9 pr-3 py-1.5 rounded-lg bg-[#151D29] border border-[#263244] text-sm text-[#F5F7FA] placeholder-[#A5B0BF]/60 focus:outline-none focus:border-[#3B82F6] w-full sm:w-52"
                      />
                    </div>
                  </div>

                  {filteredAlerts.length === 0 ? (
                    <div className="p-10 text-center my-auto">
                      <AlertTriangle className="w-6 h-6 text-[#F59E0B] mx-auto mb-2" />
                      <p className="text-sm font-medium text-[#F5F7FA]">
                        {health.connected
                          ? 'No security alerts recorded'
                          : 'Awaiting Python/OpenCV Backend'}
                      </p>
                      <p className="text-xs text-[#A5B0BF] mt-1.5 max-w-sm mx-auto leading-relaxed">
                        {health.connected
                          ? 'No incidents match the current filter.'
                          : 'Security incidents detected by OpenCV (GET /api/alerts) will display here once connected.'}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#263244]">
                      {filteredAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#151D29]/70 transition-colors"
                        >
                          <div>
                            <div className="flex items-center gap-2 text-xs text-[#A5B0BF]">
                              <span
                                className={`font-semibold ${
                                  alert.severity === 'High'
                                    ? 'text-[#EF4444]'
                                    : alert.severity === 'Medium'
                                    ? 'text-[#F59E0B]'
                                    : 'text-[#22D3EE]'
                                }`}
                              >
                                {alert.severity} Priority
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {alert.timestamp}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{alert.zone}</span>
                            </div>
                            <p className="text-sm font-medium text-[#F5F7FA] mt-1">
                              {alert.type} — {alert.description}
                            </p>
                          </div>
                          {alert.resolved ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#22C55E] whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Resolved</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResolveAlert(alert.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#151D29] border border-[#263244] text-xs font-medium text-[#F5F7FA] hover:border-[#3B82F6] whitespace-nowrap cursor-pointer"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Email Notification Settings */}
                <form
                  onSubmit={handleSaveNotifications}
                  className="bg-[#111722] border border-[#263244] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center gap-2.5">
                    <Mail className="w-5 h-5 text-[#22D3EE]" />
                    <h2 className="text-base font-semibold text-[#F5F7FA]">
                      Email Notification Rules
                    </h2>
                  </div>

                  <label className="flex items-center justify-between gap-3 text-sm text-[#F5F7FA] py-1 cursor-pointer">
                    <span>Enable email dispatches</span>
                    <input
                      type="checkbox"
                      checked={notifConfig.enabled}
                      onChange={(e) =>
                        setNotifConfig((prev) => ({
                          ...prev,
                          enabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#3B82F6]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-sm text-[#A5B0BF] py-1 cursor-pointer">
                    <span>Alert on unknown face</span>
                    <input
                      type="checkbox"
                      checked={notifConfig.alertOnUnknownFace}
                      onChange={(e) =>
                        setNotifConfig((prev) => ({
                          ...prev,
                          alertOnUnknownFace: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#3B82F6]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-sm text-[#A5B0BF] py-1 cursor-pointer">
                    <span>Alert on unauthorized zone</span>
                    <input
                      type="checkbox"
                      checked={notifConfig.alertOnUnauthorizedZone}
                      onChange={(e) =>
                        setNotifConfig((prev) => ({
                          ...prev,
                          alertOnUnauthorizedZone: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#3B82F6]"
                    />
                  </label>

                  <div>
                    <label
                      htmlFor="atams-notif-emails"
                      className="block text-xs font-medium text-[#A5B0BF] mb-1"
                    >
                      Recipient Emails (comma-separated)
                    </label>
                    <input
                      id="atams-notif-emails"
                      type="text"
                      value={recipientInput}
                      onChange={(e) => setRecipientInput(e.target.value)}
                      placeholder="security@campus.edu, admin@campus.edu"
                      className={inputClass}
                    />
                    <p className="text-[11px] text-[#A5B0BF] mt-1.5 leading-relaxed">
                      Configure the sender Gmail address and Google App Password in backend/.env. Email alerts are sent for confirmed unknown faces.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-[#A5B0BF] mb-1">
                      <span>Confidence Threshold</span>
                      <span className="font-mono tabular-nums text-[#22D3EE]">
                        {Math.round(notifConfig.minimumConfidenceThreshold * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={0.98}
                      step={0.01}
                      value={notifConfig.minimumConfidenceThreshold}
                      onChange={(e) =>
                        setNotifConfig((prev) => ({
                          ...prev,
                          minimumConfidenceThreshold: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>

                  {notifFeedback && (
                    <p className="text-xs text-[#A5B0BF] bg-[#151D29] border border-[#263244] rounded-lg p-3 leading-relaxed">
                      {notifFeedback}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#3B82F6] text-[#F5F7FA] text-xs font-semibold uppercase tracking-wider hover:bg-[#2563EB] transition-colors cursor-pointer"
                  >
                    Save Notification Settings
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ACCESS HISTORY SECTION */}
          {activeSection === 'access-history' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                    Access History
                  </h1>
                  <p className="text-sm text-[#A5B0BF] mt-1">
                    Chronological audit log of facial recognition verification
                    and entry decisions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#111722] border border-[#263244] text-xs font-semibold uppercase tracking-wider text-[#F5F7FA] hover:border-[#3B82F6] hover:bg-[#151D29] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-[#22D3EE]" />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="bg-[#111722] border border-[#263244] rounded-xl flex flex-col">
                <div className="p-5 border-b border-[#263244] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#151D29] border border-[#263244] rounded-lg self-start">
                    {(['All', 'Granted', 'Denied'] as const).map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => setHistoryDecisionFilter(dec)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          historyDecisionFilter === dec
                            ? 'bg-[#3B82F6] text-[#F5F7FA]'
                            : 'text-[#A5B0BF] hover:text-[#F5F7FA]'
                        }`}
                      >
                        {dec}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[#A5B0BF] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search user, ID, or zone..."
                      className="pl-9 pr-3 py-1.5 rounded-lg bg-[#151D29] border border-[#263244] text-sm text-[#F5F7FA] placeholder-[#A5B0BF]/60 focus:outline-none focus:border-[#3B82F6] w-full sm:w-64"
                    />
                  </div>
                </div>

                {filteredHistory.length === 0 ? (
                  <div className="p-12 text-center">
                    <History className="w-6 h-6 text-[#A5B0BF] mx-auto mb-2" />
                    <p className="text-sm font-medium text-[#F5F7FA]">
                      {health.connected
                        ? 'No access records match your filter'
                        : 'Awaiting Python/OpenCV Backend'}
                    </p>
                    <p className="text-xs text-[#A5B0BF] mt-1.5 max-w-md mx-auto leading-relaxed">
                      {health.connected
                        ? 'Entry events recorded by the recognition pipeline will appear here.'
                        : 'Connect your Python backend (GET /api/access-history) to inspect real entry logs and export audit reports.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#263244] bg-[#151D29] text-xs text-[#A5B0BF] font-medium">
                          <th className="py-3 px-4">Timestamp</th>
                          <th className="py-3 px-4">User</th>
                          <th className="py-3 px-4">Zone</th>
                          <th className="py-3 px-4">Method</th>
                          <th className="py-3 px-4">Confidence</th>
                          <th className="py-3 px-4">Evidence</th>
                          <th className="py-3 px-4 text-right">Decision</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#263244]">
                        {filteredHistory.map((row) => (
                          <tr key={row.id} className="hover:bg-[#151D29]/70 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#A5B0BF]">
                              {row.timestamp}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-medium text-[#F5F7FA]">
                                {row.userName}
                              </span>{' '}
                              <span className="text-xs font-mono text-[#A5B0BF]">
                                ({row.identifier})
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[#A5B0BF]">{row.zone}</td>
                            <td className="py-3 px-4 text-[#A5B0BF]">{row.method}</td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#22D3EE]">
                              {row.confidence !== undefined
                                ? `${(row.confidence * 100).toFixed(1)}%`
                                : '--'}
                            </td>
                            <td className="py-3 px-4">
                              {row.photoUrl ? (
                                <a href={`${getApiBaseUrl()}${row.photoUrl}`} target="_blank" rel="noreferrer" className="text-xs text-[#22D3EE] underline">View photo</a>
                              ) : <span className="text-xs text-[#A5B0BF]">—</span>}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span
                                className={`inline-block text-xs font-semibold px-2 py-0.5 rounded border ${
                                  row.decision === 'Granted'
                                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                                }`}
                              >
                                {row.decision}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS & PYTHON / OPENCV INTEGRATION SECTION */}
          {activeSection === 'integration' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7FA]">
                  Settings &amp; Python / OpenCV Integration
                </h1>
                <p className="text-sm text-[#A5B0BF] mt-1">
                  Connect this React frontend directly to your local or remote
                  Python/OpenCV face-recognition server without rebuilding.
                </p>
              </div>

              <form
                onSubmit={handleSaveBackendUrl}
                className="bg-[#111722] border border-[#263244] rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label
                      htmlFor="atams-backend-url"
                      className="block text-xs font-medium text-[#A5B0BF] mb-1.5"
                    >
                      Python Backend Base URL (or set{' '}
                      <code className="font-mono text-[#22D3EE]">VITE_ATAMS_API_URL</code>)
                    </label>
                    <input
                      id="atams-backend-url"
                      type="url"
                      value={apiUrlInput}
                      onChange={(e) => setApiUrlInput(e.target.value)}
                      placeholder="http://localhost:5000"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#151D29] border border-[#263244] font-mono text-sm text-[#F5F7FA] placeholder-[#A5B0BF]/60 focus:outline-none focus:border-[#3B82F6]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isCheckingHealth}
                    className="px-5 py-2.5 rounded-lg bg-[#3B82F6] text-[#F5F7FA] text-xs font-semibold uppercase tracking-wider hover:bg-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isCheckingHealth ? 'Testing...' : 'Save & Test Connection'}
                  </button>
                </div>

                <div
                  className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                    health.connected
                      ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
                      : 'bg-[#151D29] border-[#263244] text-[#A5B0BF]'
                  }`}
                >
                  <span className="font-semibold text-[#F5F7FA]">Status: </span>
                  {health.message} (Checked at{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(health.checkedAt).toLocaleTimeString()}
                  </span>
                  )
                </div>
              </form>

              {/* Expected Backend Contract */}
              <div className="bg-[#111722] border border-[#263244] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#263244] bg-[#151D29]">
                  <h2 className="text-base font-semibold text-[#F5F7FA]">
                    Expected Python / OpenCV API Endpoints
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#263244] bg-[#151D29]/60 text-xs text-[#A5B0BF] font-medium">
                        <th className="py-3 px-6">Method / Protocol</th>
                        <th className="py-3 px-6">Endpoint</th>
                        <th className="py-3 px-6">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#263244] text-xs">
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          GET
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /api/health
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Returns backend health, active engine name, and camera
                          readiness.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          MJPEG / WS
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /video_feed · {getRecognitionWebSocketUrl()}
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Streams annotated OpenCV frames and real-time face
                          recognition bounding boxes.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          GET / POST
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /api/users
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Lists enrolled users and accepts multipart portrait
                          uploads for facial encoding.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          GET / PATCH
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /api/alerts
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Retrieves unknown-face / unauthorized-zone alerts and
                          marks incidents resolved.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          GET
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /api/access-history
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Returns chronological granted/denied access audit
                          records.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#151D29]/50">
                        <td className="py-3 px-6 font-mono font-semibold text-[#22D3EE]">
                          GET / PUT
                        </td>
                        <td className="py-3 px-6 font-mono text-[#F5F7FA]">
                          /api/notifications
                        </td>
                        <td className="py-3 px-6 text-[#A5B0BF]">
                          Reads and updates SMTP alert recipient rules and
                          confidence thresholds.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dark Confirmation Dialog for User Deletion */}
      {userPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-dialog-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#111722] border border-[#263244] rounded-xl p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3
                id="delete-user-dialog-title"
                className="text-base font-semibold text-[#F5F7FA]"
              >
                Remove Authorized User
              </h3>
              <button
                type="button"
                onClick={() => setUserPendingDelete(null)}
                aria-label="Close confirmation dialog"
                className="text-[#A5B0BF] hover:text-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#A5B0BF] leading-relaxed mb-6">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-[#F5F7FA]">
                {userPendingDelete.fullName}
              </span>{' '}
              ({userPendingDelete.identifier}) from the enrolled biometric
              directory?
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setUserPendingDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#151D29] border border-[#263244] text-xs font-medium text-[#F5F7FA] hover:bg-[#1A2433] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={confirmDeleteUser}
                className="px-4 py-2 rounded-lg bg-[#EF4444] text-[#F5F7FA] text-xs font-semibold uppercase tracking-wider hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeletingUser ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
