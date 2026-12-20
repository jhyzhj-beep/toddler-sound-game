import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameItem, GameSettings } from '../../data/items';

vi.mock('../storageService', () => ({
  buildRecordingKey: (itemId: string, lang: string) => `${itemId}:${lang}`,
  getRecording: vi.fn().mockResolvedValue(null),
}));

import { speakPrompt, stopSpeaking } from '../speechService';

const SAMPLE_ITEM: GameItem = {
  id: 'horse',
  theme: 'animals',
  zhName: '小马',
  enName: 'Horse',
  zhPrompt: '哪一个是小马呀？',
  enPrompt: 'Where is the horse?',
  zhPraise: '太棒啦！这就是小马！',
  enPraise: 'Yay! That is the horse!',
  image: './assets/cards/horse.jpg',
  bgTint: '#FFF6E8',
  borderTint: '#F4C08A',
};

function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    language: 'zh',
    cardCount: 2,
    eggInterval: 3,
    soundEnabled: true,
    voiceEnabled: true,
    hintAfterTwoMisses: true,
    clonedVoiceEnabled: false,
    aiProvider: 'free',
    llmModel: '',
    imageModel: '',
    hiddenThemeIds: [],
    ...overrides,
  };
}

interface MockAndroidWindow {
  AndroidTTS: {
    isAvailable: () => boolean;
    speak: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  };
  __onAndroidTtsDone?: (utteranceId: string) => void;
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
}

afterEach(() => {
  stopSpeaking();
  delete (globalThis as { window?: unknown }).window;
});

describe('speechService native AndroidTTS bridge', () => {
  it('speaks via window.AndroidTTS in zh mode and resolves when __onAndroidTtsDone fires', async () => {
    const speak = vi.fn();
    const stop = vi.fn();
    const mockWin: MockAndroidWindow = {
      AndroidTTS: {
        isAvailable: () => true,
        speak,
        stop,
      },
      setTimeout,
      clearTimeout,
    };
    (globalThis as { window?: unknown }).window = mockWin;

    const promise = speakPrompt(SAMPLE_ITEM, makeSettings({ language: 'zh' }));
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));

    const [text, lang, rate, pitch, utteranceId] = speak.mock.calls[0] as [
      string,
      string,
      number,
      number,
      string,
    ];
    expect(text).toBe('哪一个是小马呀？');
    expect(lang).toBe('zh');
    expect(rate).toBeCloseTo(0.85);
    expect(pitch).toBeCloseTo(1.1);
    expect(typeof mockWin.__onAndroidTtsDone).toBe('function');

    mockWin.__onAndroidTtsDone!(utteranceId);
    await promise;
  });

  it('speaks zh then en sequentially in bilingual mode', async () => {
    const speak = vi.fn();
    const mockWin: MockAndroidWindow = {
      AndroidTTS: {
        isAvailable: () => true,
        speak,
        stop: vi.fn(),
      },
      setTimeout,
      clearTimeout,
    };
    (globalThis as { window?: unknown }).window = mockWin;

    const promise = speakPrompt(SAMPLE_ITEM, makeSettings({ language: 'bilingual' }));
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
    expect(speak.mock.calls[0][1]).toBe('zh');

    const firstId = speak.mock.calls[0][4] as string;
    mockWin.__onAndroidTtsDone!(firstId);

    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(2), { timeout: 1000 });
    expect(speak.mock.calls[1][0]).toBe('Where is the horse?');
    expect(speak.mock.calls[1][1]).toBe('en');

    const secondId = speak.mock.calls[1][4] as string;
    mockWin.__onAndroidTtsDone!(secondId);
    await promise;
  });

  it('calls AndroidTTS.stop() and resolves pending promises immediately on stopSpeaking()', async () => {
    const speak = vi.fn();
    const stop = vi.fn();
    const mockWin: MockAndroidWindow = {
      AndroidTTS: {
        isAvailable: () => true,
        speak,
        stop,
      },
      setTimeout,
      clearTimeout,
    };
    (globalThis as { window?: unknown }).window = mockWin;

    const promise = speakPrompt(SAMPLE_ITEM, makeSettings({ language: 'zh' }));
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));

    stopSpeaking();
    expect(stop).toHaveBeenCalledTimes(2); // once in speakPrompt start, once in explicit stopSpeaking
    await promise;
  });
});
