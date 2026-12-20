import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CloudflareKvBinding } from './siliconflowHandlers';

function keyToFilename(key: string): string {
  return `${encodeURIComponent(key)}.dat`;
}

function toBuffer(value: string | ArrayBuffer | ArrayBufferView): Buffer {
  if (typeof value === 'string') {
    return Buffer.from(value, 'utf8');
  }
  if (value instanceof ArrayBuffer) {
    return Buffer.from(value);
  }
  return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
}

export function createLocalFileKv(storageDir: string): CloudflareKvBinding {
  const resolveFile = (key: string) => path.join(storageDir, keyToFilename(key));

  return {
    async get(key: string, options?: { type?: 'text' | 'json' | 'arrayBuffer' }) {
      const filePath = resolveFile(key);
      let raw: Buffer;
      try {
        raw = await fs.readFile(filePath);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'ENOENT') return null;
        throw err;
      }

      if (options?.type === 'arrayBuffer') {
        return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      }
      const text = raw.toString('utf8');
      if (options?.type === 'json') {
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      }
      return text;
    },

    async put(key: string, value: string | ArrayBuffer | ArrayBufferView) {
      await fs.mkdir(storageDir, { recursive: true });
      const filePath = resolveFile(key);
      const data = toBuffer(value);
      const tmpPath = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;

      await fs.writeFile(tmpPath, data);
      try {
        await fs.rename(tmpPath, filePath);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'EPERM' || code === 'EBUSY' || code === 'EEXIST') {
          await fs.writeFile(filePath, data);
          await fs.rm(tmpPath, { force: true });
          return;
        }
        await fs.rm(tmpPath, { force: true }).catch(() => undefined);
        throw err;
      }
    },

    async delete(key: string) {
      await fs.rm(resolveFile(key), { force: true });
    },
  };
}

const VIRTUAL_IFACE_PATTERN = /vethernet|wsl|docker|vmware|virtualbox|hyper-v|loopback|tailscale|tun|tap/i;

function isPrivateLanIpv4(addr: string): boolean {
  if (/^192\.168\./.test(addr)) return true;
  if (/^10\./.test(addr)) return true;
  const m = /^172\.(\d{1,3})\./.exec(addr);
  if (m) {
    const second = Number.parseInt(m[1], 10);
    return second >= 16 && second <= 31;
  }
  return false;
}

function scoreInterface(name: string, address: string): number {
  const isVirtual = VIRTUAL_IFACE_PATTERN.test(name);
  const is192 = /^192\.168\./.test(address);
  const is10 = /^10\./.test(address);
  const isPrivate = isPrivateLanIpv4(address);

  if (!isVirtual && is192) return 0;
  if (!isVirtual && is10) return 1;
  if (!isVirtual && isPrivate) return 2;
  if (!isVirtual) return 3;
  if (is192 || is10) return 4;
  return 5;
}

export function detectLanUrls(port: number): string[] {
  const safePort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 5173;
  const interfaces = os.networkInterfaces();
  const candidates: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>();

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const info of addrs) {
      const family = info.family;
      if (family !== 'IPv4' || info.internal) continue;
      const addr = info.address.trim();
      if (!addr || addr.startsWith('127.') || addr.startsWith('169.254.')) continue;
      const url = `http://${addr}:${safePort}`;
      if (seen.has(url)) continue;
      seen.add(url);
      candidates.push({ url, score: scoreInterface(name, addr) });
    }
  }

  candidates.sort((a, b) => a.score - b.score || a.url.localeCompare(b.url));
  return candidates.map((c) => c.url);
}
