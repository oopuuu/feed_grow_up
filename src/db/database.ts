import {
  ActiveTimer,
  AppSettings,
  BabyProfile,
  BabyRecord,
  CachedGuideEntry,
  DailyNote,
  DEFAULT_SETTINGS,
  ExportBackupPayload,
  ThemePreference,
} from '../types/baby';

const DB_NAME = 'baby_feed_grow_up_db';
const DB_VERSION = 2;

const STORE_META = 'meta';
const STORE_RECORDS = 'records';
const STORE_DAILY_NOTES = 'dailyNotes';
const STORE_GUIDE_CACHE = 'guideCache';
const STORE_PENDING_OPS = 'pendingOps';

const KEY_PROFILE = 'profile';
const KEY_SETTINGS = 'settings';
const LS_ACTIVE_TIMER = 'baby_active_timer';
const LS_THEME = 'baby_theme';
const LS_ELDER_MODE = 'baby_elder_mode';
const LS_PASSCODE = 'baby_nas_passcode';

export type PendingSyncOpPayload =
  | { kind: 'upsert_record'; record: BabyRecord }
  | { kind: 'delete_record'; id: string }
  | { kind: 'save_profile'; profile: BabyProfile }
  | { kind: 'save_settings'; settings: AppSettings }
  | { kind: 'save_note'; dateKey: string; content: string }
  | { kind: 'save_timer'; timer: ActiveTimer | null };

export type PendingSyncOp = PendingSyncOpPayload & {
  opId?: number;
  createdAt: number;
};

export interface ServerStateSnapshot {
  revision: number;
  profile: BabyProfile | null;
  settings: Partial<AppSettings>;
  records: BabyRecord[];
  dailyNotes: DailyNote[];
  activeTimer: ActiveTimer | null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const recStore = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
        recStore.createIndex('dateKey', 'dateKey', { unique: false });
        recStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DAILY_NOTES)) {
        db.createObjectStore(STORE_DAILY_NOTES, { keyPath: 'dateKey' });
      }
      if (!db.objectStoreNames.contains(STORE_GUIDE_CACHE)) {
        db.createObjectStore(STORE_GUIDE_CACHE, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORE_PENDING_OPS)) {
        db.createObjectStore(STORE_PENDING_OPS, { keyPath: 'opId', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getProfile(): Promise<BabyProfile | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, 'readonly');
  const row = await reqToPromise<{ key: string; value: BabyProfile } | undefined>(
    tx.objectStore(STORE_META).get(KEY_PROFILE),
  );
  return row ? row.value : null;
}

export async function saveProfile(profile: BabyProfile): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ key: KEY_PROFILE, value: profile });
  await txDone(tx);
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, 'readonly');
  const row = await reqToPromise<{ key: string; value: Partial<AppSettings> } | undefined>(
    tx.objectStore(STORE_META).get(KEY_SETTINGS),
  );
  if (!row) {
    return {
      ...DEFAULT_SETTINGS,
      guideSource: { ...DEFAULT_SETTINGS.guideSource },
      elderMode: getStoredElderMode(),
    };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...row.value,
    supplements: row.value.supplements ?? [...DEFAULT_SETTINGS.supplements],
    guideSource: {
      ...DEFAULT_SETTINGS.guideSource,
      ...(row.value.guideSource ?? {}),
    },
    elderMode: row.value.elderMode ?? getStoredElderMode(),
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ key: KEY_SETTINGS, value: settings });
  await txDone(tx);
  syncThemeToStorage(settings.theme);
  syncElderModeToStorage(Boolean(settings.elderMode));
}

export function syncThemeToStorage(theme: ThemePreference): void {
  try {
    localStorage.setItem(LS_THEME, theme);
  } catch {
    // ignore storage errors
  }
}

export function getStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(LS_THEME);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore
  }
  return 'system';
}

