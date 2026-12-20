import type { GameItem, GameSettings, LanguageMode } from '../data/items';
import { buildApiUrl } from '../utils/apiUrl';
import { convertAudioBlobToWavDataUri } from '../utils/audioWavEncoder';
import { compressImageFile } from '../utils/imageCompressor';
import {
  buildClonedAudioKey,
  clearClonedAudioByVoice,
  getAllCustomItems,
  getAllCustomThemes,
  getClonedAudio,
  getCustomItemById,
  putClonedAudio,
  putCustomItem,
  putCustomTheme,
  type StoredCustomItem,
  type StoredCustomTheme,
} from './storageService';

export interface ApiHealthStatus {
  ok: boolean;
  serverKeyConfigured: boolean;
  cfAiAvailable?: boolean;
  cloudSyncAvailable?: boolean;
  syncMode?: 'local-lan' | 'cloudflare-kv' | 'none';
  lanUrls?: string[];
  baseUrl?: string;
}

export interface GeneratedDraftItem {
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  imagePrompt: string;
  enImagePrompt?: string;
  bgTint: string;
  borderTint: string;
}

const CUSTOM_THEME_PALETTES = [
  { cardBg: 'bg-[#E6FAF5]', cardBorder: 'border-[#7CD4BE]', accent: 'text-[#0D9488]' },
  { cardBg: 'bg-[#FFF3E0]', cardBorder: 'border-[#F7B977]', accent: 'text-[#C2410C]' },
  { cardBg: 'bg-[#EEF2FF]', cardBorder: 'border-[#A5B4FC]', accent: 'text-[#4338CA]' },
  { cardBg: 'bg-[#FCE7F3]', cardBorder: 'border-[#F9A8D4]', accent: 'text-[#BE185D]' },
  { cardBg: 'bg-[#FEFCE8]', cardBorder: 'border-[#FDE047]', accent: 'text-[#A16207]' },
];

function buildAuthHeaders(settings?: GameSettings): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings?.siliconFlowApiKey?.trim()) {
    headers['X-SiliconFlow-Key'] = settings.siliconFlowApiKey.trim();
  }
  return headers;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) return data.error;
  } catch {
    // ignore
  }
  return `请求失败（HTTP ${res.status}）`;
}

export async function checkApiHealth(settings?: GameSettings): Promise<ApiHealthStatus> {
  try {
    const res = await fetch(buildApiUrl('/api/health'), {
      cache: 'no-store',
      headers: settings?.siliconFlowApiKey ? { 'X-SiliconFlow-Key': settings.siliconFlowApiKey } : undefined,
    });
    if (!res.ok) return { ok: false, serverKeyConfigured: false };
    return (await res.json()) as ApiHealthStatus;
  } catch {
    return { ok: false, serverKeyConfigured: false };
  }
}

export interface ConnectionTestResult {
  ok: boolean;
  keySource: 'header' | 'server' | 'none';
  error?: string;
}

export async function testApiConnection(settings?: GameSettings): Promise<ConnectionTestResult> {
  try {
    const res = await fetch(buildApiUrl('/api/test-connection'), {
      method: 'POST',
      headers: buildAuthHeaders(settings),
    });
    return (await res.json()) as ConnectionTestResult;
  } catch {
    return { ok: false, keySource: 'none', error: '无法连接本地/云端代理接口，请检查网络。' };
  }
}

