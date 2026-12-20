import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createLocalFileKv, detectLanUrls } from '../localFileKv';
import { routeSiliconFlowApi } from '../siliconflowHandlers';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'toddler-local-kv-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('localFileKv & detectLanUrls', () => {
  it('persists text, json, and binary values with colon keys on disk', async () => {
    const dir = await makeTempDir();
    const kv = createLocalFileKv(dir);

    expect(await kv.get('catalog:missing')).toBeNull();

    await kv.put('catalog:text', 'hello 宝宝');
    expect(await kv.get('catalog:text', { type: 'text' })).toBe('hello 宝宝');

    await kv.put('catalog:json', JSON.stringify({ id: 'theme_1', zhTitle: '认识家人' }));
    expect(await kv.get('catalog:json', { type: 'json' })).toEqual({
      id: 'theme_1',
      zhTitle: '认识家人',
    });

    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    await kv.put('catalog:img:custom_1', bytes);
    const readBuf = (await kv.get('catalog:img:custom_1', { type: 'arrayBuffer' })) as ArrayBuffer;
    expect(new Uint8Array(readBuf)).toEqual(bytes);

    // Fresh instance pointing at same directory retains data
    const kv2 = createLocalFileKv(dir);
    expect(await kv2.get('catalog:text')).toBe('hello 宝宝');
    expect(await kv2.get('catalog:json', { type: 'json' })).toEqual({
      id: 'theme_1',
      zhTitle: '认识家人',
    });

    await kv2.delete('catalog:text');
    expect(await kv2.get('catalog:text')).toBeNull();
  });

  it('supports full catalog & settings sync lifecycle through routeSiliconFlowApi', async () => {
    const dir = await makeTempDir();
    const kv = createLocalFileKv(dir);
    const env = {
      CATALOG_KV: kv,
      SYNC_MODE: 'local-lan' as const,
      LAN_URLS: ['http://192.168.1.8:5173'],
    };

    const healthRes = await routeSiliconFlowApi(new Request('http://localhost/api/health'), env);
    expect(healthRes?.status).toBe(200);
    const health = (await healthRes!.json()) as {
      cloudSyncAvailable: boolean;
      syncMode: string;
      lanUrls: string[];
    };
    expect(health.cloudSyncAvailable).toBe(true);
    expect(health.syncMode).toBe('local-lan');
    expect(health.lanUrls).toEqual(['http://192.168.1.8:5173']);

    // Create theme
    const themeRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/catalog/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'custom_family',
          zhTitle: '认识家人',
          enTitle: 'My Family',
          cardBg: 'bg-[#E6FAF5]',
          cardBorder: 'border-[#7CD4BE]',
          accent: 'text-[#0D9488]',
        }),
      }),
      env,
    );
    expect(themeRes?.status).toBe(200);

    // Create item with base64 image
    const sampleB64 = Buffer.from([0xff, 0xd8, 0xff, 0x01, 0x02]).toString('base64');
    const itemRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/catalog/item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'custom_dad',
          theme: 'custom_family',
          zhName: '爸爸',
          enName: 'Daddy',
          zhPrompt: '哪一个是爸爸呀？',
          enPrompt: 'Where is Daddy?',
          zhPraise: '太棒啦！',
          enPraise: 'Yay!',
          imagePrompt: 'Daddy',
          bgTint: '#FFF6E8',
          borderTint: '#F4C08A',
          imageBase64: `data:image/jpeg;base64,${sampleB64}`,
        }),
      }),
      env,
    );
    expect(itemRes?.status).toBe(200);

    // Read catalog & image back
    const catalogRes = await routeSiliconFlowApi(new Request('http://localhost/api/catalog'), env);
    const catalog = (await catalogRes!.json()) as {
      enabled: boolean;
      themes: Array<{ id: string; zhTitle: string }>;
      items: Array<{ id: string; zhName: string; imageUrl: string }>;
      deletedThemeIds: string[];
    };
    expect(catalog.enabled).toBe(true);
    expect(catalog.themes.map((t) => t.id)).toEqual(['custom_family']);
    expect(catalog.items.map((i) => i.zhName)).toEqual(['爸爸']);

    const imgRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/catalog/image?id=custom_dad'),
      env,
    );
    expect(imgRes?.status).toBe(200);
    expect(new Uint8Array(await imgRes!.arrayBuffer())).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0x02]),
    );

    // Settings sync
    const saveSettingsRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: 'bilingual',
          cardCount: 3,
          eggInterval: 4,
          soundEnabled: true,
          voiceEnabled: true,
          hintAfterTwoMisses: false,
          hiddenThemeIds: ['fruits'],
        }),
      }),
      env,
    );
    expect(saveSettingsRes?.status).toBe(200);

    const getSettingsRes = await routeSiliconFlowApi(new Request('http://localhost/api/settings'), env);
    const gotSettings = (await getSettingsRes!.json()) as {
      enabled: boolean;
      settings: { language: string; cardCount: number; hiddenThemeIds: string[] };
    };
    expect(gotSettings.enabled).toBe(true);
    expect(gotSettings.settings.language).toBe('bilingual');
    expect(gotSettings.settings.cardCount).toBe(3);
    expect(gotSettings.settings.hiddenThemeIds).toEqual(['fruits']);

    // Delete theme adds tombstone
    const delRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/catalog/theme?id=custom_family', { method: 'DELETE' }),
      env,
    );
    expect(delRes?.status).toBe(200);

    const afterDelRes = await routeSiliconFlowApi(new Request('http://localhost/api/catalog'), env);
    const afterDel = (await afterDelRes!.json()) as {
      themes: unknown[];
      items: unknown[];
      deletedThemeIds: string[];
      deletedItemIds: string[];
    };
    expect(afterDel.themes).toHaveLength(0);
    expect(afterDel.items).toHaveLength(0);
    expect(afterDel.deletedThemeIds).toContain('custom_family');
    expect(afterDel.deletedItemIds).toContain('custom_dad');
  });

  it('returns valid non-loopback IPv4 LAN URLs', () => {
    const urls = detectLanUrls(5173);
    for (const url of urls) {
      expect(url).toMatch(/^http:\/\/\d{1,3}(?:\.\d{1,3}){3}:5173$/);
      expect(url).not.toContain('127.');
      expect(url).not.toContain('169.254.');
    }
  });
});
