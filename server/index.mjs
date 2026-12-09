import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { BabyDatabase } from './db.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt']);

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('JSON 解析失败'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function safeResolveUnder(rootDir, reqPath) {
  const cleanRel = decodeURIComponent(reqPath).replace(/^\/+/, '');
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, cleanRel);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

function serveFile(req, res, filePath, cacheControl) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const raw = fs.readFileSync(filePath);
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const canGzip = COMPRESSIBLE_EXTS.has(ext) && raw.length >= 512 && acceptEnc.includes('gzip');

  const headers = {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
  };

  if (canGzip) {
    const gz = zlib.gzipSync(raw);
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    res.end(gz);
  } else {
    res.writeHead(200, headers);
    res.end(raw);
  }
  return true;
}

export function createAppServer(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.env.DATA_DIR || path.resolve('data'));
  const distDir = path.resolve(options.distDir || process.env.DIST_DIR || path.resolve('dist'));
  const passcode = String(
    options.passcode !== undefined ? options.passcode : process.env.ACCESS_PASSCODE || '',
  ).trim();

  const db = new BabyDatabase(dataDir);
  const sseClients = new Set();

  function broadcastSync(revision, sourceClientId = '') {
    const payload = JSON.stringify({
      revision,
      sourceClientId,
      ts: Date.now(),
    });
    const frame = `event: sync\ndata: ${payload}\n\n`;
    for (const client of sseClients) {
      try {
        client.res.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const pingInterval = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.res.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  pingInterval.unref();

  function isAuthorized(req, urlObj, isSse = false) {
    if (!passcode) return true;
    const headerCode = String(req.headers['x-passcode'] || '').trim();
    if (headerCode === passcode) return true;
    if (isSse) {
      const queryCode = String(urlObj.searchParams.get('passcode') || '').trim();
      if (queryCode === passcode) return true;
    }
    return false;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const method = req.method || 'GET';
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = urlObj.pathname;
      const clientId = String(req.headers['x-client-id'] || '').trim();

      // Dynamic guide files (public, never strongly cached)
      if (method === 'GET' && pathname.startsWith('/api/guides/')) {
        const subRel = pathname.slice('/api/guides/'.length);
        if (!subRel || subRel.includes('..') || !subRel.endsWith('.json')) {
          sendJson(res, 400, { error: '无效的指南文件请求' });
          return;
        }
        const customGuidePath = safeResolveUnder(path.join(dataDir, 'guides'), subRel);
        const builtGuidePath = safeResolveUnder(path.join(distDir, 'api', 'guides'), subRel);
        const noCache = 'no-cache, no-store, must-revalidate';
        if (customGuidePath && serveFile(req, res, customGuidePath, noCache)) return;
        if (builtGuidePath && serveFile(req, res, builtGuidePath, noCache)) return;
        sendJson(res, 404, { error: '未找到对应月龄指南' });
        return;
      }

      // Health check (public)
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          mode: 'nas-sqlite',
          authRequired: Boolean(passcode),
          revision: db.getRevision(),
          serverTime: Date.now(),
        });
        return;
      }

      // API routes
      if (pathname.startsWith('/api/')) {
        const isSse = pathname === '/api/sync/events';
        if (!isAuthorized(req, urlObj, isSse)) {
          sendJson(res, 401, { error: '需要家庭访问口令', authRequired: true });
          return;
        }

        if (method === 'GET' && pathname === '/api/sync/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
          res.write(
            `event: connected\ndata: ${JSON.stringify({
              revision: db.getRevision(),
              serverTime: Date.now(),
            })}\n\n`,
          );
          const client = { res };
          sseClients.add(client);
          req.on('close', () => {
            sseClients.delete(client);
          });
          return;
        }

        if (method === 'GET' && pathname === '/api/state') {
          sendJson(res, 200, db.getFullState());
          return;
        }

        if (method === 'PUT' && pathname === '/api/profile') {
          const body = await readJsonBody(req);
          const result = db.saveProfile(body);
          broadcastSync(result.revision, clientId);
          sendJson(res, 200, result);
          return;
        }

        if (method === 'PUT' && pathname === '/api/settings') {
          const body = await readJsonBody(req);
          const result = db.saveSettings(body);
          broadcastSync(result.revision, clientId);
          sendJson(res, 200, result);
          return;
        }

        if (method === 'PUT' && pathname === '/api/timer') {
          const body = await readJsonBody(req);
          const result = db.saveActiveTimer(body && body.timer !== undefined ? body.timer : body);
          broadcastSync(result.revision, clientId);
          sendJson(res, 200, result);
          return;
        }

        if (pathname.startsWith('/api/records/')) {
          const id = decodeURIComponent(pathname.slice('/api/records/'.length));
          if (!id) {
            sendJson(res, 400, { error: '缺少记录 id' });
            return;
          }
          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const record = { ...body, id };
            const result = db.upsertRecord(record);
            broadcastSync(result.revision, clientId);
            sendJson(res, 200, result);
            return;
          }
          if (method === 'DELETE') {
            const result = db.deleteRecord(id);
            broadcastSync(result.revision, clientId);
            sendJson(res, 200, result);
            return;
          }
        }

        if (method === 'PUT' && pathname.startsWith('/api/notes/')) {
          const dateKey = decodeURIComponent(pathname.slice('/api/notes/'.length));
          if (!dateKey) {
            sendJson(res, 400, { error: '缺少 dateKey' });
            return;
          }
          const body = await readJsonBody(req);
          const result = db.saveDailyNote(dateKey, typeof body.content === 'string' ? body.content : '');
          broadcastSync(result.revision, clientId);
          sendJson(res, 200, result);
          return;
        }

        if (method === 'POST' && pathname === '/api/sync/batch') {
          const body = await readJsonBody(req);
          const state = db.applyBatchOps(body.ops || []);
          broadcastSync(state.revision, clientId);
          sendJson(res, 200, state);
          return;
        }

        if (method === 'POST' && pathname === '/api/import') {
          const body = await readJsonBody(req);
          const state = db.importAllData(body);
          broadcastSync(state.revision, clientId);
          sendJson(res, 200, state);
          return;
        }

        if (method === 'POST' && pathname === '/api/clear') {
          const state = db.clearAllData();
          broadcastSync(state.revision, clientId);
          sendJson(res, 200, state);
          return;
        }

        sendJson(res, 404, { error: `未知接口: ${method} ${pathname}` });
        return;
      }

      // Static PWA assets from dist/
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const relPath = pathname === '/' ? 'index.html' : pathname;
      const targetPath = safeResolveUnder(distDir, relPath);
      const isNoCacheFile =
        pathname === '/' ||
        pathname === '/index.html' ||
        pathname === '/sw.js' ||
        pathname === '/manifest.webmanifest' ||
        pathname.startsWith('/workbox-');
      const cacheControl = pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : isNoCacheFile
          ? 'no-cache, no-store, must-revalidate'
          : 'public, max-age=3600';

      if (targetPath && serveFile(req, res, targetPath, cacheControl)) {
        return;
      }

      // SPA fallback for routes without explicit file extension
      if (!path.extname(pathname)) {
        const indexPath = path.join(distDir, 'index.html');
        if (serveFile(req, res, indexPath, 'no-cache, no-store, must-revalidate')) {
          return;
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    } catch (err) {
      const status = err && typeof err === 'object' && 'statusCode' in err ? err.statusCode : 500;
      const message = err instanceof Error ? err.message : '服务器内部错误';
      if (!res.headersSent) {
        sendJson(res, status, { error: message });
      }
    }
  });

  async function start(port = Number(process.env.PORT || 3000), host = process.env.HOST || '0.0.0.0') {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        resolve();
      });
    });
    return server.address();
  }

  async function stop() {
    clearInterval(pingInterval);
    for (const client of sseClients) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    await new Promise((resolve) => server.close(() => resolve()));
    db.close();
  }

  return { server, db, start, stop };
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isEntrypoint) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const app = createAppServer();
  app.start(port, host).then((addr) => {
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    console.log(`[baby-grow-server] listening on http://${host}:${actualPort} (dataDir=${app.db.dataDir})`);
  });

  const shutdown = async () => {
    await app.stop();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
