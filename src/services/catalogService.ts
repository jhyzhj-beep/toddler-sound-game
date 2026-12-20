import {
  GAME_ITEMS,
  THEMES,
  type GameItem,
  type ThemeMeta,
} from '../data/items';
import { buildApiUrl, resolveCatalogImageUrl } from '../utils/apiUrl';
import {
  deleteCustomItem,
  deleteCustomTheme,
  getAllCustomItems,
  getAllCustomThemes,
  putCustomItem,
  putCustomTheme,
  type StoredCustomItem,
  type StoredCustomTheme,
} from './storageService';

export interface LoadedCatalog {
  themes: ThemeMeta[];
  items: GameItem[];
  customThemes: StoredCustomTheme[];
  customItems: StoredCustomItem[];
  revokeUrls: () => void;
}

export function mergeCatalogData(
  builtInThemes: readonly ThemeMeta[],
  builtInItems: readonly GameItem[],
  customThemes: readonly StoredCustomTheme[],
  customItemsWithSrc: readonly GameItem[],
): { themes: ThemeMeta[]; items: GameItem[] } {
  const allItems: GameItem[] = [...builtInItems, ...customItemsWithSrc];

  const getThemeItems = (themeId: string) =>
    themeId === 'all' ? allItems : allItems.filter((item) => item.theme === themeId);

  const buildSubtitle = (themeItems: GameItem[], fallback: string) => {
    if (themeItems.length === 0) return fallback;
    const names = themeItems.slice(0, 4).map((i) => i.zhName);
    return themeItems.length > 4 ? `${names.join('、')}等${themeItems.length}个` : names.join('、');
  };

  const builtInNonAll = builtInThemes.filter((t) => t.id !== 'all');
  const allThemeTemplate = builtInThemes.find((t) => t.id === 'all');

  const resolvedBuiltIn: ThemeMeta[] = builtInNonAll.map((theme) => {
    const themeItems = getThemeItems(theme.id);
    const previewImages = theme.previewIds
      .map((id) => themeItems.find((i) => i.id === id)?.image)
      .filter((src): src is string => Boolean(src));
    if (previewImages.length < 2) {
      for (const item of themeItems) {
        if (!previewImages.includes(item.image)) previewImages.push(item.image);
        if (previewImages.length >= 2) break;
      }
    }
    return {
      ...theme,
      itemCount: themeItems.length,
      previewImages,
      subtitle:
        themeItems.length > 4
          ? `${themeItems.slice(0, 3).map((i) => i.zhName).join('、')}等${themeItems.length}个`
          : theme.subtitle,
    };
  });

  const resolvedCustom: ThemeMeta[] = [];
  for (const ct of customThemes) {
    const themeItems = getThemeItems(ct.id);
    if (themeItems.length === 0) continue;
    resolvedCustom.push({
      id: ct.id,
      zhTitle: ct.zhTitle,
      enTitle: ct.enTitle,
      subtitle: buildSubtitle(themeItems, `${themeItems.length} 个 AI 图案`),
      cardBg: ct.cardBg,
      cardBorder: ct.cardBorder,
      accent: ct.accent,
      previewIds: themeItems.slice(0, 2).map((i) => i.id),
      previewImages: themeItems.slice(0, 2).map((i) => i.image),
      itemCount: themeItems.length,
      isCustom: true,
    });
  }

  const themes: ThemeMeta[] = [...resolvedBuiltIn, ...resolvedCustom];

  if (allThemeTemplate) {
    const previewImages = allThemeTemplate.previewIds
      .map((id) => allItems.find((i) => i.id === id)?.image)
      .filter((src): src is string => Boolean(src));
    themes.push({
      ...allThemeTemplate,
      subtitle: `${allItems.length}个图案大挑战`,
      itemCount: allItems.length,
      previewImages,
    });
  }

  return { themes, items: allItems };
}

