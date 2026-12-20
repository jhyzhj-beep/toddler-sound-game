import type { CardCountSetting, EasterEggPhoto, GameItem } from '../data/items';

export interface Question {
  target: GameItem;
  options: GameItem[];
}

export function shuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function resolveCardCount(setting: CardCountSetting, totalCorrect: number): number {
  if (setting !== 'auto') return setting;
  if (totalCorrect < 4) return 2;
  if (totalCorrect < 8) return 3;
  return 4;
}

export function generateQuestion(
  pool: readonly GameItem[],
  cardCount: number,
  lastTargetId?: string,
  rng: () => number = Math.random,
): Question {
  if (pool.length === 0) {
    throw new Error('Cannot generate a question from an empty pool');
  }

  const count = Math.max(1, Math.min(cardCount, pool.length));
  const candidates =
    pool.length > 1 && lastTargetId
      ? pool.filter((item) => item.id !== lastTargetId)
      : [...pool];

  const targetPool = candidates.length > 0 ? candidates : [...pool];
  const target = targetPool[Math.floor(rng() * targetPool.length)];

  const distractors = shuffle(
    pool.filter((item) => item.id !== target.id),
    rng,
  ).slice(0, count - 1);

  return {
    target,
    options: shuffle([target, ...distractors], rng),
  };
}

export interface PhotoDeck {
  next: () => EasterEggPhoto | null;
  setPhotos: (photos: readonly EasterEggPhoto[]) => void;
  size: () => number;
}

export function createPhotoDeck(
  initialPhotos: readonly EasterEggPhoto[] = [],
  rng: () => number = Math.random,
): PhotoDeck {
  let photos: EasterEggPhoto[] = [...initialPhotos];
  let queue: EasterEggPhoto[] = [];
  let lastPhotoId: string | undefined;

  const refillQueue = () => {
    if (photos.length === 0) {
      queue = [];
      return;
    }
    const nextBatch = shuffle(photos, rng);
    if (nextBatch.length > 1 && lastPhotoId && nextBatch[0].id === lastPhotoId) {
      const swapIdx = 1 + Math.floor(rng() * (nextBatch.length - 1));
      [nextBatch[0], nextBatch[swapIdx]] = [nextBatch[swapIdx], nextBatch[0]];
    }
    queue = nextBatch;
  };

  return {
    setPhotos(nextPhotos) {
      photos = [...nextPhotos];
      queue = [];
    },
    size() {
      return photos.length;
    },
    next() {
      if (photos.length === 0) return null;
      if (queue.length === 0) {
        refillQueue();
      }
      const picked = queue.shift() ?? null;
      if (picked) {
        lastPhotoId = picked.id;
      }
      return picked;
    },
  };
}
