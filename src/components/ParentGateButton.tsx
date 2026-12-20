import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';

interface ParentGateButtonProps {
  onUnlock: () => void;
  className?: string;
}

const HOLD_DURATION_MS = 2000;

export function ParentGateButton({ onUnlock, className = '' }: ParentGateButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showHint, setShowHint] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const unlockedRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);

  const stopHold = (completed = false) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const elapsed = holding ? performance.now() - startTimeRef.current : 0;
    setHolding(false);
    setProgress(0);
    if (!completed && elapsed > 0 && elapsed < HOLD_DURATION_MS - 100 && !unlockedRef.current) {
      setShowHint(true);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = window.setTimeout(() => setShowHint(false), 1800);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    unlockedRef.current = false;
    setShowHint(false);
    setHolding(true);
    setProgress(0);
    startTimeRef.current = performance.now();

    const tick = () => {
      const elapsed = performance.now() - startTimeRef.current;
      const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
      setProgress(pct);
      if (pct >= 1) {
        unlockedRef.current = true;
        stopHold(true);
        onUnlock();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerUp={() => stopHold(false)}
        onPointerLeave={() => stopHold(false)}
        onPointerCancel={() => stopHold(false)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="长按2秒进入家长模式"
        className={`relative flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-bold shadow-sm transition-transform select-none ${
          holding
            ? 'scale-95 border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
            : 'border-[#E7D8C3] bg-white/85 text-[#8A6D56] active:scale-95'
        }`}
      >
        <span className="relative flex h-6 w-6 items-center justify-center">
          {holding && (
            <svg
              className="absolute -inset-1 h-8 w-8 -rotate-90"
              viewBox="0 0 40 40"
              aria-hidden="true"
            >
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke="#FDE68A"
                strokeWidth="3.5"
              />
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
          )}
          <Lock className="h-3.5 w-3.5" />
        </span>
        <span>家长</span>
      </button>

      {showHint && (
        <div
          role="status"
          className="pointer-events-none absolute top-full right-0 z-40 mt-2 w-max rounded-xl bg-[#5C4332] px-3 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          长按 2 秒进入家长模式
        </div>
      )}
    </div>
  );
}
