import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Eye,
  Mic,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_EGG_CAPTION,
  type CardCountSetting,
  type EasterEggPhoto,
  type GameItem,
  type GameSettings,
  type LanguageMode,
  type ThemeMeta,
} from '../data/items';
import { compressImageFile } from '../utils/imageCompressor';
import {
  addLocalPhoto,
  deleteLocalPhoto,
  updateLocalPhotoCaption,
  type StoredCustomTheme,
} from '../services/storageService';
import { stopSpeaking } from '../services/speechService';
import { AiStudioTab } from './AiStudioTab';
import { VoiceCloneTab } from './VoiceCloneTab';

type TabId = 'ai' | 'voice' | 'photos' | 'settings';

interface ParentDashboardProps {
  settings: GameSettings;
  themes: ThemeMeta[];
  items: GameItem[];
  customThemes: StoredCustomTheme[];
  localPhotos: EasterEggPhoto[];
  bundledPhotos: EasterEggPhoto[];
  onChangeSettings: (next: GameSettings) => void;
  onPhotosChanged: () => Promise<void>;
  onCatalogChanged: () => Promise<void>;
  onPreviewEgg: (photo: EasterEggPhoto | null) => void;
  onClose: () => void;
}

const EGG_INTERVAL_OPTIONS = [2, 3, 4, 5, 8, 12];

