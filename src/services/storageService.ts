import {
  DEFAULT_EGG_CAPTION,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_LLM_MODEL,
  DEFAULT_SETTINGS,
  type GameSettings,
} from '../data/items';

const DB_NAME = 'toddler-sound-game-db';
const DB_VERSION = 2;
const STORE_PHOTOS = 'photos';
const STORE_RECORDINGS = 'recordings';
const STORE_CUSTOM_THEMES = 'customThemes';
const STORE_CUSTOM_ITEMS = 'customItems';
const STORE_CLONED_AUDIO = 'clonedAudioCache';
const SETTINGS_KEY = 'toddler-game-settings-v1';

export interface StoredPhotoRecord {
  id: string;
  blob: Blob;
  caption: string;
  createdAt: number;
}

export interface StoredRecordingRecord {
  key: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

export interface StoredCustomTheme {
  id: string;
  zhTitle: string;
  enTitle: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  createdAt: number;
}

export interface StoredCustomItem {
  id: string;
  theme: string;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  imagePrompt: string;
  enImagePrompt?: string;
  imageBlob: Blob;
  bgTint: string;
  borderTint: string;
  createdAt: number;
}

export interface StoredClonedAudio {
  cacheKey: string;
  voiceUri: string;
  text: string;
  blob: Blob;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地数据库存储'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        db.createObjectStore(STORE_RECORDINGS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOM_THEMES)) {
        db.createObjectStore(STORE_CUSTOM_THEMES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOM_ITEMS)) {
        db.createObjectStore(STORE_CUSTOM_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CLONED_AUDIO)) {
        db.createObjectStore(STORE_CLONED_AUDIO, { keyPath: 'cacheKey' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('打开本地数据库失败'));
    };
  });

  return dbPromise;
}

function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// ---------- Photos ----------

