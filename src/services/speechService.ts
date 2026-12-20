import {
  PRAISE_RECORDING_KEY,
  type GameItem,
  type GameSettings,
} from '../data/items';
import { getOrSynthesizeClonedSpeech } from './aiStudioService';
import { buildRecordingKey, getRecording } from './storageService';

interface AndroidTtsBridge {
  isAvailable?: () => boolean;
  speak: (text: string, lang: string, rate: number, pitch: number, utteranceId: string) => void;
  stop: () => void;
}

type AndroidTtsWindow = Window & {
  AndroidTTS?: AndroidTtsBridge;
  __onAndroidTtsDone?: (utteranceId: string) => void;
};

let currentAudio: HTMLAudioElement | null = null;
let currentAudioUrl: string | null = null;
let playGeneration = 0;
let utteranceSeq = 0;
const pendingAndroidTts = new Map<string, () => void>();

function getAndroidTts(): AndroidTtsBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as AndroidTtsWindow).AndroidTTS;
  if (!bridge || typeof bridge.speak !== 'function' || typeof bridge.stop !== 'function') {
    return null;
  }
  return bridge;
}

function ensureAndroidTtsCallback(): void {
  if (typeof window === 'undefined') return;
  const win = window as AndroidTtsWindow;
  if (typeof win.__onAndroidTtsDone === 'function') return;
  win.__onAndroidTtsDone = (utteranceId: string) => {
    const callback = pendingAndroidTts.get(utteranceId);
    if (callback) {
      pendingAndroidTts.delete(utteranceId);
      callback();
    }
  };
}

function cleanupAudio(): void {
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = null;
  }
}

export function stopSpeaking(): void {
  playGeneration += 1;
  cleanupAudio();

  if (pendingAndroidTts.size > 0) {
    const callbacks = Array.from(pendingAndroidTts.values());
    pendingAndroidTts.clear();
    callbacks.forEach((cb) => cb());
  }

  const androidTts = getAndroidTts();
  if (androidTts) {
    try {
      androidTts.stop();
    } catch {
      // Ignore native TTS stop errors
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export function unlockSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const empty = new SpeechSynthesisUtterance('');
    empty.volume = 0;
    window.speechSynthesis.speak(empty);
  } catch {
    // Ignore
  }
}

function pickVoice(lang: 'zh' | 'en'): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return undefined;

  if (lang === 'zh') {
    return (
      voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('zh-')) ||
      voices.find((v) => v.lang.toLowerCase().includes('zh'))
    );
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-us') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-')) ||
    voices.find((v) => v.lang.toLowerCase().includes('en'))
  );
}

function playBlob(blob: Blob, gen: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (gen !== playGeneration) {
      resolve(false);
      return;
    }

    cleanupAudio();
    const url = URL.createObjectURL(blob);
    currentAudioUrl = url;
    const audio = new Audio(url);
    currentAudio = audio;

    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      if (currentAudio === audio) {
        cleanupAudio();
      } else {
        URL.revokeObjectURL(url);
      }
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), 9000);
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    const playResult = audio.play();
    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch(() => finish(false));
    }
  });
}

function speakTtsSingle(text: string, lang: 'zh' | 'en', gen: number): Promise<void> {
  return new Promise<void>((resolve) => {
    if (gen !== playGeneration || !text.trim()) {
      resolve();
      return;
    }

    const androidTts = getAndroidTts();
    if (androidTts) {
      ensureAndroidTtsCallback();
      const utteranceId = `u_${gen}_${++utteranceSeq}`;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        pendingAndroidTts.delete(utteranceId);
        resolve();
      };
      const timeout = window.setTimeout(done, 6000);
      pendingAndroidTts.set(utteranceId, done);

      try {
        androidTts.speak(text, lang, 0.85, 1.1, utteranceId);
      } catch {
        done();
      }
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      resolve();
    };

    // Guard against hanging callbacks in mobile WebViews (e.g. WeChat)
    const timeout = window.setTimeout(done, 4500);

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'zh' ? 'zh-CN' : 'en-US';
      utterance.rate = 0.85;
      utterance.pitch = 1.1;
      const voice = pickVoice(lang);
      if (voice) utterance.voice = voice;
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.speak(utterance);
    } catch {
      done();
    }
  });
}

