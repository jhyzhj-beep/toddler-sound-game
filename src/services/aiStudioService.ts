import type { GameItem, GameSettings, LanguageMode } from '../data/items';
import { convertAudioBlobToWavDataUri } from '../utils/audioWavEncoder';
import { compressImageFile } from '../utils/imageCompressor';
import {
  buildClonedAudioKey,
  clearClonedAudioByVoice,
  getClonedAudio,
  getCustomItemById,
  putClonedAudio,
  putCustomItem,
  putCustomTheme,
  type StoredCustomItem,
} from './storageService';

export interface ApiHealthStatus {
  ok: boolean;
  serverKeyConfigured: boolean;
  cfAiAvailable?: boolean;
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
    const res = await fetch('./api/health', {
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
    const res = await fetch('./api/test-connection', {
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

  const res = await fetch('./api/voice/speak', {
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
  const res = await fetch('./api/generate-image', {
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

  const itemsRes = await fetch('./api/generate-items', {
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
    await putCustomTheme({
      id: resolvedThemeId,
      zhTitle: themeName.trim(),
      enTitle: itemsPayload.themeEnTitle || themeName.trim(),
      cardBg: palette.cardBg,
      cardBorder: palette.cardBorder,
      accent: palette.accent,
      createdAt: Date.now(),
    });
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
  await putCustomItem({ ...existing, imageBlob: nextBlob });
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
    await putCustomTheme({
      id: resolvedThemeId,
      zhTitle: tName,
      enTitle: tName,
      cardBg: palette.cardBg,
      cardBorder: palette.cardBorder,
      accent: palette.accent,
      createdAt: Date.now(),
    });
  }

  const imageBlob = await compressImageFile(opts.file, 512, 0.85);
  const itemId = `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await putCustomItem({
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
  });
  return { themeId: resolvedThemeId, itemId };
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

  const res = await fetch('./api/voice/clone', {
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
    await fetch('./api/voice/delete', {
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
