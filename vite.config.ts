import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createLocalFileKv, detectLanUrls } from './server/localFileKv';
import { routeSiliconFlowApi, type SiliconFlowEnv } from './server/siliconflowHandlers';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

function readNodeBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function resolvePortFromRequest(req: IncomingMessage, fallbackPort: number): number {
  const hostHeader = req.headers.host || '';
  const match = /:(\d+)$/.exec(hostHeader);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (parsed > 0 && parsed <= 65535) return parsed;
  }
  return fallbackPort;
}

function createSiliconFlowProxyPlugin(env: SiliconFlowEnv): Plugin {
  const localKv = createLocalFileKv(path.join(projectRoot, '.local-kv'));
  let listeningPort = 5173;

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url || '/';
    if (!rawUrl.startsWith('/api/')) {
      next();
      return;
    }

    try {
      const host = req.headers.host || `localhost:${listeningPort}`;
      const url = `http://${host}${rawUrl}`;
      const method = (req.method || 'GET').toUpperCase();
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      }

      const hasBody = method !== 'GET' && method !== 'HEAD';
      const bodyBuffer = hasBody ? await readNodeBody(req) : undefined;
      const webReq = new Request(url, {
        method,
        headers,
        body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
      });

      const reqPort = resolvePortFromRequest(req, listeningPort);
      const reqEnv: SiliconFlowEnv = {
        ...env,
        CATALOG_KV: localKv,
        SYNC_MODE: 'local-lan',
        LAN_URLS: detectLanUrls(reqPort),
      };

      const webRes = await routeSiliconFlowApi(webReq, reqEnv);
      if (!webRes) {
        next();
        return;
      }

      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : '本地 API 代理内部错误',
        }),
      );
    }
  };

  return {
    name: 'siliconflow-api-proxy',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const addr = server.httpServer?.address();
        if (addr && typeof addr === 'object' && addr.port) {
          listeningPort = addr.port;
        }
      });
      server.middlewares.use((req, res, next) => {
        void middleware(req, res, next);
      });
    },
    configurePreviewServer(server) {
      listeningPort = 4173;
      server.httpServer?.once('listening', () => {
        const addr = server.httpServer?.address();
        if (addr && typeof addr === 'object' && addr.port) {
          listeningPort = addr.port;
        }
      });
      server.middlewares.use((req, res, next) => {
        void middleware(req, res, next);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const loaded = loadEnv(mode, projectRoot, '');
  const apiEnv: SiliconFlowEnv = {
    SILICONFLOW_API_KEY: loaded.SILICONFLOW_API_KEY || process.env.SILICONFLOW_API_KEY,
    SILICONFLOW_BASE_URL: loaded.SILICONFLOW_BASE_URL || process.env.SILICONFLOW_BASE_URL,
  };

  return {
    base: './',
    plugins: [react(), tailwindcss(), createSiliconFlowProxyPlugin(apiEnv)],
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
  };
});