interface CloudCatalogResponse {
  enabled?: boolean;
  themes?: StoredCustomTheme[];
  items?: Array<Omit<StoredCustomItem, 'imageBlob'> & { imageUrl: string }>;
  deletedThemeIds?: string[];
  deletedItemIds?: string[];
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

function itemMetaChanged(
  localItem: StoredCustomItem,
  remoteItem: Omit<StoredCustomItem, 'imageBlob'>,
): boolean {
  return (
    localItem.theme !== remoteItem.theme ||
    localItem.zhName !== remoteItem.zhName ||
    localItem.enName !== remoteItem.enName ||
    localItem.zhPrompt !== remoteItem.zhPrompt ||
    localItem.enPrompt !== remoteItem.enPrompt ||
    localItem.zhPraise !== remoteItem.zhPraise ||
    localItem.enPraise !== remoteItem.enPraise ||
    localItem.imagePrompt !== remoteItem.imagePrompt ||
    (localItem.enImagePrompt ?? '') !== (remoteItem.enImagePrompt ?? '')
  );
}

export async function pullCloudCatalogIntoLocal(): Promise<boolean> {
  try {
    const res = await fetch(buildApiUrl('/api/catalog'), { cache: 'no-store' });
    if (!res.ok) return false;
    const data = (await res.json()) as CloudCatalogResponse;
    if (!data.enabled) return false;

    const deletedThemeSet = new Set(data.deletedThemeIds ?? []);
    const deletedItemSet = new Set(data.deletedItemIds ?? []);

    const [localThemes, localItems] = await Promise.all([
      getAllCustomThemes(),
      getAllCustomItems(),
    ]);
    let changed = false;

    // 1. Propagate remote deletions to local IndexedDB
    for (const lt of localThemes) {
      if (deletedThemeSet.has(lt.id)) {
        await deleteCustomTheme(lt.id);
        changed = true;
      }
    }
    for (const li of localItems) {
      if (deletedItemSet.has(li.id) || deletedThemeSet.has(li.theme)) {
        await deleteCustomItem(li.id);
        changed = true;
      }
    }

    const remainingThemes = localThemes.filter((t) => !deletedThemeSet.has(t.id));
    const remainingItems = localItems.filter(
      (i) => !deletedItemSet.has(i.id) && !deletedThemeSet.has(i.theme),
    );
    const localThemeById = new Map(remainingThemes.map((t) => [t.id, t]));
    const localItemById = new Map(remainingItems.map((i) => [i.id, i]));

    const remoteThemes = data.themes ?? [];
    const remoteItems = data.items ?? [];
    const remoteThemeIds = new Set(remoteThemes.map((t) => t.id));
    const remoteItemIds = new Set(remoteItems.map((i) => i.id));

    // 2. Download missing or updated remote themes/items into local IndexedDB
    for (const theme of remoteThemes) {
      if (!theme?.id || deletedThemeSet.has(theme.id)) continue;
      const existing = localThemeById.get(theme.id);
      if (
        !existing ||
        existing.zhTitle !== theme.zhTitle ||
        existing.enTitle !== theme.enTitle
      ) {
        await putCustomTheme(theme);
        changed = true;
      }
    }

    for (const item of remoteItems) {
      if (
        !item?.id ||
        !item?.imageUrl ||
        deletedItemSet.has(item.id) ||
        deletedThemeSet.has(item.theme)
      ) {
        continue;
      }
      const existing = localItemById.get(item.id);
      const { imageUrl: _url, ...rest } = item;

      if (!existing || (item.createdAt ?? 0) > (existing.createdAt ?? 0)) {
        try {
          const imgRes = await fetch(resolveCatalogImageUrl(item.imageUrl), { cache: 'no-store' });
          if (!imgRes.ok) continue;
          const imageBlob = await imgRes.blob();
          await putCustomItem({ ...rest, imageBlob });
          changed = true;
        } catch {
          // Skip failed image gracefully
        }
      } else if (itemMetaChanged(existing, rest)) {
        await putCustomItem({ ...existing, ...rest, imageBlob: existing.imageBlob });
        changed = true;
      }
    }

    // 3. Push any local-only themes/items that aren't on the sync server yet (e.g. pre-existing localhost data)
    for (const lt of remainingThemes) {
      if (remoteThemeIds.has(lt.id)) continue;
      try {
        await fetch(buildApiUrl('/api/catalog/theme'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(lt),
        });
      } catch {
        // Best effort push
      }
    }

    for (const li of remainingItems) {
      if (remoteItemIds.has(li.id)) continue;
      try {
        const imageBase64 = await blobToDataUrl(li.imageBlob);
        const { imageBlob: _blob, ...meta } = li;
        await fetch(buildApiUrl('/api/catalog/item'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...meta, imageBase64 }),
        });
      } catch {
        // Best effort push
      }
    }

    return changed;
  } catch {
    return false;
  }
}

export async function loadCatalog(): Promise<LoadedCatalog> {
  await pullCloudCatalogIntoLocal();
  const [customThemes, customItems] = await Promise.all([
    getAllCustomThemes(),
    getAllCustomItems(),
  ]);

  const objectUrls: string[] = [];
  const customGameItems: GameItem[] = customItems.map((ci) => {
    const url = URL.createObjectURL(ci.imageBlob);
    objectUrls.push(url);
    return {
      id: ci.id,
      theme: ci.theme,
      zhName: ci.zhName,
      enName: ci.enName,
      zhPrompt: ci.zhPrompt,
      enPrompt: ci.enPrompt,
      zhPraise: ci.zhPraise,
      enPraise: ci.enPraise,
      image: url,
      bgTint: ci.bgTint,
      borderTint: ci.borderTint,
      isCustom: true,
      imagePrompt: ci.imagePrompt,
      enImagePrompt: ci.enImagePrompt,
    };
  });

  const { themes, items } = mergeCatalogData(THEMES, GAME_ITEMS, customThemes, customGameItems);

  return {
    themes,
    items,
    customThemes,
    customItems,
    revokeUrls: () => {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    },
  };
}
