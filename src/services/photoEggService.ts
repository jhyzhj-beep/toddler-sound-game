import { DEFAULT_EGG_CAPTION, type EasterEggPhoto } from '../data/items';
import { getAllLocalPhotos } from './storageService';

interface BundledManifest {
  photos?: Array<{
    file: string;
    caption?: string;
  }>;
}

export interface LoadedEggPhotos {
  bundled: EasterEggPhoto[];
  local: EasterEggPhoto[];
  all: EasterEggPhoto[];
  revokeLocalUrls: () => void;
}

export async function fetchBundledPhotos(): Promise<EasterEggPhoto[]> {
  try {
    const res = await fetch('./easter-eggs/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const data = (await res.json()) as BundledManifest;
    if (!Array.isArray(data.photos)) return [];
    return data.photos
      .filter((item) => item && typeof item.file === 'string' && item.file.trim().length > 0)
      .map((item) => ({
        id: `bundled:${item.file}`,
        src: `./easter-eggs/${encodeURIComponent(item.file)}`,
        caption: (item.caption ?? '').trim() || DEFAULT_EGG_CAPTION,
        source: 'bundled' as const,
      }));
  } catch {
    return [];
  }
}

export async function loadAllEggPhotos(): Promise<LoadedEggPhotos> {
  const [bundled, localRecords] = await Promise.all([fetchBundledPhotos(), getAllLocalPhotos()]);

  const localUrls: string[] = [];
  const local: EasterEggPhoto[] = localRecords.map((rec) => {
    const url = URL.createObjectURL(rec.blob);
    localUrls.push(url);
    return {
      id: rec.id,
      src: url,
      caption: rec.caption || DEFAULT_EGG_CAPTION,
      source: 'local' as const,
    };
  });

  return {
    bundled,
    local,
    all: [...local, ...bundled],
    revokeLocalUrls: () => {
      localUrls.forEach((u) => URL.revokeObjectURL(u));
    },
  };
}
