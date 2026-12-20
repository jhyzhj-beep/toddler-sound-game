import {
  GAME_ITEMS,
  THEMES,
  type GameItem,
  type ThemeMeta,
} from '../data/items';
import {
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
}

export async function pullCloudCatalogIntoLocal(): Promise<boolean> {
  try {
    const res = await fetch('./api/catalog', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = (await res.json()) as CloudCatalogResponse;
    if (!data.enabled) return false;

    const [localThemes, localItems] = await Promise.all([
      getAllCustomThemes(),
      getAllCustomItems(),
    ]);
    const localThemeIds = new Set(localThemes.map((t) => t.id));
    const localItemIds = new Set(localItems.map((i) => i.id));
    let changed = false;

    for (const theme of data.themes ?? []) {
      if (!theme?.id || localThemeIds.has(theme.id)) continue;
      await putCustomTheme(theme);
      changed = true;
    }

    for (const item of data.items ?? []) {
      if (!item?.id || !item?.imageUrl || localItemIds.has(item.id)) continue;
      try {
        const imgRes = await fetch(item.imageUrl);
        if (!imgRes.ok) continue;
        const imageBlob = await imgRes.blob();
        const { imageUrl: _url, ...rest } = item;
        await putCustomItem({ ...rest, imageBlob });
        changed = true;
      } catch {
        // Skip failed image gracefully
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