export function syncElderModeToStorage(enabled: boolean): void {
  try {
    localStorage.setItem(LS_ELDER_MODE, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getStoredElderMode(): boolean {
  try {
    const val = localStorage.getItem(LS_ELDER_MODE);
    return val === '1' || val === 'true';
  } catch {
    return false;
  }
}

export function getStoredPasscode(): string {
  try {
    return localStorage.getItem(LS_PASSCODE) || '';
  } catch {
    return '';
  }
}

export function saveStoredPasscode(code: string): void {
  try {
    if (!code) {
      localStorage.removeItem(LS_PASSCODE);
    } else {
      localStorage.setItem(LS_PASSCODE, code);
    }
  } catch {
    // ignore
  }
}

export function getActiveTimer(): ActiveTimer | null {
  try {
    const raw = localStorage.getItem(LS_ACTIVE_TIMER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTimer;
    if (parsed && typeof parsed.startTime === 'number' && (parsed.type === 'breast_direct' || parsed.type === 'sleep')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveTimer(timer: ActiveTimer | null): void {
  try {
    if (!timer) {
      localStorage.removeItem(LS_ACTIVE_TIMER);
    } else {
      localStorage.setItem(LS_ACTIVE_TIMER, JSON.stringify(timer));
    }
  } catch {
    // ignore storage errors
  }
}

export async function getRecordsByDate(dateKey: string): Promise<BabyRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const index = tx.objectStore(STORE_RECORDS).index('dateKey');
  const list = await reqToPromise<BabyRecord[]>(index.getAll(dateKey));
  return list.sort((a, b) => b.timestamp - a.timestamp);
}

export async function getRecordsByRange(startDateKey: string, endDateKey: string): Promise<BabyRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const index = tx.objectStore(STORE_RECORDS).index('dateKey');
  const range = IDBKeyRange.bound(startDateKey, endDateKey);
  const list = await reqToPromise<BabyRecord[]>(index.getAll(range));
  return list.sort((a, b) => b.timestamp - a.timestamp);
}

export async function getAllRecords(): Promise<BabyRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const list = await reqToPromise<BabyRecord[]>(tx.objectStore(STORE_RECORDS).getAll());
  return list.sort((a, b) => b.timestamp - a.timestamp);
}

export async function putRecord(record: BabyRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  tx.objectStore(STORE_RECORDS).put(record);
  await txDone(tx);
}

export async function deleteRecord(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  tx.objectStore(STORE_RECORDS).delete(id);
  await txDone(tx);
}

export async function getDailyNote(dateKey: string): Promise<DailyNote | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_DAILY_NOTES, 'readonly');
  const note = await reqToPromise<DailyNote | undefined>(tx.objectStore(STORE_DAILY_NOTES).get(dateKey));
  return note ?? null;
}

export async function saveDailyNote(dateKey: string, content: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_DAILY_NOTES, 'readwrite');
  const store = tx.objectStore(STORE_DAILY_NOTES);
  if (!content.trim()) {
    store.delete(dateKey);
  } else {
    const entry: DailyNote = {
      dateKey,
      content,
      updatedAt: Date.now(),
    };
    store.put(entry);
  }
  await txDone(tx);
}

export async function getAllDailyNotes(): Promise<DailyNote[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_DAILY_NOTES, 'readonly');
  return reqToPromise<DailyNote[]>(tx.objectStore(STORE_DAILY_NOTES).getAll());
}

export async function getCachedGuide(cacheKey: string): Promise<CachedGuideEntry | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_GUIDE_CACHE, 'readonly');
  const entry = await reqToPromise<CachedGuideEntry | undefined>(
    tx.objectStore(STORE_GUIDE_CACHE).get(cacheKey),
  );
  return entry ?? null;
}

export async function saveCachedGuide(entry: CachedGuideEntry): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_GUIDE_CACHE, 'readwrite');
  tx.objectStore(STORE_GUIDE_CACHE).put(entry);
  await txDone(tx);
}

