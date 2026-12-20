import type { ReactNode } from 'react';
import { Monitor, RefreshCw, Smartphone } from 'lucide-react';

interface DesktopStudioShellProps {
  syncing: boolean;
  onSyncNow: () => void;
  onSwitchToPlayerOnly: () => void;
  studioContent: ReactNode;
  phonePreviewContent: ReactNode;
}

export function DesktopStudioShell({
  syncing,
  onSyncNow,
  onSwitchToPlayerOnly,
  studioContent,
  phonePreviewContent,
}: DesktopStudioShellProps) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F7F1E6]">
      {/* Studio Top Bar */}
      <header className="flex shrink-0 items-center justify-between border-b-2 border-[#EADBC4] bg-white px-6 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFAC4B] to-[#FF8A2B] text-white shadow">
            <Monitor className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black text-[#5C4332]">
              宝宝听音识图 · 电脑家长工作台
            </h1>
            <p className="text-[11px] font-semibold text-[#9C826E]">
              左侧管理主题与双语题库 · 右侧实时手机试玩预览 · 修改自动同步（支持局域网 / 云端）
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={syncing}
            onClick={onSyncNow}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-1.5 text-xs font-black text-[#15803D] transition-transform active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? '同步中…' : '立即同步'}</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToPlayerOnly}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3BD] bg-[#FFF8EE] px-3.5 py-1.5 text-xs font-black text-[#C26A14] transition-transform active:scale-95"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>切换纯宝宝视图</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Parent Studio */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden border-r-2 border-[#EADBC4] bg-[#FFF9EC]">
          {studioContent}
        </section>

        {/* Right: Live Phone Preview Bezel */}
        <aside className="flex w-[440px] shrink-0 flex-col items-center justify-center bg-[#EFE5D5] px-6 py-4">
          <div className="mb-2 text-[11px] font-extrabold tracking-wide text-[#8E715B]">
            实时手机端预览（390 × 844 比例）
          </div>
          <div className="relative h-[calc(100vh-128px)] max-h-[760px] w-[368px] overflow-hidden rounded-[2.6rem] border-[10px] border-[#3C2F26] bg-[#FFF9EC] shadow-[0_24px_60px_rgba(60,47,38,0.28)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-1/2 z-50 h-4 w-24 -translate-x-1/2 rounded-full bg-[#3C2F26]/90"
            />
            <div className="h-full w-full overflow-hidden pt-3">
              {phonePreviewContent}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
