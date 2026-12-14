import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_SHARED_SETTINGS = {
  enableSolids: false,
  enablePumping: false,
  enableWater: true,
  supplements: ['维生素AD', '维生素D3', '益生菌', 'DHA'],
  guideSource: {
    mode: 'default',
    customBaseUrl: '',
    aiBaseUrl: 'https://api.deepseek.com/v1',
    aiApiKey: '',
    aiModel: 'deepseek-chat',
  },
};

function sanitizeSharedSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const { theme: _ignoredTheme, elderMode: _ignoredElderMode, ...rest } = input;
  return {
    ...DEFAULT_SHARED_SETTINGS,
    ...rest,
    supplements: Array.isArray(rest.supplements)
      ? rest.supplements
      : [...DEFAULT_SHARED_SETTINGS.supplements],
    guideSource: {
      ...DEFAULT_SHARED_SETTINGS.guideSource,
      ...(rest.guideSource && typeof rest.guideSource === 'object' ? rest.guideSource : {}),
    },
  };
}

export class BabyDatabase {
  constructor(dataDir = process.env.DATA_DIR || path.resolve('data')) {
    this.dataDir = path.resolve(dataDir);
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.dbPath = path.join(this.dataDir, 'baby.db');
    this.db = new DatabaseSync(this.dbPath);

    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS records (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        date_key TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_records_date_key ON records(date_key);
      CREATE INDEX IF NOT EXISTS idx_records_timestamp ON records(timestamp DESC);

      CREATE TABLE IF NOT EXISTS daily_notes (
        date_key TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);

    const revRow = this.db.prepare('SELECT value_json FROM meta WHERE key = ?').get('revision');
    if (!revRow) {
      this.db
        .prepare('INSERT INTO meta (key, value_json, updated_at) VALUES (?, ?, ?)')
        .run('revision', '0', Date.now());
    }
  }

  _runInTx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  _getMeta(key, fallback = null) {
    const row = this.db.prepare('SELECT value_json FROM meta WHERE key = ?').get(key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value_json);
    } catch {
      return fallback;
    }
  }

