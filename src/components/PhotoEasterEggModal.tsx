import { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Crown, Gift, Heart, Sparkles } from 'lucide-react';
import {
  DEFAULT_EGG_CAPTION,
  DEFAULT_TROPHY_IMAGE,
  type EasterEggPhoto,
  type GameSettings,
} from '../data/items';
import {
  playGiftOpen,
  playMilestoneFanfare,
} from '../services/soundEffects';
import { speakEggPraise } from '../services/speechService';

interface PhotoEasterEggModalProps {
  photo: EasterEggPhoto | null;
  settings: GameSettings;
  isPreview?: boolean;
  onClose: () => void;
}

export function PhotoEasterEggModal({
  photo,
  settings,
  isPreview = false,
  onClose,
}: PhotoEasterEggModalProps) {
  const [phase, setPhase] = useState<'gift' | 'reveal'>('gift');
  const openedRef = useRef(false);

  const caption = photo?.caption || DEFAULT_EGG_CAPTION;
  const imgSrc = photo?.src || DEFAULT_TROPHY_IMAGE;

  const openGift = useCallback(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    setPhase('reveal');

    playGiftOpen(settings.soundEnabled);
    window.setTimeout(() => {
      playMilestoneFanfare(settings.soundEnabled);
    }, 140);

    void confetti({
      particleCount: 110,
      spread: 95,
      origin: { y: 0.45 },
      colors: ['#FF9F43', '#FFD93D', '#FF6B81', '#4ECDC4', '#A78BFA', '#FB7185'],
    });

    void speakEggPraise(caption, settings);
  }, [caption, settings]);

  useEffect(() => {
    const autoTimer = window.setTimeout(() => {
      openGift();
    }, 2500);
    return () => window.clearTimeout(autoTimer);
  }, [openGift]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="safe-area-pad fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#FFF3D6] via-[#FFE7EE] to-[#E6F4FF]"
    >
      {/* Floating pastel balloons */}
      <div
        aria-hidden="true"
        className="animate-float-balloon pointer-events-none absolute top-12 left-6 h-16 w-12 rounded-full bg-[#FF9AA2]/75"
        style={{ animationDelay: '0s' }}
      />
      <div
        aria-hidden="true"
        className="animate-float-balloon pointer-events-none absolute top-20 right-7 h-14 w-11 rounded-full bg-[#9AD9EA]/80"
        style={{ animationDelay: '0.8s' }}
      />
      <div
        aria-hidden="true"
        className="animate-float-balloon pointer-events-none absolute bottom-24 left-8 h-12 w-10 rounded-full bg-[#FFD97D]/80"
        style={{ animationDelay: '1.3s' }}
      />
      <div
        aria-hidden="true"
        className="animate-float-balloon pointer-events-none absolute bottom-28 right-8 h-15 w-12 rounded-full bg-[#C7B8EA]/80"
        style={{ animationDelay: '0.4s' }}
      />

      {phase === 'gift' ? (
        <button
          type="button"
          onClick={openGift}
          className="relative z-10 flex flex-col items-center gap-6 px-6 text-center active:scale-95"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-1.5 text-sm font-black text-[#E11D48] shadow">
            <Sparkles className="h-4 w-4 text-[#F59E0B]" />
            <span>惊喜彩蛋来啦！</span>
          </span>
          <div className="animate-gift-bounce flex h-44 w-44 items-center justify-center rounded-[2.5rem] border-[6px] border-white bg-gradient-to-br from-[#FF8FA3] via-[#FFB3C1] to-[#FFD166] shadow-[0_20px_45px_rgba(225,29,72,0.3)]">
            <Gift className="h-24 w-24 text-white drop-shadow-md" />
          </div>
          <p className="text-2xl font-black text-[#5C4332]">
            点一点拆惊喜！
          </p>
        </button>
      ) : (
        <div className="animate-pop-in relative z-10 flex w-full max-w-sm flex-col items-center px-4 text-center">
          {/* Crown badge */}
          <div className="z-20 -mb-5 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[#FBBF24] text-white shadow-md">
            <Crown className="h-6 w-6 fill-current" />
          </div>

          {/* Polaroid photo frame */}
          <div className="w-full rounded-[2rem] border-4 border-white bg-white p-3.5 pb-5 shadow-[0_20px_50px_rgba(92,67,50,0.2)]">
            <div className="relative aspect-square w-full overflow-hidden rounded-[1.4rem] bg-[#FFFDF7]">
              <img
                src={imgSrc}
                alt={caption}
                draggable={false}
                className={`h-full w-full ${
                  photo ? 'object-cover' : 'object-contain p-3'
                }`}
              />
              {photo && (
                <span className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#F43F5E] shadow">
                  <Heart className="h-5 w-5 fill-current" />
                </span>
              )}
            </div>
            <p className="mt-4 text-2xl font-black text-[#5C4332]">{caption}</p>
            {!photo && (
              <p className="mt-1.5 text-xs font-semibold text-[#9C826E]">
                提示：长按右上角「家长」可上传宝宝照片作为专属彩蛋哦！
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border-b-[6px] border-[#059669] bg-gradient-to-b from-[#34D399] to-[#10B981] py-4 text-2xl font-black text-white shadow-[0_12px_28px_rgba(16,185,129,0.35)] transition-transform active:translate-y-1 active:border-b-2"
          >
            <Sparkles className="h-6 w-6" />
            <span>{isPreview ? '预览完成' : '继续玩！'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
