import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Gift, Home, Sparkles, Star, Volume2 } from 'lucide-react';
import {
  getItemsByTheme,
  type GameItem,
  type GameSettings,
  type ThemeId,
} from '../data/items';
import {
  generateQuestion,
  resolveCardCount,
  type Question,
} from '../utils/gameLogic';
import {
  playGentleBoing,
  playSuccessChime,
  playTapPop,
} from '../services/soundEffects';
import {
  speakGentleRetry,
  speakPraise,
  speakPrompt,
  stopSpeaking,
} from '../services/speechService';
import { ParentGateButton } from './ParentGateButton';

interface GameScreenProps {
  theme: ThemeId;
  allItems: GameItem[];
  settings: GameSettings;
  paused?: boolean;
  onGoHome: () => void;
  onOpenParent: () => void;
  onTriggerEasterEgg: () => void;
}

export function GameScreen({
  theme,
  allItems,
  settings,
  paused = false,
  onGoHome,
  onOpenParent,
  onTriggerEasterEgg,
}: GameScreenProps) {
  const pool = useMemo(() => {
    const matched = getItemsByTheme(theme, allItems);
    return matched.length > 0 ? matched : allItems;
  }, [theme, allItems]);

  const [totalCorrect, setTotalCorrect] = useState(0);
  const [progress, setProgress] = useState(0);
  const [question, setQuestion] = useState<Question>(() =>
    generateQuestion(pool, resolveCardCount(settings.cardCount, 0)),
  );
  const [wrongCount, setWrongCount] = useState(0);
  const [wobbleId, setWobbleId] = useState<string | null>(null);
  const [correctId, setCorrectId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [bannerText, setBannerText] = useState<string>('');
  const [locked, setLocked] = useState(false);

  const lastTargetIdRef = useRef<string | undefined>(question.target.id);
  const nextTimerRef = useRef<number | null>(null);
  const wobbleTimerRef = useRef<number | null>(null);
  const prevCardCountSettingRef = useRef(settings.cardCount);

  const playQuestionAudio = useCallback(
    (item: GameItem) => {
      if (!settings.voiceEnabled) return;
      setIsSpeaking(true);
      void speakPrompt(item, settings).finally(() => {
        setIsSpeaking(false);
      });
    },
    [settings],
  );

  const loadNextQuestion = useCallback(
    (nextTotalCorrect: number) => {
      const count = resolveCardCount(settings.cardCount, nextTotalCorrect);
      const nextQ = generateQuestion(pool, count, lastTargetIdRef.current);
      lastTargetIdRef.current = nextQ.target.id;
      setQuestion(nextQ);
      setWrongCount(0);
      setWobbleId(null);
      setCorrectId(null);
      setBannerText('');
      setLocked(false);
    },
    [pool, settings.cardCount],
  );

  // Speak automatically whenever a new question appears (and not paused by modal)
  useEffect(() => {
    if (paused || locked) return;
    const timer = window.setTimeout(() => {
      playQuestionAudio(question.target);
    }, 180);
    return () => {
      window.clearTimeout(timer);
    };
  }, [question.target.id, paused, locked, playQuestionAudio]);

  // If parent changes cardCount setting, regenerate current question cleanly
  useEffect(() => {
    if (prevCardCountSettingRef.current !== settings.cardCount) {
      prevCardCountSettingRef.current = settings.cardCount;
      loadNextQuestion(totalCorrect);
    }
  }, [settings.cardCount, loadNextQuestion, totalCorrect]);

  // Keep current question synced when catalog refreshes (e.g. redraw/delete in Parent Mode)
  useEffect(() => {
    if (pool.length === 0) return;
    const poolMap = new Map(pool.map((item) => [item.id, item]));
    const freshTarget = poolMap.get(question.target.id);
    if (!freshTarget) {
      loadNextQuestion(totalCorrect);
      return;
    }
    const anyMissing = question.options.some((opt) => !poolMap.has(opt.id));
    if (anyMissing) {
      loadNextQuestion(totalCorrect);
      return;
    }
    const anyChanged =
      freshTarget.image !== question.target.image ||
      question.options.some((opt) => poolMap.get(opt.id)?.image !== opt.image);
    if (anyChanged) {
      setQuestion({
        target: freshTarget,
        options: question.options.map((opt) => poolMap.get(opt.id) ?? opt),
      });
    }
  }, [pool, question, loadNextQuestion, totalCorrect]);

  // Clean up timers and audio on unmount
  useEffect(() => {
    return () => {
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
      if (wobbleTimerRef.current !== null) window.clearTimeout(wobbleTimerRef.current);
      stopSpeaking();
    };
  }, []);

  const handleCardTap = (item: GameItem) => {
    if (locked || paused) return;

    if (item.id === question.target.id) {
      setLocked(true);
      setCorrectId(item.id);
      setBannerText(
        settings.language === 'en' ? item.enPraise : item.zhPraise,
      );

      playSuccessChime(settings.soundEnabled);
      void confetti({
        particleCount: 70,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#FF9F43', '#FFD93D', '#FF6B81', '#4ECDC4', '#A78BFA'],
      });

      setIsSpeaking(true);
      void speakPraise(item, settings).finally(() => setIsSpeaking(false));

      const nextTotal = totalCorrect + 1;
      const nextProgress = progress + 1;
      setTotalCorrect(nextTotal);
      setProgress(nextProgress);

      const hitMilestone = nextProgress >= settings.eggInterval;

      nextTimerRef.current = window.setTimeout(() => {
        if (hitMilestone) {
          setProgress(0);
          onTriggerEasterEgg();
          loadNextQuestion(nextTotal);
        } else {
          loadNextQuestion(nextTotal);
        }
      }, 1750);
    } else {
      playGentleBoing(settings.soundEnabled);
      setWobbleId(item.id);
      setWrongCount((prev) => prev + 1);
      setBannerText(
        settings.language === 'en'
          ? `That is ${item.enName}. Try again!`
          : `这是${item.zhName}哦，再找找${question.target.zhName}吧！`,
      );
      if (wobbleTimerRef.current !== null) {
        window.clearTimeout(wobbleTimerRef.current);
      }
      wobbleTimerRef.current = window.setTimeout(() => setWobbleId(null), 550);

      setIsSpeaking(true);
      void speakGentleRetry(item, question.target, settings).finally(() =>
        setIsSpeaking(false),
      );
    }
  };

  const handleReplay = () => {
    playTapPop(settings.soundEnabled);
    playQuestionAudio(question.target);
  };

  const promptLabel =
    settings.language === 'en'
      ? question.target.enName
      : settings.language === 'bilingual'
        ? `${question.target.zhName} · ${question.target.enName}`
        : question.target.zhName;

  const promptSub =
    settings.language === 'en'
      ? 'Tap to listen again'
      : '点喇叭再听一遍';

  const cardCount = question.options.length;
  const showHint =
    settings.hintAfterTwoMisses && wrongCount >= 2 && !correctId;

  return (
    <div className="safe-area-pad mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-hidden bg-[#FFF9EC]">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            playTapPop(settings.soundEnabled);
            onGoHome();
          }}
          aria-label="返回首页"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#EED9BD] bg-white/90 text-[#7A5E48] shadow-sm transition-transform active:scale-90"
        >
          <Home className="h-5 w-5" />
        </button>

        {/* Star progress track to gift milestone */}
        <div className="flex flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-[#F5DFC2] bg-white/85 px-3 py-2 shadow-sm">
          {settings.eggInterval <= 6 ? (
            Array.from({ length: settings.eggInterval }).map((_, idx) => {
              const filled = idx < progress;
              return (
                <Star
                  key={idx}
                  className={`h-5 w-5 transition-all duration-300 ${
                    filled
                      ? 'scale-110 fill-[#FBBF24] text-[#F59E0B]'
                      : 'fill-[#F3E8D8] text-[#E0CFB8]'
                  }`}
                />
              );
            })
          ) : (
            <div className="flex flex-1 items-center gap-2">
              <Star className="h-4.5 w-4.5 shrink-0 fill-[#FBBF24] text-[#F59E0B]" />
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F3E8D8]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] transition-all duration-300"
                  style={{ width: `${Math.min(100, (progress / settings.eggInterval) * 100)}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-black text-[#B45309]">
                {progress}/{settings.eggInterval}
              </span>
            </div>
          )}
          <div className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFE4EC] text-[#E11D48]">
            <Gift className="h-3.5 w-3.5" />
          </div>
        </div>

        <ParentGateButton onUnlock={onOpenParent} />
      </header>

      {/* Prompt Speaker Banner */}
      <section className="my-2.5 flex flex-col items-center">
        <button
          type="button"
          onClick={handleReplay}
          className={`flex w-full items-center justify-center gap-3.5 rounded-3xl border-[3px] px-4 py-3 shadow-sm transition-all active:scale-95 ${
            isSpeaking
              ? 'border-[#F59E0B] bg-[#FFF2C9] shadow-[0_6px_18px_rgba(245,158,11,0.28)]'
              : 'border-[#F6CF99] bg-white'
          }`}
        >
          <span
            className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#FFB347] to-[#FF8C24] text-white shadow ${
              isSpeaking ? 'animate-pulse scale-105' : ''
            }`}
          >
            <Volume2 className="h-7 w-7" />
          </span>
          <div className="min-w-0 text-left">
            <div className="truncate text-2xl font-black text-[#5C4332]">
              {settings.language === 'en' ? `Find: ${promptLabel}` : `找一找：${promptLabel}`}
            </div>
            <div className="text-xs font-bold text-[#9C7D63]">{promptSub}</div>
          </div>
        </button>

        {/* Feedback pill */}
        <div className="mt-2 flex h-7 items-center justify-center">
          {bannerText && (
            <span
              role="status"
              className={`animate-pop-in inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold shadow-sm ${
                correctId
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#FEF3C7] text-[#B45309]'
              }`}
            >
              {correctId && <Sparkles className="h-3.5 w-3.5" />}
              {bannerText}
            </span>
          )}
        </div>
      </section>

      {/* Oversized Card Grid */}
      <main className="flex min-h-0 flex-1 items-center justify-center pb-2">
        {cardCount === 2 ? (
          <div className="flex h-full w-full flex-col justify-center gap-4">
            {question.options.map((item) => (
              <CardTile
                key={item.id}
                item={item}
                isCorrect={correctId === item.id}
                isWobbling={wobbleId === item.id}
                isHinted={showHint && item.id === question.target.id}
                isDimmed={Boolean(correctId && correctId !== item.id)}
                size="large"
                onTap={handleCardTap}
              />
            ))}
          </div>
        ) : cardCount === 3 ? (
          <div className="grid w-full grid-cols-2 gap-3.5">
            {question.options.map((item, idx) => (
              <div
                key={item.id}
                className={idx === 2 ? 'col-span-2 mx-auto w-[62%]' : ''}
              >
                <CardTile
                  item={item}
                  isCorrect={correctId === item.id}
                  isWobbling={wobbleId === item.id}
                  isHinted={showHint && item.id === question.target.id}
                  isDimmed={Boolean(correctId && correctId !== item.id)}
                  size="medium"
                  onTap={handleCardTap}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid w-full grid-cols-2 gap-3.5">
            {question.options.map((item) => (
              <CardTile
                key={item.id}
                item={item}
                isCorrect={correctId === item.id}
                isWobbling={wobbleId === item.id}
                isHinted={showHint && item.id === question.target.id}
                isDimmed={Boolean(correctId && correctId !== item.id)}
                size="medium"
                onTap={handleCardTap}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

interface CardTileProps {
  item: GameItem;
  isCorrect: boolean;
  isWobbling: boolean;
  isHinted: boolean;
  isDimmed: boolean;
  size: 'large' | 'medium';
  onTap: (item: GameItem) => void;
}

function CardTile({
  item,
  isCorrect,
  isWobbling,
  isHinted,
  isDimmed,
  size,
  onTap,
}: CardTileProps) {
  return (
    <button
      type="button"
      onClick={() => onTap(item)}
      aria-label={`${item.zhName} ${item.enName}`}
      style={{
        backgroundColor: '#FFFDF7',
        borderColor: isCorrect ? '#22C55E' : isHinted ? '#F59E0B' : item.borderTint,
      }}
      className={`relative flex w-full items-center justify-center overflow-hidden rounded-[2rem] border-[5px] p-2 shadow-[0_10px_24px_rgba(92,67,50,0.1)] transition-all duration-200 active:scale-95 ${
        size === 'large' ? 'h-[45%] min-h-[170px] max-h-[270px]' : 'aspect-square min-h-[145px]'
      } ${isCorrect ? 'animate-card-celebrate z-20 ring-4 ring-[#86EFAC]' : ''} ${
        isWobbling ? 'animate-wobble' : ''
      } ${isHinted ? 'animate-hint-glow z-10' : ''} ${
        isDimmed ? 'opacity-45 scale-95' : ''
      }`}
    >
      <img
        src={item.image}
        alt={item.zhName}
        draggable={false}
        className="h-full w-full rounded-[1.4rem] object-contain"
      />
      {isCorrect && (
        <span className="animate-pop-in absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#22C55E] text-white shadow-md">
          <Sparkles className="h-6 w-6" />
        </span>
      )}
    </button>
  );
}
