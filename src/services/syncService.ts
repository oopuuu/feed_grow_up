import {
  clearPendingOps,
  enqueuePendingOp,
  getPendingOps,
  getStoredPasscode,
  PendingSyncOpPayload,
  ServerStateSnapshot,
} from '../db/database';
import type { ExportBackupPayload } from '../types/baby';
import { createRecordId } from '../utils/time';

export const CLIENT_ID = createRecordId('cli');

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'auth_required' | 'local_only';

export interface HealthCheckResult {
  available: boolean;
  authRequired: boolean;
  revision: number;
}

export type FetchStateResult =
  | { ok: true; state: ServerStateSnapshot }
  | { ok: false; authRequired: boolean; error: string };

export interface MutationSyncResult {
  synced: boolean;
  authRequired?: boolean;
  revision?: number;
  state?: ServerStateSnapshot;
  queuedCount: number;
}

function buildHeaders(passcode?: string, includeJson = false): Record<string, string> {
  const code = (passcode !== undefined ? passcode : getStoredPasscode()).trim();
  const headers: Record<string, string> = {
    'X-Client-Id': CLIENT_ID,
  };
  if (code) {
    headers['X-Passcode'] = code;
  }
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

export async function checkSyncHealth(): Promise<HealthCheckResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch('/api/health', {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { available: false, authRequired: false, revision: 0 };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { available: false, authRequired: false, revision: 0 };
    }
    const data = await res.json();
    if (!data || data.ok !== true || data.mode !== 'nas-sqlite') {
      return { available: false, authRequired: false, revision: 0 };
    }
    return {
      available: true,
      authRequired: Boolean(data.authRequired),
      revision: Number(data.revision) || 0,
    };
  } catch {
    return { available: false, authRequired: false, revision: 0 };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchServerState(passcode?: string): Promise<FetchStateResult> {
  try {
    const res = await fetch('/api/state', {
      cache: 'no-store',
      headers: buildHeaders(passcode, false),
    });
    if (res.status === 401) {
      return { ok: false, authRequired: true, error: '家庭访问口令错误或未输入' };
    }
    if (!res.ok) {
      return { ok: false, authRequired: false, error: `服务器响应错误 (${res.status})` };
    }
    const state = (await res.json()) as ServerStateSnapshot;
    return { ok: true, state };
  } catch (err) {
    return {
      ok: false,
      authRequired: false,
      error: err instanceof Error ? err.message : '无法连接 NAS 同步服务',
    };
  }
}

async function sendSingleOp(op: PendingSyncOpPayload, passcode?: string): Promise<Response> {
  switch (op.kind) {
    case 'upsert_record':
      return fetch(`/api/records/${encodeURIComponent(op.record.id)}`, {
        method: 'PUT',
        headers: buildHeaders(passcode, true),
        body: JSON.stringify(op.record),
      });
    case 'delete_record':
      return fetch(`/api/records/${encodeURIComponent(op.id)}`, {
        method: 'DELETE',
        headers: buildHeaders(passcode, false),
      });
    case 'save_profile':
      return fetch('/api/profile', {
        method: 'PUT',
        headers: buildHeaders(passcode, true),
        body: JSON.stringify(op.profile),
      });
    case 'save_settings': {
      const { theme: _omitTheme, ...shared } = op.settings;
      return fetch('/api/settings', {
        method: 'PUT',
        headers: buildHeaders(passcode, true),
        body: JSON.stringify(shared),
      });
    }
    case 'save_note':
      return fetch(`/api/notes/${encodeURIComponent(op.dateKey)}`, {
        method: 'PUT',
        headers: buildHeaders(passcode, true),
        body: JSON.stringify({ content: op.content }),
      });
    case 'save_timer':
      return fetch('/api/timer', {
        method: 'PUT',
        headers: buildHeaders(passcode, true),
        body: JSON.stringify({ timer: op.timer }),
      });
  }
}

export async function flushPendingQueue(passcode?: string): Promise<MutationSyncResult> {
  const ops = await getPendingOps();
  if (ops.length === 0) {
    return { synced: true, queuedCount: 0 };
  }

  try {
    const sanitizedOps = ops.map((op) => {
      if (op.kind === 'save_settings') {
        const { theme: _omitTheme, ...shared } = op.settings;
        return { ...op, settings: shared };
      }
      return op;
    });

    const res = await fetch('/api/sync/batch', {
      method: 'POST',
      headers: buildHeaders(passcode, true),
      body: JSON.stringify({ ops: sanitizedOps }),
    });

    if (res.status === 401) {
      return { synced: false, authRequired: true, queuedCount: ops.length };
    }
    if (!res.ok) {
      return { synced: false, queuedCount: ops.length };
    }
    const state = (await res.json()) as ServerStateSnapshot;
    await clearPendingOps();
    return { synced: true, revision: state.revision, state, queuedCount: 0 };
  } catch {
    return { synced: false, queuedCount: ops.length };
  }
}

export async function syncMutation(
  op: PendingSyncOpPayload,
  passcode?: string,
): Promise<MutationSyncResult> {
  const existing = await getPendingOps();
  if (existing.length > 0) {
    await enqueuePendingOp(op);
    return flushPendingQueue(passcode);
  }

  try {
    const res = await sendSingleOp(op, passcode);
    if (res.status === 401) {
      await enqueuePendingOp(op);
      return { synced: false, authRequired: true, queuedCount: 1 };
    }
    if (!res.ok) {
      await enqueuePendingOp(op);
      return { synced: false, queuedCount: 1 };
    }
    const data = await res.json();
    return {
      synced: true,
      revision: typeof data?.revision === 'number' ? data.revision : undefined,
      queuedCount: 0,
    };
  } catch {
    await enqueuePendingOp(op);
    return { synced: false, queuedCount: 1 };
  }
}

export async function pushImportToServer(
  payload: ExportBackupPayload,
  passcode?: string,
): Promise<FetchStateResult> {
  try {
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: buildHeaders(passcode, true),
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      return { ok: false, authRequired: true, error: '家庭访问口令错误' };
    }
    if (!res.ok) {
      return { ok: false, authRequired: false, error: `导入同步失败 (${res.status})` };
    }
    const state = (await res.json()) as ServerStateSnapshot;
    await clearPendingOps();
    return { ok: true, state };
  } catch (err) {
    return {
      ok: false,
      authRequired: false,
      error: err instanceof Error ? err.message : '导入同步网络失败',
    };
  }
}

export async function clearServerData(passcode?: string): Promise<FetchStateResult> {
  try {
    const res = await fetch('/api/clear', {
      method: 'POST',
      headers: buildHeaders(passcode, true),
      body: '{}',
    });
    if (res.status === 401) {
      return { ok: false, authRequired: true, error: '家庭访问口令错误' };
    }
    if (!res.ok) {
      return { ok: false, authRequired: false, error: `清空同步失败 (${res.status})` };
    }
    const state = (await res.json()) as ServerStateSnapshot;
    await clearPendingOps();
    return { ok: true, state };
  } catch (err) {
    return {
      ok: false,
      authRequired: false,
      error: err instanceof Error ? err.message : '清空同步网络失败',
    };
  }
}

export function subscribeSyncStream(
  passcode: string,
  onRemoteSync: (revision: number) => void,
  onStatusChange: (connected: boolean) => void,
): () => void {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }
  const qs = passcode.trim() ? `?passcode=${encodeURIComponent(passcode.trim())}` : '';
  const es = new EventSource(`/api/sync/events${qs}`);

  const handleConnected = () => {
    onStatusChange(true);
  };

  const handleSync = (evt: MessageEvent) => {
    try {
      const data = JSON.parse(evt.data || '{}') as {
        revision?: number;
        sourceClientId?: string;
      };
      if (data.sourceClientId && data.sourceClientId === CLIENT_ID) {
        return;
      }
      onRemoteSync(Number(data.revision) || 0);
    } catch {
      onRemoteSync(0);
    }
  };

  es.addEventListener('connected', handleConnected);
  es.addEventListener('sync', handleSync);
  es.onopen = () => onStatusChange(true);
  es.onerror = () => onStatusChange(false);

  return () => {
    es.removeEventListener('connected', handleConnected);
    es.removeEventListener('sync', handleSync);
    es.close();
  };
}
