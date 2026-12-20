import { describe, expect, it } from 'vitest';
import { GAME_ITEMS, THEMES, getItemsByTheme } from '../../data/items';
import { mergeCatalogData } from '../../services/catalogService';
import { createPhotoDeck, generateQuestion, resolveCardCount } from '../gameLogic';

describe('resolveCardCount', () => {
  it('returns fixed counts directly', () => {
    expect(resolveCardCount(2, 0)).toBe(2);
    expect(resolveCardCount(3, 10)).toBe(3);
    expect(resolveCardCount(4, 1)).toBe(4);
  });

  it('progresses smoothly in auto mode', () => {
    expect(resolveCardCount('auto', 0)).toBe(2);
    expect(resolveCardCount('auto', 3)).toBe(2);
    expect(resolveCardCount('auto', 4)).toBe(3);
    expect(resolveCardCount('auto', 7)).toBe(3);
    expect(resolveCardCount('auto', 8)).toBe(4);
    expect(resolveCardCount('auto', 20)).toBe(4);
  });
});

describe('generateQuestion', () => {
  it('includes the target and unique options matching requested count', () => {
    const animals = getItemsByTheme('animals');
    for (const count of [2, 3, 4]) {
      const q = generateQuestion(animals, count);
      expect(q.options).toHaveLength(count);
      const ids = q.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(count);
      expect(ids).toContain(q.target.id);
    }
  });

  it('avoids repeating lastTargetId when pool has multiple items', () => {
    const pool = getItemsByTheme('fruits');
    let prev = pool[0].id;
    for (let i = 0; i < 30; i++) {
      const q = generateQuestion(pool, 2, prev);
      expect(q.target.id).not.toBe(prev);
      prev = q.target.id;
    }
  });

  it('clamps card count when requested count exceeds pool size', () => {
    const tiny = GAME_ITEMS.slice(0, 2);
    const q = generateQuestion(tiny, 4);
    expect(q.options).toHaveLength(2);
  });
});

describe('createPhotoDeck', () => {
  it('returns null when empty', () => {
    const deck = createPhotoDeck([]);
    expect(deck.size()).toBe(0);
    expect(deck.next()).toBeNull();
  });

  it('cycles through all merged bundled and local photos without repeats per round', () => {
    const photos = [
      { id: 'local-1', src: 'blob:1', caption: 'c1', source: 'local' as const },
      { id: 'local-2', src: 'blob:2', caption: 'c2', source: 'local' as const },
      { id: 'bundled:a.jpg', src: './easter-eggs/a.jpg', caption: 'c3', source: 'bundled' as const },
    ];
    const deck = createPhotoDeck(photos);

    const round1 = [deck.next()!.id, deck.next()!.id, deck.next()!.id];
    expect(new Set(round1).size).toBe(3);

    const round2 = [deck.next()!.id, deck.next()!.id, deck.next()!.id];
    expect(new Set(round2).size).toBe(3);
    expect(round2[0]).not.toBe(round1[2]);
  });
});

describe('mergeCatalogData', () => {
  it('merges custom themes and expanded built-in items accurately', () => {
    const customThemes = [
      {
        id: 'custom-dino',
        zhTitle: '恐龙世界',
        enTitle: 'Dinosaurs',
        cardBg: 'bg-[#E6FAF5]',
        cardBorder: 'border-[#7CD4BE]',
        accent: 'text-[#0D9488]',
        createdAt: 1,
      },
    ];
    const customItems = [
      {
        id: 'ai-trex',
        theme: 'custom-dino',
        zhName: '霸王龙',
        enName: 'T-Rex',
        zhPrompt: '哪一个是霸王龙呀？',
        enPrompt: 'Where is the T-Rex?',
        zhPraise: '太棒啦！这就是霸王龙！',
        enPraise: 'Yay!',
        image: 'blob:trex',
        bgTint: '#fff',
        borderTint: '#ccc',
        isCustom: true,
      },
      {
        id: 'ai-duck',
        theme: 'animals',
        zhName: '小鸭',
        enName: 'Duck',
        zhPrompt: '哪一个是小鸭呀？',
        enPrompt: 'Where is the duck?',
        zhPraise: '太棒啦！这就是小鸭！',
        enPraise: 'Yay!',
        image: 'blob:duck',
        bgTint: '#fff',
        borderTint: '#ccc',
        isCustom: true,
      },
    ];

    const merged = mergeCatalogData(THEMES, GAME_ITEMS, customThemes, customItems);
    expect(merged.items).toHaveLength(GAME_ITEMS.length + 2);
    expect(merged.themes.find((t) => t.id === 'animals')?.itemCount).toBe(5);
    expect(merged.themes.find((t) => t.id === 'custom-dino')?.isCustom).toBe(true);
    expect(merged.themes.find((t) => t.id === 'all')?.itemCount).toBe(GAME_ITEMS.length + 2);
    expect(merged.themes[merged.themes.length - 1].id).toBe('all');
  });
});
