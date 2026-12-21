import { GAME_CONFIG } from '../config';
import {
  BGM_PRESETS,
  DEFAULT_BGM_PRESET,
  type BadgeId,
  type BgmPresetId,
  type CharacterId,
  type ImportMergeSummary,
  type LearnerCard,
  type LearnerProfile,
  type PersistedState,
  type SessionLog,
  type StemSubjectFilter,
  type StorageBackendKind,
  type StoryProgressState,
  type StudyScope,
} from '../types';
import {
  backfillDailyStudyLogsFromLegacy,
  clampDailyWordGoal,
  mergeDailyStudyLogs,
  normalizeDailyStudyLogs,
} from './daily-stats';
import { toIsoDate } from './fsrs';

const IDB_STORE_STATE = 'kv';
const IDB_KEY_MAIN = 'state_v1';
const PORTABLE_PROBE_TIMEOUT_MS = 900;

import { pushEddeCloudSave } from './edde-auth-sdk';

const CLOUD_VER_PREFIX = 'lion_city_transfer_cloud_ver_v1:';
let lionCloudUserId: string | null = null;
let lionCloudTimer: number | null = null;
let onLionCloudStatus: ((s: string) => void) | null = null;

export function setLionCloudSync(userId: string | null, onStatus?: (s: string) => void): void {
  lionCloudUserId = userId;
  if (onStatus) onLionCloudStatus = onStatus;
  if (!userId && lionCloudTimer !== null) {
    window.clearTimeout(lionCloudTimer);
    lionCloudTimer = null;
  }
}

export function getLionCloudVersion(userId: string | null = lionCloudUserId): number {
  if (!userId) return 0;
  try {
    return Number(localStorage.getItem(`${CLOUD_VER_PREFIX}${userId}`) || '0') || 0;
  } catch {
    return 0;
  }
}