export async function exportAllData(): Promise<ExportBackupPayload> {
  const [profile, settings, records, dailyNotes] = await Promise.all([
    getProfile(),
    getSettings(),
    getAllRecords(),
    getAllDailyNotes(),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile,
    settings,
    records,
    dailyNotes,
  };
}

export async function importAllData(payload: ExportBackupPayload): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_META, STORE_RECORDS, STORE_DAILY_NOTES], 'readwrite');
  const metaStore = tx.objectStore(STORE_META);
  const recStore = tx.objectStore(STORE_RECORDS);
  const noteStore = tx.objectStore(STORE_DAILY_NOTES);

  metaStore.clear();
  recStore.clear();
  noteStore.clear();

  if (payload.profile) {
    metaStore.put({ key: KEY_PROFILE, value: payload.profile });
  }
  if (payload.settings) {
    metaStore.put({ key: KEY_SETTINGS, value: payload.settings });
    syncThemeToStorage(payload.settings.theme);
    syncElderModeToStorage(Boolean(payload.settings.elderMode ?? getStoredElderMode()));
  }
  for (const r of payload.records || []) {
    recStore.put(r);
  }
  for (const n of payload.dailyNotes || []) {
    noteStore.put(n);
  }

  await txDone(tx);
}

export async function clearAllData(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_META, STORE_RECORDS, STORE_DAILY_NOTES, STORE_GUIDE_CACHE, STORE_PENDING_OPS],
    'readwrite',
  );
  tx.objectStore(STORE_META).clear();
  tx.objectStore(STORE_RECORDS).clear();
  tx.objectStore(STORE_DAILY_NOTES).clear();
  tx.objectStore(STORE_GUIDE_CACHE).clear();
  tx.objectStore(STORE_PENDING_OPS).clear();
  await txDone(tx);
  saveActiveTimer(null);
}

export async function enqueuePendingOp(op: PendingSyncOpPayload): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PENDING_OPS, 'readwrite');
  const item: PendingSyncOp = { ...op, createdAt: Date.now() };
  tx.objectStore(STORE_PENDING_OPS).add(item);
  await txDone(tx);
}

export async function getPendingOps(): Promise<PendingSyncOp[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_PENDING_OPS, 'readonly');
  const list = await reqToPromise<PendingSyncOp[]>(tx.objectStore(STORE_PENDING_OPS).getAll());
  return list.sort((a, b) => (a.opId ?? 0) - (b.opId ?? 0));
}

export async function clearPendingOps(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PENDING_OPS, 'readwrite');
  tx.objectStore(STORE_PENDING_OPS).clear();
  await txDone(tx);
}

export async function replaceLocalMirror(state: ServerStateSnapshot): Promise<AppSettings> {
  const localTheme = getStoredTheme();
  const localElderMode = getStoredElderMode();
  const mergedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(state.settings || {}),
    supplements: state.settings?.supplements ?? [...DEFAULT_SETTINGS.supplements],
    guideSource: {
      ...DEFAULT_SETTINGS.guideSource,
      ...(state.settings?.guideSource ?? {}),
    },
    theme: localTheme,
    elderMode: localElderMode,
  };

  const db = await openDb();
  const tx = db.transaction([STORE_META, STORE_RECORDS, STORE_DAILY_NOTES], 'readwrite');
  const metaStore = tx.objectStore(STORE_META);
  const recStore = tx.objectStore(STORE_RECORDS);
  const noteStore = tx.objectStore(STORE_DAILY_NOTES);

  metaStore.clear();
  recStore.clear();
  noteStore.clear();

  if (state.profile) {
    metaStore.put({ key: KEY_PROFILE, value: state.profile });
  }
  metaStore.put({ key: KEY_SETTINGS, value: mergedSettings });

  for (const r of state.records || []) {
    recStore.put(r);
  }
  for (const n of state.dailyNotes || []) {
    noteStore.put(n);
  }

  await txDone(tx);
  saveActiveTimer(state.activeTimer ?? null);
  return mergedSettings;
}