export async function getOrSynthesizeClonedSpeech(
  text: string,
  voiceUri: string,
  settings: GameSettings,
): Promise<Blob> {
  const trimmed = text.trim();
  const cacheKey = buildClonedAudioKey(voiceUri, trimmed);
  const cached = await getClonedAudio(cacheKey);
  if (cached) return cached.blob;

  const res = await fetch(buildApiUrl('/api/voice/speak'), {
    method: 'POST',
    headers: buildAuthHeaders(settings),
    body: JSON.stringify({
      text: trimmed,
      voiceUri,
      speed: 0.9,
    }),
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  const blob = await res.blob();
  if (blob.size > 0) {
    await putClonedAudio(voiceUri, trimmed, blob);
  }
  return blob;
}

export async function fetchGeneratedImageBlob(
  prompt: string,
  settings: GameSettings,
  enPrompt?: string,
): Promise<Blob> {
  const res = await fetch(buildApiUrl('/api/generate-image'), {
    method: 'POST',
    headers: buildAuthHeaders(settings),
    body: JSON.stringify({
      prompt,
      enPrompt,
      imageModel: settings.imageModel,
      aiProvider: settings.aiProvider,
    }),
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  const rawBlob = await res.blob();
  const file = new File([rawBlob], 'ai-card.jpg', { type: rawBlob.type || 'image/jpeg' });
  try {
    return await compressImageFile(file, 512, 0.84);
  } catch {
    return rawBlob;
  }
}

export interface GenerateThemePackOptions {
  targetThemeId: string; // existing theme id or 'new'
  themeName: string;
  count: number;
  existingItems: readonly GameItem[];
  settings: GameSettings;
  synthesizeVoice: boolean;
  onProgress?: (msg: string, step: number, total: number) => void;
}

export async function generateThemePack(
  opts: GenerateThemePackOptions,
): Promise<{ themeId: string; addedCount: number }> {
  const { targetThemeId, themeName, count, existingItems, settings, synthesizeVoice, onProgress } = opts;

  const existingForTheme =
    targetThemeId === 'new'
      ? []
      : existingItems.filter((item) => item.theme === targetThemeId);
  const existingNames = existingForTheme.flatMap((i) => [i.zhName, i.enName]);

  const totalSteps = 1 + count * (synthesizeVoice && settings.clonedVoiceUri ? 2 : 1);
  let step = 0;

  onProgress?.(`正在构思「${themeName}」题目与绘本提示词…`, step, totalSteps);

  const itemsRes = await fetch(buildApiUrl('/api/generate-items'), {
    method: 'POST',
    headers: buildAuthHeaders(settings),
    body: JSON.stringify({
      themeName,
      count,
      existingNames,
      llmModel: settings.llmModel,
      aiProvider: settings.aiProvider,
    }),
  });

  if (!itemsRes.ok) {
    throw new Error(await readErrorMessage(itemsRes));
  }

  const itemsPayload = (await itemsRes.json()) as {
    themeEnTitle: string;
    items: GeneratedDraftItem[];
  };

  step += 1;

  let resolvedThemeId = targetThemeId;
  if (resolvedThemeId === 'new') {
    resolvedThemeId = `custom-${Date.now().toString(36)}`;
    const palette =
      CUSTOM_THEME_PALETTES[Math.floor(Math.random() * CUSTOM_THEME_PALETTES.length)];
    const newThemeRecord: StoredCustomTheme = {
      id: resolvedThemeId,
      zhTitle: themeName.trim(),
      enTitle: itemsPayload.themeEnTitle || themeName.trim(),
      cardBg: palette.cardBg,
      cardBorder: palette.cardBorder,
      accent: palette.accent,
      createdAt: Date.now(),
    };
    await putCustomTheme(newThemeRecord);
    void syncThemeToCloud(newThemeRecord);
  }

  let addedCount = 0;
  const shouldSpeak = Boolean(
    synthesizeVoice && settings.clonedVoiceUri && settings.clonedVoiceEnabled,
  );

  for (let i = 0; i < itemsPayload.items.length; i++) {
    const draft = itemsPayload.items[i];
    onProgress?.(
      `正在绘制卡通插画（${i + 1}/${itemsPayload.items.length}）：${draft.zhName}`,
      step,
      totalSteps,
    );

    const imageBlob = await fetchGeneratedImageBlob(
      draft.imagePrompt,
      settings,
      draft.enImagePrompt,
    );
    const id = `ai-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`;
    const record: StoredCustomItem = {
      id,
      theme: resolvedThemeId,
      zhName: draft.zhName,
      enName: draft.enName,
      zhPrompt: draft.zhPrompt,
      enPrompt: draft.enPrompt,
      zhPraise: draft.zhPraise,
      enPraise: draft.enPraise,
      imagePrompt: draft.imagePrompt,
      enImagePrompt: draft.enImagePrompt,
      imageBlob,
      bgTint: draft.bgTint,
      borderTint: draft.borderTint,
      createdAt: Date.now() + i,
    };
    await putCustomItem(record);
    void syncItemToCloud(record);
    addedCount += 1;
    step += 1;

    if (shouldSpeak && settings.clonedVoiceUri) {
      onProgress?.(
        `正在用你的音色合成提问（${i + 1}/${itemsPayload.items.length}）：${draft.zhName}`,
        step,
        totalSteps,
      );
      try {
        await getOrSynthesizeClonedSpeech(draft.zhPrompt, settings.clonedVoiceUri, settings);
        await getOrSynthesizeClonedSpeech(draft.zhPraise, settings.clonedVoiceUri, settings);
        if (settings.language === 'en' || settings.language === 'bilingual') {
          await getOrSynthesizeClonedSpeech(draft.enPrompt, settings.clonedVoiceUri, settings);
        }
      } catch {
        // Non-fatal: item image and text are already saved; TTS will fall back gracefully
      }
      step += 1;
    }
  }

  onProgress?.(`完成！已添加 ${addedCount} 张新卡片`, totalSteps, totalSteps);
  return { themeId: resolvedThemeId, addedCount };
}

export async function regenerateCardImage(
  itemId: string,
  settings: GameSettings,
): Promise<void> {
  const existing = await getCustomItemById(itemId);
  if (!existing) throw new Error('找不到该自定义卡片');
  const nextBlob = await fetchGeneratedImageBlob(
    existing.imagePrompt,
    settings,
    existing.enImagePrompt,
  );
  const updated: StoredCustomItem = { ...existing, imageBlob: nextBlob };
  await putCustomItem(updated);
  void syncItemToCloud(updated);
}

export async function addManualCard(opts: {
  targetThemeId: string;
  newThemeName?: string;
  zhName: string;
  enName?: string;
  file: File;
}): Promise<{ themeId: string; itemId: string }> {
  const zh = opts.zhName.trim();
  if (!zh) throw new Error('请输入图案中文名称');
  const en = (opts.enName || zh).trim();

  let resolvedThemeId = opts.targetThemeId;
  if (resolvedThemeId === 'new') {
    const tName = (opts.newThemeName || '').trim();
    if (!tName) throw new Error('请输入新主题名称');
    resolvedThemeId = `custom-${Date.now().toString(36)}`;
    const palette =
      CUSTOM_THEME_PALETTES[Math.floor(Math.random() * CUSTOM_THEME_PALETTES.length)];
    const newTheme: StoredCustomTheme = {
      id: resolvedThemeId,
      zhTitle: tName,
      enTitle: tName,
      cardBg: palette.cardBg,
      cardBorder: palette.cardBorder,
      accent: palette.accent,
      createdAt: Date.now(),
    };
    await putCustomTheme(newTheme);
    void syncThemeToCloud(newTheme);
  }

  const imageBlob = await compressImageFile(opts.file, 512, 0.85);
  const itemId = `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const item: StoredCustomItem = {
    id: itemId,
    theme: resolvedThemeId,
    zhName: zh,
    enName: en,
    zhPrompt: `哪一个是${zh}呀？`,
    enPrompt: `Where is the ${en.toLowerCase()}?`,
    zhPraise: `太棒啦！这就是${zh}！`,
    enPraise: `Yay! That is the ${en.toLowerCase()}!`,
    imagePrompt: zh,
    imageBlob,
    bgTint: '#FFF6E8',
    borderTint: '#F4C08A',
    createdAt: Date.now(),
  };
  await putCustomItem(item);
  void syncItemToCloud(item);
  return { themeId: resolvedThemeId, itemId };
}

// ---------- Cloud Sync & Portable Pack Export/Import ----------

export function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('编码图片失败'));
    };
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

export function dataUriToBlob(dataUri: string): Blob {
  const [meta, b64] = dataUri.split(',');
  const mimeMatch = meta?.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(b64 || dataUri);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function syncThemeToCloud(theme: StoredCustomTheme): Promise<void> {
  try {
    await fetch(buildApiUrl('/api/catalog/theme'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(theme),
    });
  } catch {
    // Best-effort sync
  }
}

export async function deleteThemeFromCloud(id: string): Promise<void> {
  try {
    await fetch(buildApiUrl(`/api/catalog/theme?id=${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
  } catch {
    // Best-effort sync
  }
}

export async function syncItemToCloud(item: StoredCustomItem): Promise<void> {
  try {
    const imageDataUri = await blobToDataUri(item.imageBlob);
    await fetch(buildApiUrl('/api/catalog/item'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: item.id,
        theme: item.theme,
        zhName: item.zhName,
        enName: item.enName,
        zhPrompt: item.zhPrompt,
        enPrompt: item.enPrompt,
        zhPraise: item.zhPraise,
        enPraise: item.enPraise,
        imagePrompt: item.imagePrompt,
        enImagePrompt: item.enImagePrompt,
        bgTint: item.bgTint,
        borderTint: item.borderTint,
        createdAt: item.createdAt,
        imageBase64: imageDataUri,
      }),
    });
  } catch {
    // Best-effort sync
  }
}

export async function deleteItemFromCloud(id: string): Promise<void> {
  try {
    await fetch(buildApiUrl(`/api/catalog/item?id=${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
  } catch {
    // Best-effort sync
  }
}

// ---------- Cloud Settings Sync (non-private game settings only) ----------

export interface CloudGameSettingsPayload {
  language: GameSettings['language'];
  cardCount: GameSettings['cardCount'];
  eggInterval: number;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  hintAfterTwoMisses: boolean;
  hiddenThemeIds: string[];
  updatedAt?: number;
}

export async function pullCloudSettings(): Promise<CloudGameSettingsPayload | null> {
  try {
    const res = await fetch(buildApiUrl('/api/settings'), { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      enabled?: boolean;
      settings?: CloudGameSettingsPayload | null;
    };
    if (!data.enabled || !data.settings) return null;
    return data.settings;
  } catch {
    return null;
  }
}

export async function pushCloudSettings(settings: GameSettings): Promise<void> {
  try {
    const payload: CloudGameSettingsPayload = {
      language: settings.language,
      cardCount: settings.cardCount,
      eggInterval: settings.eggInterval,
      soundEnabled: settings.soundEnabled,
      voiceEnabled: settings.voiceEnabled,
      hintAfterTwoMisses: settings.hintAfterTwoMisses,
      hiddenThemeIds: settings.hiddenThemeIds ?? [],
    };
    await fetch(buildApiUrl('/api/settings'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Best-effort sync
  }
}

// ---------- Batch Custom Theme Import & Card Editing ----------

export interface BatchCardInput {
  file: File;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
}

const CARD_PASTELS = [
  { bgTint: '#FFF6E8', borderTint: '#F4C08A' },
  { bgTint: '#FFECEE', borderTint: '#F49EA7' },
  { bgTint: '#E9F5FF', borderTint: '#8FC8F5' },
  { bgTint: '#ECF9F0', borderTint: '#95CFA8' },
  { bgTint: '#F4ECFF', borderTint: '#C3A6EA' },
  { bgTint: '#FFFBE2', borderTint: '#F0D066' },
];

export async function saveCustomThemeBatch(opts: {
  targetThemeId: string;
  newThemeZhTitle?: string;
  newThemeEnTitle?: string;
  rows: BatchCardInput[];
  onProgress?: (done: number, total: number, label: string) => void;
}): Promise<{ themeId: string; savedCount: number }> {
  const validRows = opts.rows.filter((r) => r.zhName.trim());
  if (validRows.length === 0) {
    throw new Error('请至少填写一张卡片的正确答案（中文名）。');
  }

  let resolvedThemeId = opts.targetThemeId;
  if (resolvedThemeId === 'new') {
    const title = (opts.newThemeZhTitle || '').trim();
    if (!title) throw new Error('请输入新主题的中文名称。');
    resolvedThemeId = `custom-${Date.now().toString(36)}`;
    const palette =
      CUSTOM_THEME_PALETTES[Math.floor(Math.random() * CUSTOM_THEME_PALETTES.length)];
    const newTheme: StoredCustomTheme = {
      id: resolvedThemeId,
      zhTitle: title,
      enTitle: (opts.newThemeEnTitle || title).trim(),
      cardBg: palette.cardBg,
      cardBorder: palette.cardBorder,
      accent: palette.accent,
      createdAt: Date.now(),
    };
    await putCustomTheme(newTheme);
    await syncThemeToCloud(newTheme);
  }

  let savedCount = 0;
  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    const zh = row.zhName.trim();
    const en = (row.enName || zh).trim();
    opts.onProgress?.(i, validRows.length, `正在保存并同步（${i + 1}/${validRows.length}）：${zh}`);

    const imageBlob = await compressImageFile(row.file, 512, 0.85);
    const palette = CARD_PASTELS[i % CARD_PASTELS.length];
    const item: StoredCustomItem = {
      id: `custom-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      theme: resolvedThemeId,
      zhName: zh,
      enName: en,
      zhPrompt: row.zhPrompt.trim() || `哪一个是${zh}呀？`,
      enPrompt: row.enPrompt.trim() || `Where is the ${en.toLowerCase()}?`,
      zhPraise: row.zhPraise.trim() || `太棒啦！这就是${zh}！`,
      enPraise: row.enPraise.trim() || `Yay! That is the ${en.toLowerCase()}!`,
      imagePrompt: zh,
      imageBlob,
      bgTint: palette.bgTint,
      borderTint: palette.borderTint,
      createdAt: Date.now() + i,
    };
    await putCustomItem(item);
    await syncItemToCloud(item);
    savedCount += 1;
  }

  opts.onProgress?.(validRows.length, validRows.length, `已完成！共保存 ${savedCount} 张卡片`);
  return { themeId: resolvedThemeId, savedCount };
}

export async function updateCustomCard(opts: {
  id: string;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  newImageFile?: File;
}): Promise<void> {
  const existing = await getCustomItemById(opts.id);
  if (!existing) throw new Error('找不到该卡片');
  const zh = opts.zhName.trim();
  if (!zh) throw new Error('中文名不能为空');
  const en = (opts.enName || zh).trim();
  const imageBlob = opts.newImageFile
    ? await compressImageFile(opts.newImageFile, 512, 0.85)
    : existing.imageBlob;

  const updated: StoredCustomItem = {
    ...existing,
    zhName: zh,
    enName: en,
    zhPrompt: opts.zhPrompt.trim() || `哪一个是${zh}呀？`,
    enPrompt: opts.enPrompt.trim() || `Where is the ${en.toLowerCase()}?`,
    zhPraise: opts.zhPraise.trim() || `太棒啦！这就是${zh}！`,
    enPraise: opts.enPraise.trim() || `Yay! That is the ${en.toLowerCase()}!`,
    imageBlob,
  };
  await putCustomItem(updated);
  await syncItemToCloud(updated);
}

interface ExportedPack {
  version: 1;
  exportedAt: number;
  themes: StoredCustomTheme[];
  items: Array<Omit<StoredCustomItem, 'imageBlob'> & { imageDataUri: string }>;
}

export async function pushAllLocalCatalogToCloud(): Promise<{
  themesSynced: number;
  itemsSynced: number;
}> {
  const [themes, items] = await Promise.all([
    getAllCustomThemes(),
    getAllCustomItems(),
  ]);
  for (const theme of themes) {
    await syncThemeToCloud(theme);
  }
  for (const item of items) {
    await syncItemToCloud(item);
  }
  return { themesSynced: themes.length, itemsSynced: items.length };
}

export async function exportCatalogPack(): Promise<{
  blob: Blob;
  themeCount: number;
  itemCount: number;
}> {
  const [themes, items] = await Promise.all([
    getAllCustomThemes(),
    getAllCustomItems(),
  ]);
  const serializedItems = await Promise.all(
    items.map(async (item) => {
      const { imageBlob, ...rest } = item;
      return {
        ...rest,
        imageDataUri: await blobToDataUri(imageBlob),
      };
    }),
  );
  const payload: ExportedPack = {
    version: 1,
    exportedAt: Date.now(),
    themes,
    items: serializedItems,
  };
  return {
    blob: new Blob([JSON.stringify(payload)], { type: 'application/json' }),
    themeCount: themes.length,
    itemCount: serializedItems.length,
  };
}

export async function importCatalogPack(file: File): Promise<{
  themesAdded: number;
  itemsAdded: number;
}> {
  const raw = await file.text();
  const parsed = JSON.parse(raw) as Partial<ExportedPack>;
  if (!Array.isArray(parsed.themes) || !Array.isArray(parsed.items)) {
    throw new Error('图库包文件格式不正确，请选择导出的 .json 文件。');
  }

  let themesAdded = 0;
  for (const theme of parsed.themes) {
    if (!theme?.id || !theme?.zhTitle) continue;
    await putCustomTheme(theme);
    void syncThemeToCloud(theme);
    themesAdded += 1;
  }

  let itemsAdded = 0;
  for (const item of parsed.items) {
    if (!item?.id || !item?.zhName || !item?.imageDataUri) continue;
    const { imageDataUri, ...rest } = item;
    const record: StoredCustomItem = {
      ...rest,
      imageBlob: dataUriToBlob(imageDataUri),
    };
    await putCustomItem(record);
    void syncItemToCloud(record);
    itemsAdded += 1;
  }

  return { themesAdded, itemsAdded };
}

export async function cloneParentVoice(opts: {
  audioBlob: Blob;
  text: string;
  customName: string;
  settings: GameSettings;
}): Promise<{ uri: string; customName: string }> {
  const { audioBlob, text, customName, settings } = opts;
  const { dataUri, durationSec } = await convertAudioBlobToWavDataUri(audioBlob, 16000);
  if (durationSec < 2) {
    throw new Error('录音太短啦，建议录制 6～12 秒清晰人声。');
  }

  const res = await fetch(buildApiUrl('/api/voice/clone'), {
    method: 'POST',
    headers: buildAuthHeaders(settings),
    body: JSON.stringify({
      audioDataUri: dataUri,
      text: text.trim(),
      customName,
    }),
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  return (await res.json()) as { uri: string; customName: string };
}

export async function deleteParentClonedVoice(
  uri: string,
  settings: GameSettings,
): Promise<void> {
  try {
    await fetch(buildApiUrl('/api/voice/delete'), {
      method: 'POST',
      headers: buildAuthHeaders(settings),
      body: JSON.stringify({ uri }),
    });
  } catch {
    // Best-effort remote deletion
  }
  await clearClonedAudioByVoice(uri);
}

export async function prewarmClonedVoices(
  items: readonly GameItem[],
  language: LanguageMode,
  voiceUri: string,
  settings: GameSettings,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<{ generated: number; skipped: number }> {
  const tasks: Array<{ text: string; label: string }> = [];
  for (const item of items) {
    if (language === 'zh' || language === 'bilingual') {
      tasks.push({ text: item.zhPrompt, label: `${item.zhName}提问` });
      tasks.push({ text: item.zhPraise, label: `${item.zhName}表扬` });
    }
    if (language === 'en' || language === 'bilingual') {
      tasks.push({ text: item.enPrompt, label: `${item.enName} Question` });
    }
  }

  let generated = 0;
  let skipped = 0;

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    const cacheKey = buildClonedAudioKey(voiceUri, task.text);
    const existing = await getClonedAudio(cacheKey);
    if (existing) {
      skipped += 1;
      onProgress?.(i + 1, tasks.length, `已缓存：${task.label}`);
      continue;
    }

    onProgress?.(i + 1, tasks.length, `正在合成：${task.label}`);
    await getOrSynthesizeClonedSpeech(task.text, voiceUri, settings);
    generated += 1;
  }

  return { generated, skipped };
}
