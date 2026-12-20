import { Play, Sparkles, Volume2 } from 'lucide-react';
import {
  getItemById,
  type GameItem,
  type GameSettings,
  type ThemeId,
  type ThemeMeta,
} from '../data/items';
import { ParentGateButton } from './ParentGateButton';

interface HomeScreenProps {
  themes: ThemeMeta[];
  items: GameItem[];
  selectedTheme: ThemeId;
  settings: GameSettings;
  photoCount: number;
  onSelectTheme: (theme: ThemeId) => void;
  onStart: () => void;
  onOpenParent: () => void;
}

const LANG_BADGE: Record<GameSettings['language'], string> = {
  zh: '中文',
  en: 'English',
  bilingual: '中英双语',
};

export function HomeScreen({
  themes,
  items,
  selectedTheme,
  settings,
  photoCount,
  onSelectTheme,
  onStart,
  onOpenParent,
}: HomeScreenProps) {
  return (
    <div className="safe-area-pad relative mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-hidden bg-[#FFF9EC]">
      {/* Decorative soft clouds & sun */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -left-10 h-32 w-32 rounded-full bg-[#FFE7A3]/60 blur-xl"
      />
      <div
        aria-hidden="true"
        className="animate-float-cloud pointer-events-none absolute top-14 -right-6 h-16 w-28 rounded-full bg-white/70 blur-[1px]"
      />
      <div
        aria-hidden="true"
        className="animate-float-cloud pointer-events-none absolute bottom-24 -left-8 h-14 w-28 rounded-full bg-white/60 blur-[1px]"
      />

      {/* Top bar */}
      <header className="relative z-10 flex shrink-0 items-center justify-between pt-1">
        <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#F5DFC2] bg-white/85 px-3 py-1.5 text-xs font-bold text-[#8A6D56] shadow-sm">
          <Volume2 className="h-3.5 w-3.5 text-[#F59E0B]" />
          <span>{LANG_BADGE[settings.language]}</span>
          {settings.clonedVoiceEnabled && settings.clonedVoiceUri && (
            <span className="ml-0.5 rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-black text-[#15803D]">
              专属音色
            </span>
          )}
        </div>
        <ParentGateButton onUnlock={onOpenParent} />
      </header>

      {/* Hero title */}
      <section className="relative z-10 mt-2 shrink-0 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0D1] px-3.5 py-1 text-xs font-extrabold text-[#C26A14]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>2岁宝宝启蒙小游戏</span>
        </div>
        <h1 className="mt-2 text-4xl font-black tracking-tight text-[#5C4332]">
          宝宝听音识图
        </h1>
        <p className="mt-1 text-sm font-semibold text-[#8E715B]">
          听一听声音，点一点对的图案吧！
        </p>
      </section>

      {/* Scrollable theme selector grid */}
      <section className="relative z-10 my-3 min-h-0 flex-1 overflow-y-auto px-0.5 py-1">
        <div className="grid grid-cols-2 gap-3.5">
          {themes.map((theme) => {
            const isSelected = selectedTheme === theme.id;
            const previewSrcs =
              theme.previewImages && theme.previewImages.length > 0
                ? theme.previewImages
                : theme.previewIds
                    .map((id) => getItemById(id, items)?.image)
                    .filter((src): src is string => Boolean(src));
            const count =
              theme.itemCount ??
              (theme.id === 'all'
                ? items.length
                : items.filter((i) => i.theme === theme.id).length);

            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`relative flex flex-col items-center rounded-3xl border-[3px] p-3 text-center transition-all active:scale-95 ${
                  theme.cardBg
                } ${
                  isSelected
                    ? `${theme.cardBorder} scale-[1.02] shadow-[0_8px_20px_rgba(92,67,50,0.14)] ring-4 ring-[#FBBF24]/60`
                    : 'border-white/90 opacity-92 shadow-sm'
                }`}
              >
                {isSelected && (
                  <span className="absolute -top-2 right-2.5 rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-black text-white shadow">
                    已选
                  </span>
                )}
                {theme.isCustom && (
                  <span className="absolute -top-2 left-2.5 rounded-full bg-[#8B5CF6] px-2 py-0.5 text-[10px] font-black text-white shadow">
                    AI
                  </span>
                )}
                <div className="mb-2 flex items-center justify-center -space-x-2.5">
                  {previewSrcs.slice(0, 2).map((src, idx) => (
                    <div
                      key={`${theme.id}-prev-${idx}`}
                      className={`h-14 w-14 overflow-hidden rounded-2xl border-2 border-white bg-[#FFFDF7] shadow-sm ${
                        idx === 0 ? '-rotate-6' : 'rotate-6'
                      }`}
                    >
                      <img
                        src={src}
                        alt={theme.zhTitle}
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                    </div>
                  ))}
                </div>
                <span className={`text-lg font-black ${theme.accent}`}>
                  {theme.zhTitle}
                </span>
                <span className="mt-0.5 line-clamp-1 text-[11px] font-semibold text-[#7E6350]">
                  {count} 张 · {theme.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* CTA Button */}
      <footer className="relative z-10 flex shrink-0 flex-col items-center gap-2 pb-1">
        <button
          type="button"
          onClick={onStart}
          className="animate-gentle-pulse flex w-full items-center justify-center gap-3 rounded-full border-b-[6px] border-[#DC6B19] bg-gradient-to-b from-[#FFAC4B] to-[#FF8A2B] py-4 text-2xl font-black tracking-wide text-white shadow-[0_12px_28px_rgba(255,138,43,0.4)] transition-transform active:translate-y-1 active:border-b-2 active:scale-[0.98]"
        >
          <Play className="h-7 w-7 fill-current" />
          <span>开始玩吧！</span>
        </button>
        <p className="text-center text-xs font-semibold text-[#9C826E]">
          {photoCount > 0
            ? `已准备 ${photoCount} 张宝宝彩蛋照片，每答对 ${settings.eggInterval} 题有惊喜！`
            : `长按右上角「家长」可 AI 生成新图库、克隆音色和上传宝宝照片`}
        </p>
      </footer>
    </div>
  );
}