async function pause(ms: number, gen: number): Promise<void> {
  if (gen !== playGeneration) return;
  await new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

async function playWithClonedOrTts(
  text: string,
  lang: 'zh' | 'en',
  settings: GameSettings,
  gen: number,
): Promise<void> {
  if (gen !== playGeneration) return;
  if (settings.clonedVoiceEnabled && settings.clonedVoiceUri) {
    try {
      const blob = await getOrSynthesizeClonedSpeech(text, settings.clonedVoiceUri, settings);
      if (gen !== playGeneration) return;
      const played = await playBlob(blob, gen);
      if (played) return;
    } catch {
      // Fall back to system TTS gracefully
    }
  }
  await speakTtsSingle(text, lang, gen);
}

/**
 * 3-tier priority:
 * 1. Manual per-item parent recording in IndexedDB
 * 2. Cloned parent voice (CosyVoice2, cached permanently in IndexedDB)
 * 3. Browser built-in speechSynthesis fallback
 */
async function playThreeTier(
  recordingItemId: string,
  lang: 'zh' | 'en',
  fallbackText: string,
  settings: GameSettings,
  gen: number,
): Promise<void> {
  if (gen !== playGeneration) return;
  const rec = await getRecording(buildRecordingKey(recordingItemId, lang));
  if (gen !== playGeneration) return;
  if (rec) {
    const played = await playBlob(rec.blob, gen);
    if (played) return;
  }
  await playWithClonedOrTts(fallbackText, lang, settings, gen);
}

export async function speakPrompt(item: GameItem, settings: GameSettings): Promise<void> {
  if (!settings.voiceEnabled) return;
  stopSpeaking();
  const gen = playGeneration;

  if (settings.language === 'zh') {
    await playThreeTier(item.id, 'zh', item.zhPrompt, settings, gen);
  } else if (settings.language === 'en') {
    await playThreeTier(item.id, 'en', item.enPrompt, settings, gen);
  } else {
    await playThreeTier(item.id, 'zh', item.zhPrompt, settings, gen);
    await pause(250, gen);
    await playThreeTier(item.id, 'en', item.enPrompt, settings, gen);
  }
}

export async function speakPraise(item: GameItem, settings: GameSettings): Promise<void> {
  if (!settings.voiceEnabled) return;
  stopSpeaking();
  const gen = playGeneration;

  if (settings.language === 'zh') {
    await playThreeTier(PRAISE_RECORDING_KEY, 'zh', item.zhPraise, settings, gen);
  } else if (settings.language === 'en') {
    await playThreeTier(PRAISE_RECORDING_KEY, 'en', item.enPraise, settings, gen);
  } else {
    await playThreeTier(PRAISE_RECORDING_KEY, 'zh', item.zhPraise, settings, gen);
    await pause(220, gen);
    await playThreeTier(PRAISE_RECORDING_KEY, 'en', item.enPraise, settings, gen);
  }
}

export async function speakGentleRetry(
  tapped: GameItem,
  target: GameItem,
  settings: GameSettings,
): Promise<void> {
  if (!settings.voiceEnabled) return;
  stopSpeaking();
  const gen = playGeneration;

  if (settings.language === 'en') {
    await playWithClonedOrTts(
      `That is the ${tapped.enName}. Let's find the ${target.enName}!`,
      'en',
      settings,
      gen,
    );
  } else if (settings.language === 'bilingual') {
    await playWithClonedOrTts(
      `这是${tapped.zhName}哦，再找找${target.zhName}吧！`,
      'zh',
      settings,
      gen,
    );
    await pause(220, gen);
    await playWithClonedOrTts(`Find the ${target.enName}!`, 'en', settings, gen);
  } else {
    await playWithClonedOrTts(
      `这是${tapped.zhName}哦，再找找${target.zhName}吧！`,
      'zh',
      settings,
      gen,
    );
  }
}

export async function speakEggPraise(caption: string, settings: GameSettings): Promise<void> {
  if (!settings.voiceEnabled) return;
  stopSpeaking();
  const gen = playGeneration;

  if (settings.language === 'en') {
    await playThreeTier(
      PRAISE_RECORDING_KEY,
      'en',
      'Hooray! You did an amazing job!',
      settings,
      gen,
    );
  } else {
    const rec = await getRecording(buildRecordingKey(PRAISE_RECORDING_KEY, 'zh'));
    if (rec && gen === playGeneration) {
      const ok = await playBlob(rec.blob, gen);
      if (ok) return;
    }
    await playWithClonedOrTts(caption || '哇！宝宝太棒啦！', 'zh', settings, gen);
  }
}

export async function speakSampleWithClonedVoice(
  text: string,
  voiceUri: string,
  settings: GameSettings,
): Promise<void> {
  stopSpeaking();
  const gen = playGeneration;
  const blob = await getOrSynthesizeClonedSpeech(text, voiceUri, settings);
  await playBlob(blob, gen);
}

export async function previewRecordingBlob(blob: Blob): Promise<void> {
  stopSpeaking();
  const gen = playGeneration;
  await playBlob(blob, gen);
}
