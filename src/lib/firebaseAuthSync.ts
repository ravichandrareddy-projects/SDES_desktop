/**
 * SDOES (Strict Discipline Obsessed EGO System)
 * Firebase Auth + Firebase Analytics + Firestore Cloud Device Pairing + Genuine Mobile Verifier
 *
 * Uses official Firebase REST APIs (Identity Toolkit v1, Firestore v1, GA4 Measurement Protocol)
 * so Windows, Linux (Tauri WebView), and Android share identical cloud sync with zero native SDK bloat
 * and zero startup crashes before keys are configured.
 */
import { useEffect, useState } from "react";
import {
  getEffectiveFirebaseConfig,
  isFirebaseConfigured,
  type SdesFirebaseConfig,
} from "./firebaseConfig";
import {
  fetchInstalledApps,
  getHostOsLabel,
  getMobilePairingInfo,
  inTauriShell,
  type MobileInstalledApp,
} from "./tauriApi";

export interface SdesAuthSession {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
  refreshToken: string;
  expiresAtMs: number;
  provider: "password" | "google";
}

export interface MobileAttestationPayload {
  deviceType: string;
  platform: string;
  manufacturer: string;
  brand: string;
  model: string;
  device: string;
  hardware: string;
  sdkInt: number;
  isPhysicalDevice: boolean;
  hasTouchscreen: boolean;
  hasTelephony: boolean;
  hasAccessibilityBlocker: boolean;
  fingerprintHash: string;
  trustScore: number;
  verified: boolean;
}

export interface MobileVerificationVerdict {
  status: "verified_real_phone" | "emulator_unverified" | "spoofed_non_mobile";
  verified: boolean;
  label: string;
  detail: string;
  trustScore: number;
  deviceSummary: string;
}

export interface CloudMobilePeer {
  deviceId: string;
  deviceName: string;
  platform: string;
  lastSeenIso: string;
  lastSeenAgoSecs: number;
  online: boolean;
  blockingActive: boolean;
  mobileApps: MobileInstalledApp[];
  attestation: MobileAttestationPayload | null;
  verdict: MobileVerificationVerdict;
}

export interface FirebaseCloudSnapshot {
  configured: boolean;
  projectId: string;
  user: SdesAuthSession | null;
  authLoading: boolean;
  syncActive: boolean;
  lastCloudSyncAt: number | null;
  cloudError: string | null;
  connectedMobilePeer: CloudMobilePeer | null;
  allMobilePeers: CloudMobilePeer[];
  activeUsersEstimate: number | null;
}

const SESSION_KEY = "sdes_firebase_auth_session_v1";
const DEVICE_ID_KEY = "sdes_desktop_cloud_device_id_v1";

function getOrCreateDesktopDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = `desktop_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return "desktop_sdes_primary";
  }
}

function loadStoredSession(): SdesAuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SdesAuthSession;
    if (parsed && parsed.uid && parsed.idToken && parsed.refreshToken) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: SdesAuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {}
}

/**
 * Verifies that a cloud-synced peer claiming to be a mobile companion is a genuine Android phone
 * (blocks desktop/web spoofing and flags emulators clearly).
 */
export function verifyMobilePeerAttestation(
  raw: MobileAttestationPayload | null | undefined,
  declaredDeviceType?: string,
  declaredPlatform?: string,
): MobileVerificationVerdict {
  const devType = (raw?.deviceType || declaredDeviceType || "").toLowerCase();
  const plat = (raw?.platform || declaredPlatform || "").toLowerCase();

  if (devType !== "mobile" || plat !== "android" || !raw) {
    return {
      status: "spoofed_non_mobile",
      verified: false,
      label: "Rejected: Not a Mobile Device",
      detail: `Peer reported deviceType="${devType || "unknown"}", platform="${plat || "unknown"}". Only verified Android phones can pair as mobile companions.`,
      trustScore: 0,
      deviceSummary: "Unverified non-mobile peer",
    };
  }

  const emulatorSignals = [
    raw.hardware,
    raw.model,
    raw.manufacturer,
    raw.brand,
    raw.device,
  ]
    .join(" ")
    .toLowerCase();

  const looksLikeEmulator =
    !raw.isPhysicalDevice ||
    emulatorSignals.includes("goldfish") ||
    emulatorSignals.includes("ranchu") ||
    emulatorSignals.includes("emulator") ||
    emulatorSignals.includes("sdk_gphone") ||
    emulatorSignals.includes("genymotion") ||
    emulatorSignals.includes("vbox");

  const summary = [raw.manufacturer, raw.model]
    .filter(Boolean)
    .join(" ")
    .trim() || "Android Phone";

  let score = 0;
  if (plat === "android") score += 20;
  if (raw.isPhysicalDevice && !looksLikeEmulator) score += 35;
  if (raw.hasTouchscreen) score += 15;
  if (raw.sdkInt >= 24) score += 10;
  if (raw.fingerprintHash && raw.fingerprintHash.length >= 12) score += 10;
  if (raw.hasTelephony) score += 5;
  if (raw.hasAccessibilityBlocker) score += 5;

  if (looksLikeEmulator || !raw.hasTouchscreen || score < 70) {
    return {
      status: "emulator_unverified",
      verified: false,
      label: "Unverified / Emulator Detected",
      detail: `${summary} (API ${raw.sdkInt || "?"}) did not pass physical Android hardware attestation (score ${score}/100).`,
      trustScore: score,
      deviceSummary: `${summary} • Android API ${raw.sdkInt || "?"}`,
    };
  }

  return {
    status: "verified_real_phone",
    verified: true,
    label: "Verified Real Android Phone",
    detail: `${summary} (API ${raw.sdkInt}) passed hardware, touchscreen & anti-emulator verification (${score}/100).`,
    trustScore: score,
    deviceSummary: `${summary} • Android API ${raw.sdkInt}`,
  };
}

// ── Firestore REST Field Helpers ──

type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { booleanValue: boolean }
  | { nullValue: null };

function fsStr(v: string): FsValue {
  return { stringValue: v };
}
function fsBool(v: boolean): FsValue {
  return { booleanValue: v };
}
function fsInt(v: number): FsValue {
  return { integerValue: String(Math.round(v)) };
}

function readFsStr(fields: Record<string, any> | undefined, key: string, fallback = ""): string {
  const val = fields?.[key];
  if (!val) return fallback;
  if (typeof val.stringValue === "string") return val.stringValue;
  if (typeof val.integerValue === "string") return val.integerValue;
  return fallback;
}

function readFsBool(fields: Record<string, any> | undefined, key: string, fallback = false): boolean {
  const val = fields?.[key];
  if (!val) return fallback;
  return typeof val.booleanValue === "boolean" ? val.booleanValue : fallback;
}

function friendlyFirebaseError(code: string): string {
  switch (code) {
    case "EMAIL_EXISTS":
      return "An account with this email already exists. Try signing in instead.";
    case "INVALID_LOGIN_CREDENTIALS":
    case "INVALID_PASSWORD":
    case "EMAIL_NOT_FOUND":
      return "Invalid email or password.";
    case "WEAK_PASSWORD":
      return "Password should be at least 6 characters.";
    case "INVALID_EMAIL":
      return "Please enter a valid email address.";
    case "USER_DISABLED":
      return "This account has been disabled.";
    case "OPERATION_NOT_ALLOWED":
      return "Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.";
    default:
      return code || "Firebase authentication failed.";
  }
}

class FirebaseCloudSyncController {
  private snapshot: FirebaseCloudSnapshot;
  private listeners = new Set<(s: FirebaseCloudSnapshot) => void>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private deviceId = getOrCreateDesktopDeviceId();

  constructor() {
    const cfg = getEffectiveFirebaseConfig();
    const user = loadStoredSession();
    this.snapshot = {
      configured: isFirebaseConfigured(cfg),
      projectId: cfg.projectId,
      user,
      authLoading: false,
      syncActive: false,
      lastCloudSyncAt: null,
      cloudError: null,
      connectedMobilePeer: null,
      allMobilePeers: [],
      activeUsersEstimate: null,
    };

    if (this.snapshot.configured && this.snapshot.user) {
      this.startCloudLoop();
    }
    if (this.snapshot.configured) {
      void this.trackEvent("app_open", { platform: getHostOsLabel().toLowerCase() });
    }
  }

  getSnapshot(): FirebaseCloudSnapshot {
    return this.snapshot;
  }

  subscribe(fn: (s: FirebaseCloudSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snapshot);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(patch: Partial<FirebaseCloudSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const fn of this.listeners) {
      fn(this.snapshot);
    }
  }

  reloadConfig() {
    const cfg = getEffectiveFirebaseConfig();
    const configured = isFirebaseConfigured(cfg);
    this.emit({
      configured,
      projectId: cfg.projectId,
      cloudError: null,
    });
    if (configured) {
      void this.trackEvent("firebase_config_loaded", { platform: getHostOsLabel().toLowerCase() });
      if (this.snapshot.user) {
        this.startCloudLoop();
      }
    } else {
      this.stopCloudLoop();
    }
  }

  private getConfigOrThrow(): SdesFirebaseConfig {
    const cfg = getEffectiveFirebaseConfig();
    if (!isFirebaseConfigured(cfg)) {
      throw new Error(
        "Firebase is not configured yet. Paste your Firebase Web App keys in sdes_firebase_config.json or below.",
      );
    }
    return cfg;
  }

  async signUpWithEmail(email: string, password: string, displayName?: string): Promise<SdesAuthSession> {
    const cfg = this.getConfigOrThrow();
    this.emit({ authLoading: true, cloudError: null });
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
            returnSecureToken: true,
          }),
        },
      );
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(friendlyFirebaseError(data?.error?.message));
      }

      if (displayName?.trim()) {
        await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(cfg.apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              idToken: data.idToken,
              displayName: displayName.trim(),
              returnSecureToken: false,
            }),
          },
        ).catch(() => {});
      }

      const session: SdesAuthSession = {
        uid: data.localId,
        email: data.email || email.trim(),
        displayName: displayName?.trim() || email.split("@")[0] || "SDOES User",
        idToken: data.idToken,
        refreshToken: data.refreshToken,
        expiresAtMs: Date.now() + Number(data.expiresIn || 3600) * 1000 - 60_000,
        provider: "password",
      };
      saveStoredSession(session);
      this.emit({ user: session, authLoading: false, cloudError: null });
      void this.trackEvent("sign_up", { method: "email", platform: getHostOsLabel().toLowerCase() });
      this.startCloudLoop();
      return session;
    } catch (err: any) {
      const msg = err?.message || "Sign-up failed.";
      this.emit({ authLoading: false, cloudError: msg });
      throw new Error(msg);
    }
  }

  async signInWithEmail(email: string, password: string): Promise<SdesAuthSession> {
    const cfg = this.getConfigOrThrow();
    this.emit({ authLoading: true, cloudError: null });
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
            returnSecureToken: true,
          }),
        },
      );
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(friendlyFirebaseError(data?.error?.message));
      }

      const session: SdesAuthSession = {
        uid: data.localId,
        email: data.email || email.trim(),
        displayName: data.displayName || email.split("@")[0] || "SDOES User",
        idToken: data.idToken,
        refreshToken: data.refreshToken,
        expiresAtMs: Date.now() + Number(data.expiresIn || 3600) * 1000 - 60_000,
        provider: "password",
      };
      saveStoredSession(session);
      this.emit({ user: session, authLoading: false, cloudError: null });
      void this.trackEvent("login", { method: "email", platform: getHostOsLabel().toLowerCase() });
      this.startCloudLoop();
      return session;
    } catch (err: any) {
      const msg = err?.message || "Sign-in failed.";
      this.emit({ authLoading: false, cloudError: msg });
      throw new Error(msg);
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    const cfg = this.getConfigOrThrow();
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestType: "PASSWORD_RESET", email: email.trim() }),
      },
    );
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(friendlyFirebaseError(data?.error?.message));
    }
  }

  signOut(): void {
    this.stopCloudLoop();
    saveStoredSession(null);
    this.emit({
      user: null,
      syncActive: false,
      connectedMobilePeer: null,
      allMobilePeers: [],
      cloudError: null,
    });
  }

  private async ensureFreshToken(): Promise<SdesAuthSession | null> {
    const user = this.snapshot.user;
    if (!user) return null;
    if (Date.now() < user.expiresAtMs) return user;

    const cfg = getEffectiveFirebaseConfig();
    if (!isFirebaseConfigured(cfg)) return null;

    try {
      const resp = await fetch(
        `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(user.refreshToken)}`,
        },
      );
      if (!resp.ok) {
        if (resp.status === 400 || resp.status === 401) {
          this.signOut();
        }
        return null;
      }
      const data = await resp.json();
      const updated: SdesAuthSession = {
        ...user,
        idToken: data.id_token,
        refreshToken: data.refresh_token || user.refreshToken,
        expiresAtMs: Date.now() + Number(data.expires_in || 3600) * 1000 - 60_000,
      };
      saveStoredSession(updated);
      this.emit({ user: updated });
      return updated;
    } catch {
      return user;
    }
  }

  /**
   * Sends a Firebase Analytics / GA4 event using Measurement Protocol (when measurementId + analyticsApiSecret are set).
   */
  async trackEvent(eventName: string, params: Record<string, string | number | boolean> = {}): Promise<void> {
    const cfg = getEffectiveFirebaseConfig();
    if (!cfg.measurementId || !cfg.analyticsApiSecret) return;
    try {
      const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(cfg.measurementId)}&api_secret=${encodeURIComponent(cfg.analyticsApiSecret)}`;
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: this.deviceId,
          user_id: this.snapshot.user?.uid,
          events: [
            {
              name: eventName,
              params: {
                app_name: "SDOES",
                device_role: "desktop",
                ...params,
              },
            },
          ],
        }),
      });
    } catch {
      // Analytics is best-effort and never blocks execution
    }
  }

  startCloudLoop() {
    this.stopCloudLoop();
    this.emit({ syncActive: true });
    void this.syncNow();
    this.pollTimer = setInterval(() => {
      void this.syncNow();
    }, 8000);
  }

  stopCloudLoop() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.emit({ syncActive: false });
  }

  async syncNow(): Promise<void> {
    const cfg = getEffectiveFirebaseConfig();
    if (!isFirebaseConfigured(cfg)) return;
    const session = await this.ensureFreshToken();
    if (!session) return;

    try {
      // 1. Gather desktop LAN info + installed apps to publish to Firestore
      let lanIp = "";
      let lanPort = 4721;
      let lanToken = "";
      let desktopName = `SDOES Desktop (${getHostOsLabel()})`;
      let installedAppNames: string[] = [];

      if (inTauriShell()) {
        try {
          const pair = await getMobilePairingInfo();
          lanIp = pair.localIp || "";
          lanPort = pair.port || 4721;
          lanToken = pair.token || "";
          if (pair.desktopName) desktopName = pair.desktopName;
        } catch {}
        try {
          const apps = await fetchInstalledApps();
          installedAppNames = apps
            .slice(0, 140)
            .map((a) =>
              a.displayName && a.exeName
                ? `${a.displayName} (${a.exeName})`
                : a.exeName || a.displayName,
            )
            .filter(Boolean);
        } catch {}
      }

      const nowIso = new Date().toISOString();
      const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents`;
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.idToken}`,
      };

      // 2. Upsert this desktop's presence & inventory under users/{uid}/devices/{deviceId}
      const desktopDocUrl = `${base}/users/${encodeURIComponent(session.uid)}/devices/${encodeURIComponent(this.deviceId)}`;
      await fetch(desktopDocUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          fields: {
            deviceId: fsStr(this.deviceId),
            deviceType: fsStr("desktop"),
            platform: fsStr(getHostOsLabel().toLowerCase()),
            deviceName: fsStr(desktopName),
            email: fsStr(session.email),
            lanIp: fsStr(lanIp),
            lanPort: fsInt(lanPort),
            lanToken: fsStr(lanToken),
            installedAppsJson: fsStr(JSON.stringify(installedAppNames)),
            lastSeenIso: fsStr(nowIso),
          },
        }),
      });

      // 3. Upsert active-user analytics heartbeat doc (for tracking active SDOES users)
      const analyticsDocUrl = `${base}/sdes_active_sessions/${encodeURIComponent(session.uid)}`;
      await fetch(analyticsDocUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          fields: {
            uid: fsStr(session.uid),
            platform: fsStr(getHostOsLabel().toLowerCase()),
            lastActiveIso: fsStr(nowIso),
          },
        }),
      }).catch(() => {});

      // 4. Fetch all devices under users/{uid}/devices to find verified mobile companions
      const listResp = await fetch(`${base}/users/${encodeURIComponent(session.uid)}/devices`, {
        headers: { Authorization: `Bearer ${session.idToken}` },
      });
      if (!listResp.ok) {
        const errBody = await listResp.json().catch(() => ({}));
        throw new Error(
          errBody?.error?.message ||
            `Firestore returned HTTP ${listResp.status}. Ensure Cloud Firestore is enabled and allows authenticated users to read/write users/{uid}/devices.`,
        );
      }
      const listData = await listResp.json();
      const docs: any[] = Array.isArray(listData?.documents) ? listData.documents : [];

      const mobilePeers: CloudMobilePeer[] = [];
      for (const doc of docs) {
        const fields = doc.fields || {};
        const docDeviceId = readFsStr(fields, "deviceId");
        const devType = readFsStr(fields, "deviceType");
        if (docDeviceId === this.deviceId || devType === "desktop") continue;

        const lastSeenIso = readFsStr(fields, "lastSeenIso");
        const lastSeenMs = lastSeenIso ? Date.parse(lastSeenIso) : 0;
        const agoSecs = lastSeenMs ? Math.max(0, Math.round((Date.now() - lastSeenMs) / 1000)) : 9999;
        const online = agoSecs <= 60;

        let mobileApps: MobileInstalledApp[] = [];
        try {
          const parsedApps = JSON.parse(readFsStr(fields, "downloadedAppsJson", "[]"));
          if (Array.isArray(parsedApps)) mobileApps = parsedApps;
        } catch {}

        let attestation: MobileAttestationPayload | null = null;
        try {
          const rawAtt = readFsStr(fields, "mobileVerificationJson", "");
          if (rawAtt) attestation = JSON.parse(rawAtt);
        } catch {}

        const verdict = verifyMobilePeerAttestation(
          attestation,
          devType,
          readFsStr(fields, "platform"),
        );

        mobilePeers.push({
          deviceId: docDeviceId || "mobile_peer",
          deviceName: readFsStr(fields, "deviceName", "Android Phone"),
          platform: readFsStr(fields, "platform", "android"),
          lastSeenIso,
          lastSeenAgoSecs: agoSecs,
          online,
          blockingActive: readFsBool(fields, "blockingActive", false),
          mobileApps,
          attestation,
          verdict,
        });
      }

      // Prefer an online, verified real Android phone first
      mobilePeers.sort((a, b) => {
        const scoreA = (a.online ? 100 : 0) + (a.verdict.verified ? 50 : 0) - a.lastSeenAgoSecs / 1000;
        const scoreB = (b.online ? 100 : 0) + (b.verdict.verified ? 50 : 0) - b.lastSeenAgoSecs / 1000;
        return scoreB - scoreA;
      });

      const verifiedOnlinePeer =
        mobilePeers.find((p) => p.online && p.verdict.verified) ?? null;

      this.emit({
        lastCloudSyncAt: Date.now(),
        cloudError: null,
        connectedMobilePeer: verifiedOnlinePeer,
        allMobilePeers: mobilePeers,
      });
    } catch (err: any) {
      this.emit({
        cloudError: err?.message || "Cloud sync failed.",
      });
    }
  }
}

export const firebaseCloudSync = new FirebaseCloudSyncController();

export function useFirebaseCloudSync(): FirebaseCloudSnapshot {
  const [snap, setSnap] = useState<FirebaseCloudSnapshot>(() => firebaseCloudSync.getSnapshot());
  useEffect(() => firebaseCloudSync.subscribe(setSnap), []);
  return snap;
}
