// @vitest-environment node
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServer } from '../../server/index.mjs';

function makeTempDirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'baby-nas-test-'));
  const dataDir = path.join(root, 'data');
  const distDir = path.join(root, 'dist');
  fs.mkdirSync(path.join(distDir, 'api', 'guides'), { recursive: true });
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>宝宝成长记</body></html>');
  fs.writeFileSync(
    path.join(distDir, 'api', 'guides', 'month-1.json'),
    JSON.stringify({ month: 1, stageLabel: '满月期', headline: '42天体检' }),
  );
  return { root, dataDir, distDir };
}

describe('NAS SQLite backend & multi-device sync server', () => {
  const cleanupList: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanupList.length > 0) {
      const fn = cleanupList.pop()!;
      await fn();
    }
  });

  it('persists profile, settings (without theme), records, notes, timer in SQLite and supports offline batch sync + SSE broadcast', async () => {
    const { root, dataDir, distDir } = makeTempDirs();
    const app = createAppServer({ dataDir, distDir });
    const addr = await app.start(0, '127.0.0.1');
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    let closed = false;
    cleanupList.push(async () => {
      if (!closed) {
        closed = true;
        await app.stop();
      }
      fs.rmSync(root, { recursive: true, force: true });
    });

    // 1. Health & dynamic guides
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = await healthRes.json();
    expect(health.ok).toBe(true);
    expect(health.mode).toBe('nas-sqlite');
    expect(health.authRequired).toBe(false);

    const guideRes = await fetch(`${baseUrl}/api/guides/month-1.json`);
    expect(guideRes.status).toBe(200);
    expect(guideRes.headers.get('cache-control')).toContain('no-store');
    const guide = await guideRes.json();
    expect(guide.stageLabel).toBe('满月期');

    // Path traversal blocked
    const badGuideRes = await fetch(`${baseUrl}/api/guides/..%2F..%2Fetc%2Fpasswd`);
    expect(badGuideRes.status).toBe(400);

    // 2. Open SSE listener as device B
    const receivedSyncEvents: { revision: number; sourceClientId: string }[] = [];
    const sseReq = await new Promise<http.ClientRequest>((resolve) => {
      const req = http.get(`${baseUrl}/api/sync/events`, (res) => {
        expect(res.statusCode).toBe(200);
        expect(res.headers['content-type']).toContain('text/event-stream');
        let buffer = '';
        res.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';
          for (const frame of parts) {
            if (frame.includes('event: sync')) {
              const dataLine = frame
                .split('\n')
                .find((l) => l.startsWith('data:'));
              if (dataLine) {
                receivedSyncEvents.push(JSON.parse(dataLine.slice(5).trim()));
              }
            }
          }
        });
        resolve(req);
      });
    });

    // 3. Device A saves profile, settings (with theme that must not leak), and feeding record
    const putProfile = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'device-A' },
      body: JSON.stringify({
        id: 'b1',
        name: '小团子',
        birthDate: '2026-11-09',
        feedingMode: 'mixed',
        createdAt: 1000,
      }),
    });
    expect(putProfile.status).toBe(200);

    const putSettings = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'device-A' },
      body: JSON.stringify({
        enableSolids: false,
        supplements: ['维生素D3'],
        theme: 'dark',
        elderMode: true,
      }),
    });
    expect(putSettings.status).toBe(200);

    const putRec = await fetch(`${baseUrl}/api/records/rec-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'device-A' },
      body: JSON.stringify({
        id: 'rec-1',
        type: 'feeding',
        subType: 'formula',
        amountMl: 90,
        timestamp: 2000,
        dateKey: '2026-12-09',
      }),
    });
    expect(putRec.status).toBe(200);

    // Wait briefly for SSE delivery
    await new Promise((r) => setTimeout(r, 80));
    sseReq.destroy();

    expect(receivedSyncEvents.length).toBeGreaterThanOrEqual(3);
    expect(receivedSyncEvents[receivedSyncEvents.length - 1].sourceClientId).toBe('device-A');

    // 4. Offline batch queue replay from Device B
    const batchRes = await fetch(`${baseUrl}/api/sync/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'device-B' },
      body: JSON.stringify({
        ops: [
          {
            kind: 'upsert_record',
            record: {
              id: 'rec-2',
              type: 'diaper',
              diaperType: 'pee',
              timestamp: 3000,
              dateKey: '2026-12-09',
            },
          },
          {
            kind: 'save_note',
            dateKey: '2026-12-09',
            content: '今天吃奶很顺畅',
          },
          {
            kind: 'save_timer',
            timer: { type: 'sleep', startTime: 4000 },
          },
        ],
      }),
    });
    expect(batchRes.status).toBe(200);
    const batchState = await batchRes.json();
    expect(batchState.records).toHaveLength(2);
    expect(batchState.settings.theme).toBeUndefined();
    expect(batchState.settings.elderMode).toBeUndefined();
    expect(batchState.activeTimer).toEqual({ type: 'sleep', startTime: 4000 });

    // 5. Restart server on same dataDir to verify SQLite persistence
    await app.stop();
    closed = true;

    const app2 = createAppServer({ dataDir, distDir });
    const addr2 = await app2.start(0, '127.0.0.1');
    const port2 = typeof addr2 === 'object' && addr2 ? addr2.port : 0;
    cleanupList.push(async () => {
      await app2.stop();
    });

    const stateAfterRestart = await (await fetch(`http://127.0.0.1:${port2}/api/state`)).json();
    expect(stateAfterRestart.profile.name).toBe('小团子');
    expect(stateAfterRestart.records).toHaveLength(2);
    expect(stateAfterRestart.dailyNotes[0].content).toBe('今天吃奶很顺畅');
    expect(stateAfterRestart.activeTimer).toEqual({ type: 'sleep', startTime: 4000 });
  });

  it('enforces optional ACCESS_PASSCODE on API endpoints while keeping health and guides public', async () => {
    const { root, dataDir, distDir } = makeTempDirs();
    const app = createAppServer({ dataDir, distDir, passcode: 'family2026' });
    const addr = await app.start(0, '127.0.0.1');
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanupList.push(async () => {
      await app.stop();
      fs.rmSync(root, { recursive: true, force: true });
    });

    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    expect(health.authRequired).toBe(true);

    const guide = await fetch(`${baseUrl}/api/guides/month-1.json`);
    expect(guide.status).toBe(200);

    const unauth = await fetch(`${baseUrl}/api/state`);
    expect(unauth.status).toBe(401);

    const wrong = await fetch(`${baseUrl}/api/state`, {
      headers: { 'X-Passcode': 'wrong' },
    });
    expect(wrong.status).toBe(401);

    const ok = await fetch(`${baseUrl}/api/state`, {
      headers: { 'X-Passcode': 'family2026' },
    });
    expect(ok.status).toBe(200);
  });
});
