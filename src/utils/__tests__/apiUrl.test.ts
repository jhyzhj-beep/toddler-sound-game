import { afterEach, describe, expect, it } from 'vitest';
import {
  buildApiUrl,
  getCloudApiOrigin,
  resolveCatalogImageUrl,
  setCloudApiOrigin,
} from '../apiUrl';

const store = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, val: string) => {
    store.set(key, val);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
};

afterEach(() => {
  store.clear();
  delete (globalThis as { window?: unknown }).window;
});

describe('apiUrl helpers', () => {
  it('uses relative paths when no cloud origin is configured', () => {
    (globalThis as { window?: unknown }).window = { localStorage: mockLocalStorage };
    expect(getCloudApiOrigin()).toBe('');
    expect(buildApiUrl('/api/catalog')).toBe('./api/catalog');
    expect(resolveCatalogImageUrl('./api/catalog/image?id=1')).toBe('./api/catalog/image?id=1');
  });

  it('prefixes absolute cloud origin cleanly when configured', () => {
    (globalThis as { window?: unknown }).window = { localStorage: mockLocalStorage };
    setCloudApiOrigin('https://toddler.example.workers.dev///');
    expect(getCloudApiOrigin()).toBe('https://toddler.example.workers.dev');
    expect(buildApiUrl('/api/settings')).toBe('https://toddler.example.workers.dev/api/settings');
    expect(resolveCatalogImageUrl('./api/catalog/image?id=abc')).toBe(
      'https://toddler.example.workers.dev/api/catalog/image?id=abc',
    );
  });
});