  _setMeta(key, value, now = Date.now()) {
    this.db
      .prepare(
        `INSERT INTO meta (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      )
      .run(key, JSON.stringify(value), now);
  }

  _deleteMeta(key) {
    this.db.prepare('DELETE FROM meta WHERE key = ?').run(key);
  }

  getRevision() {
    const val = this._getMeta('revision', 0);
    return typeof val === 'number' ? val : Number(val) || 0;
  }

  _bumpRevision(now = Date.now()) {
    const next = this.getRevision() + 1;
    this._setMeta('revision', next, now);
    return next;
  }

  getFullState() {
    const revision = this.getRevision();
    const profile = this._getMeta('profile', null);
    const rawSettings = this._getMeta('settings', null);
    const settings = rawSettings ? sanitizeSharedSettings(rawSettings) : { ...DEFAULT_SHARED_SETTINGS };
    const activeTimer = this._getMeta('activeTimer', null);

    const recordRows = this.db
      .prepare('SELECT payload_json FROM records ORDER BY timestamp DESC')
      .all();
    const records = [];
    for (const row of recordRows) {
      try {
        records.push(JSON.parse(row.payload_json));
      } catch {
        // skip malformed entry
      }
    }

    const noteRows = this.db
      .prepare('SELECT date_key, content, updated_at FROM daily_notes ORDER BY date_key DESC')
      .all();
    const dailyNotes = noteRows.map((r) => ({
      dateKey: r.date_key,
      content: r.content,
      updatedAt: r.updated_at,
    }));

    return {
      revision,
      profile,
      settings,
      records,
      dailyNotes,
      activeTimer,
    };
  }

  _upsertRecordRaw(record, now = Date.now()) {
    if (!record || typeof record !== 'object' || !record.id || !record.type || !record.dateKey) {
      throw new Error('记录缺少必要字段 (id/type/dateKey)');
    }
    this.db
      .prepare(
        `INSERT INTO records (id, type, date_key, timestamp, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           type = excluded.type,
           date_key = excluded.date_key,
           timestamp = excluded.timestamp,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        String(record.id),
        String(record.type),
        String(record.dateKey),
        Number(record.timestamp) || now,
        JSON.stringify(record),
        now,
      );
  }

  _saveNoteRaw(dateKey, content, now = Date.now()) {
    const text = typeof content === 'string' ? content : '';
    if (!text.trim()) {
      this.db.prepare('DELETE FROM daily_notes WHERE date_key = ?').run(dateKey);
    } else {
      this.db
        .prepare(
          `INSERT INTO daily_notes (date_key, content, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(date_key) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
        )
        .run(dateKey, text, now);
    }
  }

  saveProfile(profile) {
    return this._runInTx(() => {
      const now = Date.now();
      this._setMeta('profile', profile, now);
      const revision = this._bumpRevision(now);
      return { revision, profile };
    });
  }

  saveSettings(settings) {
    return this._runInTx(() => {
      const now = Date.now();
      const cleaned = sanitizeSharedSettings(settings);
      this._setMeta('settings', cleaned, now);
      const revision = this._bumpRevision(now);
      return { revision, settings: cleaned };
    });
  }

  saveActiveTimer(timer) {
    return this._runInTx(() => {
      const now = Date.now();
      if (timer) {
        this._setMeta('activeTimer', timer, now);
      } else {
        this._deleteMeta('activeTimer');
      }
      const revision = this._bumpRevision(now);
      return { revision, activeTimer: timer || null };
    });
  }

  upsertRecord(record) {
    return this._runInTx(() => {
      const now = Date.now();
      this._upsertRecordRaw(record, now);
      const revision = this._bumpRevision(now);
      return { revision, record };
    });
  }

  deleteRecord(id) {
    return this._runInTx(() => {
      const now = Date.now();
      this.db.prepare('DELETE FROM records WHERE id = ?').run(id);
      const revision = this._bumpRevision(now);
      return { revision, id };
    });
  }

  saveDailyNote(dateKey, content) {
    return this._runInTx(() => {
      const now = Date.now();
      this._saveNoteRaw(dateKey, content, now);
      const revision = this._bumpRevision(now);
      return { revision, dateKey, content };
    });
  }

  applyBatchOps(ops) {
    if (!Array.isArray(ops)) {
      throw new Error('ops 必须为数组');
    }
    return this._runInTx(() => {
      const now = Date.now();
      for (const op of ops) {
        if (!op || typeof op !== 'object') continue;
        switch (op.kind) {
          case 'upsert_record':
            if (op.record) this._upsertRecordRaw(op.record, now);
            break;
          case 'delete_record':
            if (op.id) this.db.prepare('DELETE FROM records WHERE id = ?').run(String(op.id));
            break;
          case 'save_profile':
            if (op.profile) this._setMeta('profile', op.profile, now);
            break;
          case 'save_settings':
            if (op.settings) this._setMeta('settings', sanitizeSharedSettings(op.settings), now);
            break;
          case 'save_note':
            if (op.dateKey) this._saveNoteRaw(String(op.dateKey), op.content || '', now);
            break;
          case 'save_timer':
            if (op.timer) this._setMeta('activeTimer', op.timer, now);
            else this._deleteMeta('activeTimer');
            break;
          default:
            break;
        }
      }
      this._bumpRevision(now);
      return this.getFullState();
    });
  }

  importAllData(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('导入数据结构无效');
    }
    return this._runInTx(() => {
      const now = Date.now();
      this.db.exec('DELETE FROM records; DELETE FROM daily_notes;');
      this._deleteMeta('profile');
      this._deleteMeta('settings');
      this._deleteMeta('activeTimer');

      if (payload.profile) {
        this._setMeta('profile', payload.profile, now);
      }
      if (payload.settings) {
        this._setMeta('settings', sanitizeSharedSettings(payload.settings), now);
      }
      if (payload.activeTimer) {
        this._setMeta('activeTimer', payload.activeTimer, now);
      }
      if (Array.isArray(payload.records)) {
        for (const r of payload.records) {
          this._upsertRecordRaw(r, now);
        }
      }
      if (Array.isArray(payload.dailyNotes)) {
        for (const n of payload.dailyNotes) {
          if (n && n.dateKey) {
            this._saveNoteRaw(n.dateKey, n.content || '', n.updatedAt || now);
          }
        }
      }
      this._bumpRevision(now);
      return this.getFullState();
    });
  }

  clearAllData() {
    return this._runInTx(() => {
      const now = Date.now();
      this.db.exec('DELETE FROM records; DELETE FROM daily_notes;');
      this._deleteMeta('profile');
      this._deleteMeta('settings');
      this._deleteMeta('activeTimer');
      this._bumpRevision(now);
      return this.getFullState();
    });
  }

  close() {
    this.db.close();
  }
}