export function ParentDashboard({
  settings,
  themes,
  items,
  customThemes,
  localPhotos,
  bundledPhotos,
  onChangeSettings,
  onPhotosChanged,
  onCatalogChanged,
  onPreviewEgg,
  onClose,
}: ParentDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('ai');
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});

  // Share QR state
  const [shareUrl, setShareUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.href : '',
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? '' : curr));
    }, 2800);
  };

  useEffect(() => {
    const drafts: Record<string, string> = {};
    for (const p of localPhotos) {
      drafts[p.id] = p.caption;
    }
    setCaptionDrafts(drafts);
  }, [localPhotos]);

  useEffect(() => {
    if (activeTab !== 'settings') return;
    const trimmed = shareUrl.trim();
    if (!trimmed) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(trimmed, {
      width: 240,
      margin: 2,
      color: { dark: '#5C4332', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, shareUrl]);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    let successCount = 0;
    try {
      for (const file of files) {
        const compressed = await compressImageFile(file, 800, 0.82);
        await addLocalPhoto(compressed, DEFAULT_EGG_CAPTION);
        successCount += 1;
      }
      await onPhotosChanged();
      flashStatus(`已添加 ${successCount} 张宝宝照片（已自动压缩）`);
    } catch {
      flashStatus('部分照片读取失败，请重试');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveCaption = async (id: string) => {
    const text = captionDrafts[id] ?? DEFAULT_EGG_CAPTION;
    await updateLocalPhotoCaption(id, text);
    await onPhotosChanged();
    flashStatus('夸奖字幕已保存');
  };

  const handleDeletePhoto = async (id: string) => {
    await deleteLocalPhoto(id);
    await onPhotosChanged();
    flashStatus('已删除该照片');
  };

  const updateSetting = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K],
  ) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-[#FFF9EC]"
    >
      {/* Header */}
      <header className="flex items-center justify-between border-b-2 border-[#F0DFC8] bg-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-sm">
        <div>
          <h2 className="text-lg font-black text-[#5C4332]">家长专区</h2>
          <p className="text-[11px] font-semibold text-[#9C826E]">
            图库、语音缓存与照片默认仅保存在本机浏览器
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            onClose();
          }}
          aria-label="关闭家长专区"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F7EBDC] text-[#5C4332] active:scale-90"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Tabs */}
      <nav className="grid grid-cols-4 gap-1 border-b border-[#EFE0CC] bg-white px-2 py-2">
        {(
          [
            { id: 'ai', label: 'AI 图库', icon: Sparkles },
            { id: 'voice', label: '我的音色', icon: Mic },
            { id: 'photos', label: '照片彩蛋', icon: Camera },
            { id: 'settings', label: '设置与分享', icon: Settings },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-extrabold transition-colors ${
                active
                  ? 'bg-[#FFF0D1] text-[#C26A14]'
                  : 'text-[#8E715B] active:bg-[#FAF2E6]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Status toast */}
      {statusMsg && (
        <div
          role="status"
          className="mx-auto mt-2 rounded-full bg-[#5C4332] px-4 py-1.5 text-xs font-bold text-white shadow"
        >
          {statusMsg}
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {activeTab === 'ai' && (
          <AiStudioTab
            settings={settings}
            themes={themes}
            items={items}
            customThemes={customThemes}
            onChangeSettings={onChangeSettings}
            onCatalogChanged={onCatalogChanged}
            onFlashStatus={flashStatus}
          />
        )}

        {activeTab === 'voice' && (
          <VoiceCloneTab
            settings={settings}
            items={items}
            onChangeSettings={onChangeSettings}
            onFlashStatus={flashStatus}
          />
        )}

        {activeTab === 'photos' && (
          <div className="mx-auto max-w-md space-y-4">
            {/* Milestone frequency */}
            <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
              <div className="mb-2.5 text-sm font-black text-[#5C4332]">
                彩蛋触发频率
              </div>
              <div className="flex flex-wrap gap-2">
                {EGG_INTERVAL_OPTIONS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => updateSetting('eggInterval', num)}
                    className={`rounded-full border-2 px-4 py-1.5 text-xs font-black transition-all ${
                      settings.eggInterval === num
                        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                        : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
                    }`}
                  >
                    每答对 {num} 题
                  </button>
                ))}
              </div>
            </div>

            {/* Upload card */}
            <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadFiles}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#F5B57C] bg-[#FFF8EE] py-4 text-sm font-black text-[#D97706] active:scale-[0.98] disabled:opacity-60"
              >
                <Upload className="h-5 w-5" />
                <span>{uploading ? '正在压缩并保存…' : '从手机相册上传宝宝照片'}</span>
              </button>
              <p className="mt-2 text-[11px] font-medium text-[#9C826E]">
                自动压缩到适合手机快速加载的尺寸，仅保存在当前手机浏览器，不会上传到任何服务器。
              </p>
              <button
                type="button"
                onClick={() => onPreviewEgg(localPhotos[0] ?? bundledPhotos[0] ?? null)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EEF2FF] py-2 text-xs font-bold text-[#4F46E5] active:scale-[0.98]"
              >
                <Eye className="h-4 w-4" />
                <span>立即预览一次彩蛋弹窗</span>
              </button>
            </div>

            {/* Local photos list */}
            {localPhotos.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-black text-[#8E715B]">
                  本机上传的照片（{localPhotos.length} 张）
                </h3>
                {localPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="flex gap-3 rounded-3xl border-2 border-[#F2DFC6] bg-white p-3 shadow-sm"
                  >
                    <img
                      src={photo.src}
                      alt={photo.caption}
                      className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                      <input
                        type="text"
                        value={captionDrafts[photo.id] ?? photo.caption}
                        onChange={(e) =>
                          setCaptionDrafts((prev) => ({
                            ...prev,
                            [photo.id]: e.target.value,
                          }))
                        }
                        placeholder="写一句夸奖宝宝的话"
                        className="w-full rounded-xl border border-[#E5D3BD] bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold text-[#5C4332] outline-none focus:border-[#F59E0B]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveCaption(photo.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#15803D]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          保存文字
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewEgg(photo)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-bold text-[#B45309]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          预览
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePhoto(photo.id)}
                          aria-label="删除照片"
                          className="ml-auto inline-flex items-center justify-center rounded-lg bg-[#FEE2E2] p-1.5 text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pre-bundled photos list */}
            <div className="rounded-3xl border-2 border-[#EDE0CE] bg-[#FFFCF5] p-4">
              <h3 className="text-xs font-black text-[#8E715B]">
                随网页预置打包的照片（{bundledPhotos.length} 张）
              </h3>
              {bundledPhotos.length === 0 ? (
                <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-[#9C826E]">
                  如需让任意手机扫码都能直接看到宝宝照片，可将照片放入项目目录
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">public/easter-eggs/</code>
                  并运行
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">npm run sync-photos</code>
                  后重新部署。
                </p>
              ) : (
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {bundledPhotos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onPreviewEgg(p)}
                      className="overflow-hidden rounded-xl border border-[#E5D3BD] bg-white"
                    >
                      <img
                        src={p.src}
                        alt={p.caption}
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="mx-auto max-w-md space-y-4">
            {/* Language */}
            <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
              <div className="mb-2.5 text-sm font-black text-[#5C4332]">
                语音播报语言
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'zh', label: '中文普通话' },
                    { id: 'en', label: 'English' },
                    { id: 'bilingual', label: '中英双语' },
                  ] as Array<{ id: LanguageMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSetting('language', opt.id)}
                    className={`rounded-2xl border-2 py-2.5 text-xs font-black ${
                      settings.language === opt.id
                        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                        : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Card count */}
            <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
              <div className="mb-1 text-sm font-black text-[#5C4332]">
                每题显示卡片数
              </div>
              <p className="mb-2.5 text-[11px] font-medium text-[#9C826E]">
                2 岁起步推荐「2 张」，更简单更有成就感。
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: 2, label: '2 张' },
                    { id: 3, label: '3 张' },
                    { id: 4, label: '4 张' },
                    { id: 'auto', label: '自动递进' },
                  ] as Array<{ id: CardCountSetting; label: string }>
                ).map((opt) => (
                  <button
                    key={String(opt.id)}
                    type="button"
                    onClick={() => updateSetting('cardCount', opt.id)}
                    className={`rounded-2xl border-2 py-2.5 text-xs font-black ${
                      settings.cardCount === opt.id
                        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                        : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Switches */}
            <div className="divide-y divide-[#F2E5D3] rounded-3xl border-2 border-[#F2DFC6] bg-white px-4 shadow-sm">
              <ToggleRow
                title="趣味音效"
                desc="点击泡泡音、答对木琴音、彩蛋欢呼"
                checked={settings.soundEnabled}
                onChange={(v) => updateSetting('soundEnabled', v)}
              />
              <ToggleRow
                title="语音提问与表扬"
                desc="自动播报问题和夸奖语（录音 > 克隆音色 > 系统TTS）"
                checked={settings.voiceEnabled}
                onChange={(v) => updateSetting('voiceEnabled', v)}
              />
              <ToggleRow
                title="连错 2 次微光提示"
                desc="正确答案边缘柔和发光，帮助宝宝建立信心"
                checked={settings.hintAfterTwoMisses}
                onChange={(v) => updateSetting('hintAfterTwoMisses', v)}
              />
            </div>

            {/* QR Code Share */}
            <div className="flex flex-col items-center rounded-3xl border-2 border-[#F2DFC6] bg-white p-5 text-center shadow-sm">
              <div className="text-sm font-black text-[#5C4332]">
                手机扫码直接打开
              </div>
              <p className="mt-1 text-xs font-medium text-[#9C826E]">
                部署后，把下方网址替换为正式域名即可生成永久二维码
              </p>

              <div className="my-4 flex h-[200px] w-[200px] items-center justify-center rounded-3xl border-2 border-[#F2E5D3] bg-white p-2 shadow-inner">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="游戏二维码"
                    className="h-full w-full rounded-2xl"
                  />
                ) : (
                  <span className="text-xs font-bold text-[#9C826E]">
                    请输入有效网址
                  </span>
                )}
              </div>

              <input
                type="url"
                value={shareUrl}
                onChange={(e) => setShareUrl(e.target.value)}
                placeholder="https://你的域名/"
                className="w-full rounded-2xl border-2 border-[#E5D3BD] bg-[#FFFDF8] px-3 py-2 text-center text-xs font-bold text-[#5C4332] outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="rounded-3xl border-2 border-[#EDE0CE] bg-[#FFFCF5] p-4 text-xs leading-relaxed text-[#7A5E48]">
              <h3 className="mb-1.5 font-black text-[#5C4332]">
                免费部署说明（支持 AI 图库与音色克隆）
              </h3>
              <ul className="list-disc space-y-1 pl-4 font-medium">
                <li>
                  <strong>Cloudflare Pages（强烈推荐）</strong>：推送仓库后连接 Cloudflare Pages，构建命令填
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">npm run build</code>
                  ，输出目录填
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">dist</code>
                  ，并在环境变量添加
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">SILICONFLOW_API_KEY</code>
                  ，内置的
                  <code className="mx-1 rounded bg-[#F2E5D3] px-1">functions/api/</code>
                  会自动启用！
                </li>
                <li>
                  <strong>手机全屏玩法</strong>：用 Safari / Chrome 打开后选择「添加到主屏幕」，即可像 App 一样全屏游玩。
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <div>
        <div className="text-sm font-black text-[#5C4332]">{title}</div>
        <div className="text-[11px] font-medium text-[#9C826E]">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-13 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-[#10B981]' : 'bg-[#D6C7B5]'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-7' : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}