export async function getAllLocalPhotos(): Promise<StoredPhotoRecord[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredPhotoRecord[]) ?? [];
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function addLocalPhoto(
  blob: Blob,
  caption = DEFAULT_EGG_CAPTION,
): Promise<StoredPhotoRecord> {
  const db = await openDb();
  const record: StoredPhotoRecord = {
    id: makeId('photo'),
    blob,
    caption: caption.trim() || DEFAULT_EGG_CAPTION,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function updateLocalPhotoCaption(id: string, caption: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    const store = tx.objectStore(STORE_PHOTOS);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const record = getReq.result as StoredPhotoRecord | undefined;
      if (record) {
        record.caption = caption.trim() || DEFAULT_EGG_CAPTION;
        store.put(record);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalPhoto(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Manual Voice Recordings ----------

export function buildRecordingKey(itemId: string, lang: 'zh' | 'en'): string {
  return `${itemId}:${lang}`;
}

export async function getRecording(key: string): Promise<StoredRecordingRecord | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredRecordingRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readonly');
      const req = tx.objectStore(STORE_RECORDINGS).get(key);
      req.onsuccess = () => resolve((req.result as StoredRecordingRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getAllRecordingKeys(): Promise<Set<string>> {
  try {
    const db = await openDb();
    return await new Promise<Set<string>>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readonly');
      const req = tx.objectStore(STORE_RECORDINGS).getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result as string[]) ?? [];
        resolve(new Set(keys));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return new Set();
  }
}

export async function saveRecording(key: string, blob: Blob, mimeType: string): Promise<void> {
  const db = await openDb();
  const record: StoredRecordingRecord = {
    key,
    blob,
    mimeType,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRecording(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Custom Themes & AI Cards ----------

export async function getAllCustomThemes(): Promise<StoredCustomTheme[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredCustomTheme[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_THEMES, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_THEMES).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredCustomTheme[]) ?? [];
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function putCustomTheme(theme: StoredCustomTheme): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOM_THEMES, 'readwrite');
    tx.objectStore(STORE_CUSTOM_THEMES).put(theme);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomTheme(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOM_THEMES, 'readwrite');
    tx.objectStore(STORE_CUSTOM_THEMES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllCustomItems(): Promise<StoredCustomItem[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredCustomItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_ITEMS).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredCustomItem[]) ?? [];
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getCustomItemById(id: string): Promise<StoredCustomItem | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredCustomItem | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_ITEMS).get(id);
      req.onsuccess = () => resolve((req.result as StoredCustomItem) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putCustomItem(item: StoredCustomItem): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOM_ITEMS, 'readwrite');
    tx.objectStore(STORE_CUSTOM_ITEMS).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomItem(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOM_ITEMS, 'readwrite');
    tx.objectStore(STORE_CUSTOM_ITEMS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomItemsByTheme(themeId: string): Promise<void> {
  const items = await getAllCustomItems();
  const toDelete = items.filter((item) => item.theme === themeId);
  if (toDelete.length === 0) return;

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOM_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_CUSTOM_ITEMS);
    for (const item of toDelete) {
      store.delete(item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Cloned Voice Audio Cache ----------

export function buildClonedAudioKey(voiceUri: string, text: string): string {
  return `${voiceUri}::${text.trim()}`;
}

export async function getClonedAudio(cacheKey: string): Promise<StoredClonedAudio | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredClonedAudio | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CLONED_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_CLONED_AUDIO).get(cacheKey);
      req.onsuccess = () => resolve((req.result as StoredClonedAudio) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putClonedAudio(voiceUri: string, text: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const record: StoredClonedAudio = {
    cacheKey: buildClonedAudioKey(voiceUri, text),
    voiceUri,
    text: text.trim(),
    blob,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CLONED_AUDIO, 'readwrite');
    tx.objectStore(STORE_CLONED_AUDIO).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function countClonedAudioByVoice(voiceUri: string): Promise<number> {
  if (!voiceUri) return 0;
  try {
    const db = await openDb();
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_CLONED_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_CLONED_AUDIO).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredClonedAudio[]) ?? [];
        resolve(list.filter((r) => r.voiceUri === voiceUri).length);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return 0;
  }
}

export async function clearClonedAudioByVoice(voiceUri: string): Promise<void> {
  if (!voiceUri) return;
  try {
    const db = await openDb();
    const records = await new Promise<StoredClonedAudio[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CLONED_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_CLONED_AUDIO).getAll();
      req.onsuccess = () => resolve((req.result as StoredClonedAudio[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    const toDelete = records.filter((r) => r.voiceUri === voiceUri);
    if (toDelete.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CLONED_AUDIO, 'readwrite');
      const store = tx.objectStore(STORE_CLONED_AUDIO);
      for (const rec of toDelete) {
        store.delete(rec.cacheKey);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  }
}

// ---------- Settings (localStorage) ----------

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      language:
        parsed.language === 'zh' || parsed.language === 'en' || parsed.language === 'bilingual'
          ? parsed.language
          : DEFAULT_SETTINGS.language,
      cardCount:
        parsed.cardCount === 2 ||
        parsed.cardCount === 3 ||
        parsed.cardCount === 4 ||
        parsed.cardCount === 'auto'
          ? parsed.cardCount
          : DEFAULT_SETTINGS.cardCount,
      eggInterval:
        typeof parsed.eggInterval === 'number' && parsed.eggInterval >= 2 && parsed.eggInterval <= 12
          ? Math.round(parsed.eggInterval)
          : DEFAULT_SETTINGS.eggInterval,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean'
          ? parsed.voiceEnabled
          : DEFAULT_SETTINGS.voiceEnabled,
      hintAfterTwoMisses:
        typeof parsed.hintAfterTwoMisses === 'boolean'
          ? parsed.hintAfterTwoMisses
          : DEFAULT_SETTINGS.hintAfterTwoMisses,
      clonedVoiceUri:
        typeof parsed.clonedVoiceUri === 'string' && parsed.clonedVoiceUri.trim()
          ? parsed.clonedVoiceUri.trim()
          : undefined,
      clonedVoiceName:
        typeof parsed.clonedVoiceName === 'string' && parsed.clonedVoiceName.trim()
          ? parsed.clonedVoiceName.trim()
          : undefined,
      clonedVoiceEnabled:
        typeof parsed.clonedVoiceEnabled === 'boolean'
          ? parsed.clonedVoiceEnabled
          : DEFAULT_SETTINGS.clonedVoiceEnabled,
      siliconFlowApiKey:
        typeof parsed.siliconFlowApiKey === 'string' && parsed.siliconFlowApiKey.trim()
          ? parsed.siliconFlowApiKey.trim()
          : undefined,
      aiProvider:
        parsed.aiProvider === 'siliconflow' ? 'siliconflow' : 'free',
      llmModel:
        typeof parsed.llmModel === 'string' &&
        parsed.llmModel.trim() &&
        parsed.llmModel.trim() !== 'Qwen/Qwen2.5-7B-Instruct'
          ? parsed.llmModel.trim()
          : DEFAULT_LLM_MODEL,
      imageModel:
        typeof parsed.imageModel === 'string' && parsed.imageModel.trim()
          ? parsed.imageModel.trim()
          : DEFAULT_IMAGE_MODEL,
      hiddenThemeIds: Array.isArray(parsed.hiddenThemeIds)
        ? parsed.hiddenThemeIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