export function setLionCloudVersion(ver: number, userId: string | null = lionCloudUserId): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${CLOUD_VER_PREFIX}${userId}`, String(ver));
  } catch {
    // ignore
  }
}

export async function pushLionCloudSave(
  state: PersistedState,
  force = false,
): Promise<'ok' | 'conflict' | 'error'> {
  if (!lionCloudUserId) return 'error';
  onLionCloudStatus?.('☁️ 同步中…');
  const expectedVersion = force ? undefined : getLionCloudVersion(lionCloudUserId);
  const res = await pushEddeCloudSave('lion-city-transfer', state, expectedVersion, force);
  if (res.ok) {
    setLionCloudVersion(res.version, lionCloudUserId);
    onLionCloudStatus?.('☁️ 已同步');
    return 'ok';
  }
  if (res.conflict) {
    onLionCloudStatus?.('⚠️ 云端有更新（刷新合并）');
    return 'conflict';
  }
  onLionCloudStatus?.('☁️ 待重试');
  return 'error';
}

function scheduleLionCloudPush(state: PersistedState, backend: StorageBackendKind): void {
  if (!lionCloudUserId || backend === 'portable-file') return;
  if (lionCloudTimer !== null) window.clearTimeout(lionCloudTimer);
  lionCloudTimer = window.setTimeout(() => {
    lionCloudTimer = null;
    void pushLionCloudSave(state);
  }, 1500);
}

interface PortableHealthResponse {
  ok?: boolean;
  app?: string;
  storage?: string;
  savePath?: string;
}

const VALID_BGM_PRESETS = new Set<string>(BGM_PRESETS.map((p) => p.id));

const LEGACY_BGM_MIGRATION: Record<string, BgmPresetId> = {
  baroque: 'morning_piano',
  rainy_lofi: 'cafe_marimba',
  library_harp: 'nylon_breeze',
  soft_rain: 'bamboo_kalimba',
};

export function normalizeBgmPreset(
  rawPreset: unknown,
  legacyBgmMuted?: boolean,
): BgmPresetId {
  if (typeof rawPreset === 'string') {
    if (VALID_BGM_PRESETS.has(rawPreset)) {
      return rawPreset as BgmPresetId;
    }
    if (rawPreset in LEGACY_BGM_MIGRATION) {
      return LEGACY_BGM_MIGRATION[rawPreset];
    }
  }
  return legacyBgmMuted === true ? 'off' : DEFAULT_BGM_PRESET;
}

export function createDefaultStemFilter(): StemSubjectFilter {
  return {
    math: true,
    physics: true,
    chem: true,
    lab: true,
  };
}

export function normalizeStemFilter(raw?: Partial<StemSubjectFilter> | null): StemSubjectFilter {
  if (!raw || typeof raw !== 'object') return createDefaultStemFilter();
  const next: StemSubjectFilter = {
    math: typeof raw.math === 'boolean' ? raw.math : true,
    physics: typeof raw.physics === 'boolean' ? raw.physics : true,
    chem: typeof raw.chem === 'boolean' ? raw.chem : true,
    lab: typeof raw.lab === 'boolean' ? raw.lab : true,
  };
  if (!next.math && !next.physics && !next.chem && !next.lab) {
    return createDefaultStemFilter();
  }
  return next;
}

/**
 * Default profile tailored for China Grade 9 -> Singapore Sec 4 transfer students:
 * Track A + Bridge 650 words ON + Stage 2 Chinese hints ON + English scope (with all 4 STEM subjects ready)!
 */
export function createDefaultProfile(now: Date = new Date()): LearnerProfile {
  const isoNow = now.toISOString();
  const today = toIsoDate(now);
  return {
    schemaVersion: 1,
    createdAt: isoNow,
    updatedAt: isoNow,
    sprintMode: '30d',
    sprintStartDate: today,
    track: 'A',
    includeBridge: true,
    studyScope: 'english',
    stemFilter: createDefaultStemFilter(),
    dailyNewTarget: GAME_CONFIG.sprint.dailyNewTargetByMode['30d'],
    dailyWordGoal: GAME_CONFIG.dailyStats.defaultDailyWordGoal,
    muted: false,
    bgmMuted: false,
    bgmPreset: DEFAULT_BGM_PRESET,
    showCnGlossInStage2: true,
    stageCollapsed: false,
    totalRunsCompleted: 0,
    totalRetrievals: 0,
    currentStreakDays: 0,
    dailyNewIntroduced: {},
    dailyStudyLogs: {},
  };
}

export function createDefaultStoryState(): StoryProgressState {
  return {
    currentCaseIndex: 0,
    completedEpisodeIds: [],
    solvedCaseIds: [],
    endlessCompletedCount: 0,
    stemEpisodesCompleted: 0,
    stemCasesSolved: 0,
    reviewSessionsCompleted: 0,
    spellingCorrectTotal: 0,
    bondXp: {
      weilin: 0,
      aisha: 0,
      marcus: 0,
      mstan: 0,
    },
    unlockedBadges: [],
    campusCoins: 0,
    totalObjections: 0,
    perfectEpisodes: 0,
    bestCombo: 0,
    totalCluesCleared: 0,
  };
}

export function createEmptyPersistedState(now: Date = new Date()): PersistedState {
  return {
    version: 1,
    app: 'lion-city-transfer',
    exportedAt: now.toISOString(),
    profile: createDefaultProfile(now),
    story: createDefaultStoryState(),
    cards: {},
    sessions: [],
  };
}

function isBasicSaveObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  if (obj.version !== 1) return false;
  if (!obj.profile || typeof obj.profile !== 'object') return false;
  if (!obj.cards || typeof obj.cards !== 'object') return false;
  if (!Array.isArray(obj.sessions)) return false;
  return true;
}

/**
 * Normalizes both Lion City Transfer saves AND legacy Signal-Breaker v1-v3 saves cleanly!
 * Legacy saves lacking `story` initialize fresh VN story progress while keeping 100% of FSRS cards.
 */
export function normalizePersistedState(rawInput: Record<string, unknown>): {
  state: PersistedState;
  wasLegacySignalBreaker: boolean;
} {
  const defaults = createDefaultProfile();
  const defaultStory = createDefaultStoryState();
  const prof = (rawInput.profile ?? {}) as Partial<LearnerProfile>;
  const hasStory = Boolean(rawInput.story && typeof rawInput.story === 'object');
  const rawStory = (rawInput.story ?? {}) as Partial<StoryProgressState>;

  const track = prof.track === 'A' || prof.track === 'B' || prof.track === 'C' ? prof.track : 'A';
  const includeBridge =
    typeof prof.includeBridge === 'boolean' ? prof.includeBridge : track === 'A';
  const showCnGlossInStage2 =
    typeof prof.showCnGlossInStage2 === 'boolean' ? prof.showCnGlossInStage2 : track === 'A';
  const stageCollapsed =
    typeof prof.stageCollapsed === 'boolean' ? prof.stageCollapsed : false;
  const studyScope: StudyScope =
    prof.studyScope === 'english' || prof.studyScope === 'stem' || prof.studyScope === 'all'
      ? prof.studyScope
      : 'english';
  const stemFilter = normalizeStemFilter(prof.stemFilter);

  const completedEpisodeIds = Array.isArray(rawStory.completedEpisodeIds)
    ? Array.from(new Set(rawStory.completedEpisodeIds.map(String)))
    : [];
  const solvedCaseIds = Array.isArray(rawStory.solvedCaseIds)
    ? Array.from(new Set(rawStory.solvedCaseIds.map(String)))
    : [];

  const inferredStemEps = completedEpisodeIds.filter(
    (id) => id.startsWith('case-09-') || id.startsWith('case-10-') || id.startsWith('endless-stem-'),
  ).length;
  const inferredStemCases = solvedCaseIds.filter((id) => id === 'case-09' || id === 'case-10').length;

  const rawBond = (rawStory.bondXp ?? {}) as Partial<Record<CharacterId, number>>;
  const story: StoryProgressState = {
    currentCaseIndex: Math.max(0, Number(rawStory.currentCaseIndex ?? 0) || 0),
    completedEpisodeIds,
    solvedCaseIds,
    endlessCompletedCount: Math.max(0, Number(rawStory.endlessCompletedCount ?? 0) || 0),
    stemEpisodesCompleted: Math.max(
      inferredStemEps,
      Math.max(0, Number(rawStory.stemEpisodesCompleted ?? 0) || 0),
    ),
    stemCasesSolved: Math.max(
      inferredStemCases,
      Math.max(0, Number(rawStory.stemCasesSolved ?? 0) || 0),
    ),
    reviewSessionsCompleted: Math.max(0, Number(rawStory.reviewSessionsCompleted ?? 0) || 0),
    spellingCorrectTotal: Math.max(0, Number(rawStory.spellingCorrectTotal ?? 0) || 0),
    bondXp: {
      weilin: Math.max(0, Number(rawBond.weilin ?? 0) || 0),
      aisha: Math.max(0, Number(rawBond.aisha ?? 0) || 0),
      marcus: Math.max(0, Number(rawBond.marcus ?? 0) || 0),
      mstan: Math.max(0, Number(rawBond.mstan ?? 0) || 0),
    },
    unlockedBadges: Array.isArray(rawStory.unlockedBadges)
      ? (Array.from(new Set(rawStory.unlockedBadges)) as BadgeId[])
      : [],
    campusCoins: Math.max(0, Number(rawStory.campusCoins ?? 0) || 0),
    totalObjections: Math.max(0, Number(rawStory.totalObjections ?? 0) || 0),
    perfectEpisodes: Math.max(0, Number(rawStory.perfectEpisodes ?? 0) || 0),
    bestCombo: Math.max(0, Number(rawStory.bestCombo ?? 0) || 0),
    totalCluesCleared: Math.max(0, Number(rawStory.totalCluesCleared ?? 0) || 0),
  };

  const bgmPreset = normalizeBgmPreset(prof.bgmPreset, prof.bgmMuted);
  const bgmMuted = bgmPreset === 'off';
  const dailyWordGoal = clampDailyWordGoal(prof.dailyWordGoal);
  const dailyStudyLogs = normalizeDailyStudyLogs(prof.dailyStudyLogs);

  const state: PersistedState = {
    version: 1,
    app: 'lion-city-transfer',
    exportedAt: typeof rawInput.exportedAt === 'string' ? rawInput.exportedAt : defaults.updatedAt,
    profile: {
      ...defaults,
      ...prof,
      schemaVersion: 1,
      track,
      includeBridge,
      studyScope,
      stemFilter,
      showCnGlossInStage2,
      stageCollapsed,
      dailyWordGoal,
      bgmPreset,
      bgmMuted,
      dailyNewIntroduced: prof.dailyNewIntroduced ?? {},
      dailyStudyLogs,
    },
    story: hasStory ? story : defaultStory,
    cards: (rawInput.cards as Record<string, LearnerCard>) ?? {},
    sessions: Array.isArray(rawInput.sessions) ? (rawInput.sessions as SessionLog[]) : [],
  };

  backfillDailyStudyLogsFromLegacy(state);

  return { state, wasLegacySignalBreaker: !hasStory };
}

function isOpaqueSandboxContext(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location) return false;
    const origin = window.origin ?? window.location.origin;
    if (!origin || origin === 'null') return true;
    if (window.location.protocol === 'file:') return true;
    return false;
  } catch {
    return true;
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function openIdbSafe(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 1200);

      const req = indexedDB.open(GAME_CONFIG.storage.idbName, GAME_CONFIG.storage.idbVersion);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_STATE)) {
          db.createObjectStore(IDB_STORE_STATE);
        }
      };
      req.onsuccess = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(req.result);
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      };
      req.onblocked = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

function readIdb(db: IDBDatabase): Promise<PersistedState | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_STATE, 'readonly');
      const store = tx.objectStore(IDB_STORE_STATE);
      const req = store.get(IDB_KEY_MAIN);
      req.onsuccess = () => {
        const raw = req.result;
        resolve(isBasicSaveObject(raw) ? normalizePersistedState(raw).state : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeIdb(db: IDBDatabase, state: PersistedState): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_STATE, 'readwrite');
      const store = tx.objectStore(IDB_STORE_STATE);
      store.put(state, IDB_KEY_MAIN);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function probeLocalStorage(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probeKey = '__lct_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * 4-Tier Portable & Sandbox-Safe Storage Service for Lion City Transfer:
 * portable-file (userdata/save.json) -> indexeddb -> localstorage -> memory.
 * Seamlessly imports both LCTB1: and legacy Signal-Breaker SG4B1: / save.json backups!
 */
export class StorageService {
  private db: IDBDatabase | null = null;
  private backend: StorageBackendKind = 'memory';
  private isSandboxed = false;
  private portableSavePath: string | null = null;
  private lastSavedAt: string | null = null;
  private latestState: PersistedState | null = null;
  private memoryStore = new Map<string, PersistedState>();
  private beaconListenersBound = false;
  private saveInFlight: Promise<void> = Promise.resolve();

  getBackendKind(): StorageBackendKind {
    return this.backend;
  }

  getIsSandboxed(): boolean {
    return this.isSandboxed;
  }

  getPortableSavePath(): string | null {
    return this.portableSavePath;
  }

  getLastSavedAt(): string | null {
    return this.lastSavedAt;
  }

  async probePortableHealth(healthUrl = './api/health'): Promise<PortableHealthResponse | null> {
    if (isOpaqueSandboxContext()) return null;
    if (typeof window === 'undefined' || !window.location) return null;
    const proto = window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return null;

    const health = await fetchJsonWithTimeout<PortableHealthResponse>(
      healthUrl,
      PORTABLE_PROBE_TIMEOUT_MS,
    );
    if (
      health &&
      health.ok === true &&
      (health.app === 'lion-city-transfer' || health.app === 'signal-breaker-sg4') &&
      health.storage === 'portable-file'
    ) {
      return health;
    }
    return null;
  }

  private async readPortableFile(): Promise<PersistedState | null> {
    const raw = await fetchJsonWithTimeout<unknown>('./api/save', PORTABLE_PROBE_TIMEOUT_MS * 2);
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (obj.exists === false) return null;
    if (isBasicSaveObject(raw)) return normalizePersistedState(raw).state;
    if (obj.state && isBasicSaveObject(obj.state)) return normalizePersistedState(obj.state).state;
    return null;
  }

  private async writePortableFile(state: PersistedState): Promise<boolean> {
    if (typeof fetch !== 'function') return false;
    try {
      const res = await fetch('./api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
        keepalive: true,
      });
      if (!res.ok) return false;
      const body = (await res.json().catch(() => null)) as { savedAt?: string } | null;
      this.lastSavedAt = body?.savedAt ?? new Date().toISOString();
      return true;
    } catch {
      return false;
    }
  }

  private bindFlushListeners(): void {
    if (this.beaconListenersBound || typeof window === 'undefined') return;
    this.beaconListenersBound = true;

    const flushBeacon = () => {
      if (this.backend !== 'portable-file' || !this.latestState) return;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const payload = JSON.stringify(this.latestState);
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('./api/save', blob);
        }
      } catch {
        // Silent no-op on unload
      }
    };

    window.addEventListener('pagehide', flushBeacon);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushBeacon();
      });
    }
  }

  async init(): Promise<{
    backend: StorageBackendKind;
    isSandboxed: boolean;
    portableSavePath: string | null;
    state: PersistedState;
  }> {
    if (isOpaqueSandboxContext()) {
      this.backend = 'memory';
      this.isSandboxed = true;
      this.portableSavePath = null;
      const existing = this.memoryStore.get(IDB_KEY_MAIN);
      const initial = existing ?? createEmptyPersistedState();
      this.memoryStore.set(IDB_KEY_MAIN, initial);
      this.latestState = initial;
      return { backend: this.backend, isSandboxed: true, portableSavePath: null, state: initial };
    }

    const db = await openIdbSafe();
    this.db = db;
    let localState: PersistedState | null = null;
    if (db) localState = await readIdb(db);
    if (!localState && probeLocalStorage()) localState = this.tryReadLocalStorage();

    const health = await this.probePortableHealth();
    if (health) {
      this.backend = 'portable-file';
      this.isSandboxed = false;
      this.portableSavePath = health.savePath ?? 'userdata/save.json';
      this.bindFlushListeners();

      const fileState = await this.readPortableFile();
      let resolved: PersistedState;
      let needsSyncToFile = false;

      if (fileState && localState) {
        resolved = this.mergeImportedState(fileState, localState).merged;
        needsSyncToFile = true;
      } else if (fileState) {
        resolved = fileState;
        this.lastSavedAt = fileState.exportedAt;
      } else if (localState) {
        resolved = localState;
        needsSyncToFile = true;
      } else {
        resolved = createEmptyPersistedState();
        needsSyncToFile = true;
      }

      this.latestState = resolved;
      if (db) await writeIdb(db, resolved);
      if (needsSyncToFile) await this.writePortableFile(resolved);

      return {
        backend: this.backend,
        isSandboxed: false,
        portableSavePath: this.portableSavePath,
        state: resolved,
      };
    }

    if (db) {
      this.backend = 'indexeddb';
      this.isSandboxed = false;
      this.portableSavePath = null;
      const initial = localState ?? createEmptyPersistedState();
      this.latestState = initial;
      await writeIdb(db, initial);
      this.lastSavedAt = initial.exportedAt;
      return { backend: this.backend, isSandboxed: false, portableSavePath: null, state: initial };
    }

    if (probeLocalStorage()) {
      this.backend = 'localstorage';
      this.isSandboxed = false;
      this.portableSavePath = null;
      const initial = localState ?? createEmptyPersistedState();
      this.latestState = initial;
      this.tryWriteLocalStorage(initial);
      this.lastSavedAt = initial.exportedAt;
      return { backend: this.backend, isSandboxed: false, portableSavePath: null, state: initial };
    }

    this.backend = 'memory';
    this.isSandboxed = true;
    this.portableSavePath = null;
    const existing = this.memoryStore.get(IDB_KEY_MAIN);
    const initial = existing ?? createEmptyPersistedState();
    this.memoryStore.set(IDB_KEY_MAIN, initial);
    this.latestState = initial;
    return { backend: this.backend, isSandboxed: true, portableSavePath: null, state: initial };
  }

  private tryReadLocalStorage(): PersistedState | null {
    try {
      const raw = window.localStorage.getItem(GAME_CONFIG.storage.localStorageKey);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isBasicSaveObject(parsed) ? normalizePersistedState(parsed).state : null;
    } catch {
      return null;
    }
  }

  private tryWriteLocalStorage(state: PersistedState): boolean {
    try {
      window.localStorage.setItem(GAME_CONFIG.storage.localStorageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  async saveState(state: PersistedState, options?: { skipCloudPush?: boolean }): Promise<void> {
    const nowIso = new Date().toISOString();
    const stamped: PersistedState = {
      ...state,
      app: 'lion-city-transfer',
      exportedAt: options?.skipCloudPush && state.exportedAt ? state.exportedAt : nowIso,
      profile: {
        ...state.profile,
        updatedAt: options?.skipCloudPush && state.profile.updatedAt ? state.profile.updatedAt : nowIso,
      },
      sessions: state.sessions.slice(-GAME_CONFIG.storage.maxSessionLogs),
    };
    this.latestState = stamped;

    const persistTask = async () => {
      if (this.backend === 'portable-file') {
        if (this.db) await writeIdb(this.db, stamped);
        else if (probeLocalStorage()) this.tryWriteLocalStorage(stamped);
        const ok = await this.writePortableFile(stamped);
        if (ok) return;
      }

      if (this.db) {
        const ok = await writeIdb(this.db, stamped);
        if (ok) {
          this.lastSavedAt = nowIso;
          return;
        }
      }
      if (this.backend === 'localstorage' || probeLocalStorage()) {
        if (this.tryWriteLocalStorage(stamped)) {
          this.lastSavedAt = nowIso;
          return;
        }
      }
      this.memoryStore.set(IDB_KEY_MAIN, stamped);
    };

    this.saveInFlight = this.saveInFlight.then(persistTask, persistTask);
    if (!options?.skipCloudPush) {
      scheduleLionCloudPush(stamped, this.backend);
    }
    return this.saveInFlight;
  }

  async resetAll(): Promise<PersistedState> {
    const fresh = createEmptyPersistedState();
    await this.saveState(fresh);
    return fresh;
  }

  exportBackupJson(state: PersistedState): string {
    return JSON.stringify(
      { ...state, app: 'lion-city-transfer', exportedAt: new Date().toISOString() },
      null,
      2,
    );
  }

  exportTransferCode(state: PersistedState): string {
    const compact = JSON.stringify({
      ...state,
      app: 'lion-city-transfer',
      exportedAt: new Date().toISOString(),
    });
    const bytes = new TextEncoder().encode(compact);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return `LCTB1:${btoa(binary)}`;
  }

  parseBackupPayload(raw: string): { state: PersistedState; wasLegacySignalBreaker: boolean } {
    const trimmed = raw.trim();
    let jsonText = trimmed;
    if (trimmed.startsWith('LCTB1:') || trimmed.startsWith('SG4B1:')) {
      const b64 = trimmed.slice(6).trim();
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      jsonText = new TextDecoder().decode(bytes);
    }

    const parsed: unknown = JSON.parse(jsonText);
    if (!isBasicSaveObject(parsed)) {
      throw new Error('无效的存档格式（支持本游戏 JSON / LCTB1: 以及旧版 Signal-Breaker save.json / SG4B1:）。');
    }
    return normalizePersistedState(parsed);
  }

  mergeImportedState(
    current: PersistedState,
    incoming: PersistedState,
    wasLegacySignalBreaker = false,
  ): { merged: PersistedState; summary: ImportMergeSummary } {
    const mergedCards: Record<string, LearnerCard> = { ...current.cards };
    let cardsAdded = 0;
    let cardsMerged = 0;

    for (const [wordId, inCard] of Object.entries(incoming.cards)) {
      const curCard = mergedCards[wordId];
      if (!curCard) {
        mergedCards[wordId] = inCard;
        cardsAdded += 1;
        continue;
      }
      const curTime = curCard.lastReviewedAt ? new Date(curCard.lastReviewedAt).getTime() : 0;
      const inTime = inCard.lastReviewedAt ? new Date(inCard.lastReviewedAt).getTime() : 0;
      if (inTime > curTime || (inTime === curTime && inCard.reviewCount > curCard.reviewCount)) {
        const mergedConf: Record<string, number> = { ...curCard.confusedWith };
        for (const [k, v] of Object.entries(inCard.confusedWith)) {
          mergedConf[k] = Math.max(mergedConf[k] ?? 0, v);
        }
        mergedCards[wordId] = { ...inCard, confusedWith: mergedConf };
        cardsMerged += 1;
      }
    }

    const sessionMap = new Map<string, SessionLog>();
    for (const s of current.sessions) sessionMap.set(s.id, s);
    let sessionsAdded = 0;
    for (const s of incoming.sessions) {
      if (!sessionMap.has(s.id)) {
        sessionMap.set(s.id, s);
        sessionsAdded += 1;
      }
    }
    const mergedSessions = Array.from(sessionMap.values())
      .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime())
      .slice(-GAME_CONFIG.storage.maxSessionLogs);

    const curProfTime = new Date(current.profile.updatedAt).getTime();
    const inProfTime = new Date(incoming.profile.updatedAt).getTime();
    const chosenProfile =
      wasLegacySignalBreaker
        ? current.profile
        : inProfTime > curProfTime
          ? incoming.profile
          : current.profile;

    const mergedDailyNew: Record<string, string[]> = { ...current.profile.dailyNewIntroduced };
    for (const [day, ids] of Object.entries(incoming.profile.dailyNewIntroduced ?? {})) {
      mergedDailyNew[day] = Array.from(new Set([...(mergedDailyNew[day] ?? []), ...ids]));
    }
    const mergedDailyLogs = mergeDailyStudyLogs(
      current.profile.dailyStudyLogs,
      incoming.profile.dailyStudyLogs,
    );

    // Merge StoryProgressState cleanly (never lose unlocked cases, episodes, bond XP, or badges)
    const curS = current.story;
    const inS = incoming.story;
    const mergedCompletedIds = Array.from(
      new Set([...curS.completedEpisodeIds, ...inS.completedEpisodeIds]),
    );
    const mergedSolvedIds = Array.from(new Set([...curS.solvedCaseIds, ...inS.solvedCaseIds]));
    const mergedStory: StoryProgressState = {
      currentCaseIndex: Math.max(curS.currentCaseIndex, inS.currentCaseIndex),
      completedEpisodeIds: mergedCompletedIds,
      solvedCaseIds: mergedSolvedIds,
      endlessCompletedCount: Math.max(curS.endlessCompletedCount, inS.endlessCompletedCount),
      stemEpisodesCompleted: Math.max(
        curS.stemEpisodesCompleted ?? 0,
        inS.stemEpisodesCompleted ?? 0,
      ),
      stemCasesSolved: Math.max(
        curS.stemCasesSolved ?? 0,
        inS.stemCasesSolved ?? 0,
        mergedSolvedIds.filter((id) => id === 'case-09' || id === 'case-10').length,
      ),
      reviewSessionsCompleted: Math.max(
        curS.reviewSessionsCompleted ?? 0,
        inS.reviewSessionsCompleted ?? 0,
      ),
      spellingCorrectTotal: Math.max(
        curS.spellingCorrectTotal ?? 0,
        inS.spellingCorrectTotal ?? 0,
      ),
      bondXp: {
        weilin: Math.max(curS.bondXp.weilin, inS.bondXp.weilin),
        aisha: Math.max(curS.bondXp.aisha, inS.bondXp.aisha),
        marcus: Math.max(curS.bondXp.marcus, inS.bondXp.marcus),
        mstan: Math.max(curS.bondXp.mstan, inS.bondXp.mstan),
      },
      unlockedBadges: Array.from(new Set([...curS.unlockedBadges, ...inS.unlockedBadges])),
      campusCoins: Math.max(curS.campusCoins, inS.campusCoins),
      totalObjections: Math.max(curS.totalObjections, inS.totalObjections),
      perfectEpisodes: Math.max(curS.perfectEpisodes, inS.perfectEpisodes),
      bestCombo: Math.max(curS.bestCombo, inS.bestCombo),
      totalCluesCleared: Math.max(curS.totalCluesCleared, inS.totalCluesCleared),
    };

    const mergedBgmPreset = normalizeBgmPreset(chosenProfile.bgmPreset, chosenProfile.bgmMuted);
    const merged: PersistedState = {
      version: 1,
      app: 'lion-city-transfer',
      exportedAt: new Date().toISOString(),
      profile: {
        ...chosenProfile,
        bgmPreset: mergedBgmPreset,
        bgmMuted: mergedBgmPreset === 'off',
        studyScope:
          chosenProfile.studyScope === 'english' ||
          chosenProfile.studyScope === 'stem' ||
          chosenProfile.studyScope === 'all'
            ? chosenProfile.studyScope
            : 'english',
        stemFilter: normalizeStemFilter(chosenProfile.stemFilter),
        totalRunsCompleted: Math.max(current.profile.totalRunsCompleted, incoming.profile.totalRunsCompleted),
        totalRetrievals: Math.max(current.profile.totalRetrievals, incoming.profile.totalRetrievals),
        dailyNewIntroduced: mergedDailyNew,
        dailyStudyLogs: mergedDailyLogs,
        dailyWordGoal: clampDailyWordGoal(chosenProfile.dailyWordGoal),
        diagnostic: chosenProfile.diagnostic ?? current.profile.diagnostic ?? incoming.profile.diagnostic,
        updatedAt: new Date().toISOString(),
      },
      story: mergedStory,
      cards: mergedCards,
      sessions: mergedSessions,
    };

    return {
      merged,
      summary: {
        cardsMerged,
        cardsAdded,
        sessionsAdded,
        importedLegacySignalBreaker: wasLegacySignalBreaker,
      },
    };
  }
}
