import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Mic,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  PRAISE_RECORDING_KEY,
  type GameItem,
  type GameSettings,
} from '../data/items';
import {
  buildRecordingKey,
  countClonedAudioByVoice,
  deleteRecording,
  getAllRecordingKeys,
  getRecording,
  saveRecording,
} from '../services/storageService';
import {
  isRecordingSupported,
  startVoiceRecording,
  type ActiveRecordingSession,
} from '../services/recorderService';
import {
  previewRecordingBlob,
  speakSampleWithClonedVoice,
  stopSpeaking,
} from '../services/speechService';
import {
  cloneParentVoice,
  deleteParentClonedVoice,
  prewarmClonedVoices,
} from '../services/aiStudioService';

interface VoiceCloneTabProps {
  settings: GameSettings;
  items: GameItem[];
  onChangeSettings: (next: GameSettings) => void;
  onFlashStatus: (msg: string) => void;
}

const DEFAULT_SAMPLE_SCRIPT =
  '宝贝你好呀，今天天气真不错，我们一起来找可爱的小动物和好吃的水果吧，你真棒！';

export function VoiceCloneTab({
  settings,
  items,
  onChangeSettings,
  onFlashStatus,
}: VoiceCloneTabProps) {
  const recSupported = isRecordingSupported();

  // ---- Voice Clone state ----
  const [sampleScript, setSampleScript] = useState(DEFAULT_SAMPLE_SCRIPT);
  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleLabel, setSampleLabel] = useState<string>('');
  const [sampleRecording, setSampleRecording] = useState(false);
  const [sampleElapsedSec, setSampleElapsedSec] = useState(0);
  const sampleSessionRef = useRef<ActiveRecordingSession | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const [cloning, setCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');
  const [auditionText, setAuditionText] = useState('哪一个是小马呀？找到它，宝宝真棒！');
  const [auditioning, setAuditioning] = useState(false);

  const [cachedCount, setCachedCount] = useState(0);
  const [prewarming, setPrewarming] = useState(false);
  const [prewarmMsg, setPrewarmMsg] = useState('');
  const [prewarmPct, setPrewarmPct] = useState(0);

  // ---- Manual Per-Item Recording (collapsible) ----
  const [showManual, setShowManual] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'zh' | 'en'>('zh');
  const [recordingKeys, setRecordingKeys] = useState<Set<string>>(new Set());
  const [activeRecKey, setActiveRecKey] = useState<string | null>(null);
  const manualSessionRef = useRef<ActiveRecordingSession | null>(null);

  useEffect(() => {
    void getAllRecordingKeys().then(setRecordingKeys);
    if (settings.clonedVoiceUri) {
      void countClonedAudioByVoice(settings.clonedVoiceUri).then(setCachedCount);
    }
    return () => {
      sampleSessionRef.current?.cancel();
      manualSessionRef.current?.cancel();
      stopSpeaking();
    };
  }, [settings.clonedVoiceUri]);

  const handleToggleSampleRecord = async () => {
    setCloneError('');
    if (sampleRecording && sampleSessionRef.current) {
      const session = sampleSessionRef.current;
      sampleSessionRef.current = null;
      setSampleRecording(false);
      const { blob } = await session.stop();
      if (blob.size > 0) {
        setSampleBlob(blob);
        setSampleLabel(`已录制 ${(blob.size / 1024).toFixed(0)} KB 采样音频`);
      }
      return;
    }

    try {
      setSampleElapsedSec(0);
      const session = await startVoiceRecording(
        15000,
        ({ blob }) => {
          sampleSessionRef.current = null;
          setSampleRecording(false);
          if (blob.size > 0) {
            setSampleBlob(blob);
            setSampleLabel(`已达到15秒上限（${(blob.size / 1024).toFixed(0)} KB）`);
          }
        },
        (elapsed) => setSampleElapsedSec(Math.round(elapsed / 100) / 10),
      );
      sampleSessionRef.current = session;
      setSampleRecording(true);
    } catch {
      setCloneError('无法访问麦克风，请允许权限或在 HTTPS 网址下使用，也可以直接上传录音文件。');
    }
  };

  const handleUploadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCloneError('');
    setSampleBlob(file);
    setSampleLabel(`已选择：${file.name}`);
  };

  const handleCloneVoice = async () => {
    if (!sampleBlob) {
      setCloneError('请先录制或上传一段约 8～12 秒的清晰人声采样。');
      return;
    }
    if (!sampleScript.trim()) {
      setCloneError('请填写与录音内容一致的参考文字（CosyVoice2 克隆必需）。');
      return;
    }

    setCloneError('');
    setCloning(true);
    try {
      const { uri, customName } = await cloneParentVoice({
        audioBlob: sampleBlob,
        text: sampleScript.trim(),
        customName: `parent_${Date.now().toString(36)}`,
        settings,
      });
      onChangeSettings({
        ...settings,
        clonedVoiceUri: uri,
        clonedVoiceName: customName,
        clonedVoiceEnabled: true,
      });
      setCachedCount(0);
      onFlashStatus('太棒啦！你的专属音色已克隆完成！');
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : '克隆失败，请检查网络和 API Key。');
    } finally {
      setCloning(false);
    }
  };

  const handleAudition = async () => {
    if (!settings.clonedVoiceUri || !auditionText.trim()) return;
    setCloneError('');
    setAuditioning(true);
    try {
      await speakSampleWithClonedVoice(auditionText.trim(), settings.clonedVoiceUri, settings);
      setCachedCount(await countClonedAudioByVoice(settings.clonedVoiceUri));
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : '试听合成失败');
    } finally {
      setAuditioning(false);
    }
  };

  const handlePrewarmAll = async () => {
    if (!settings.clonedVoiceUri) return;
    setCloneError('');
    setPrewarming(true);
    setPrewarmPct(0);
    setPrewarmMsg('准备批量合成…');
    try {
      const { generated, skipped } = await prewarmClonedVoices(
        items,
        settings.language,
        settings.clonedVoiceUri,
        settings,
        (done, total, label) => {
          setPrewarmPct(total > 0 ? Math.round((done / total) * 100) : 100);
          setPrewarmMsg(`${label} (${done}/${total})`);
        },
      );
      setCachedCount(await countClonedAudioByVoice(settings.clonedVoiceUri));
      onFlashStatus(`完成！新合成 ${generated} 条，复用缓存 ${skipped} 条`);
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : '批量合成中断，已合成的语音已自动缓存。');
    } finally {
      setPrewarming(false);
    }
  };

  const handleDeleteClonedVoice = async () => {
    if (!settings.clonedVoiceUri) return;
    await deleteParentClonedVoice(settings.clonedVoiceUri, settings);
    onChangeSettings({
      ...settings,
      clonedVoiceUri: undefined,
      clonedVoiceName: undefined,
    });
    setCachedCount(0);
    onFlashStatus('已删除克隆音色与缓存');
  };

  // Manual per-item recording handlers
  const refreshRecKeys = async () => {
    setRecordingKeys(await getAllRecordingKeys());
  };

  const handleToggleManualRecord = async (itemId: string) => {
    const key = buildRecordingKey(itemId, voiceLang);
    if (activeRecKey === key && manualSessionRef.current) {
      const session = manualSessionRef.current;
      manualSessionRef.current = null;
      setActiveRecKey(null);
      const { blob, mimeType } = await session.stop();
      if (blob.size > 0) {
        await saveRecording(key, blob, mimeType);
        await refreshRecKeys();
        onFlashStatus('单条录音已保存');
      }
      return;
    }

    if (manualSessionRef.current) {
      manualSessionRef.current.cancel();
      manualSessionRef.current = null;
      setActiveRecKey(null);
    }

    try {
      const session = await startVoiceRecording(6000, async ({ blob, mimeType }) => {
        manualSessionRef.current = null;
        setActiveRecKey(null);
        if (blob.size > 0) {
          await saveRecording(key, blob, mimeType);
          await refreshRecKeys();
          onFlashStatus('已达到6秒上限并自动保存');
        }
      });
      manualSessionRef.current = session;
      setActiveRecKey(key);
    } catch {
      onFlashStatus('无法使用麦克风，请检查浏览器权限或 HTTPS 环境');
    }
  };

  const handlePlayManual = async (itemId: string) => {
    const rec = await getRecording(buildRecordingKey(itemId, voiceLang));
    if (rec) await previewRecordingBlob(rec.blob);
  };

  const handleDeleteManual = async (itemId: string) => {
    await deleteRecording(buildRecordingKey(itemId, voiceLang));
    await refreshRecKeys();
    onFlashStatus('已恢复为克隆音色 / 默认语音');
  };

  const voiceItems = [
    { id: PRAISE_RECORDING_KEY, label: '答对表扬语（通用）', sub: '如“太棒啦！宝宝真聪明！”' },
    ...items.map((item) => ({
      id: item.id,
      label: voiceLang === 'zh' ? item.zhName : item.enName,
      sub: voiceLang === 'zh' ? item.zhPrompt : item.enPrompt,
    })),
  ];

  return (
    <div className="mx-auto max-w-md space-y-4">
      {/* Active Cloned Voice Status */}
      {settings.clonedVoiceUri && (
        <div className="rounded-3xl border-2 border-[#86EFAC] bg-[#F0FDF4] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-black text-[#15803D]">
                <Sparkles className="h-4 w-4" />
                <span>我的专属音色已启用</span>
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-[#166534]">
                本机已缓存 {cachedCount} 条语音（离线秒播，零重复扣费）
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.clonedVoiceEnabled}
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  clonedVoiceEnabled: !settings.clonedVoiceEnabled,
                })
              }
              className={`relative h-7 w-13 shrink-0 rounded-full transition-colors ${
                settings.clonedVoiceEnabled ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  settings.clonedVoiceEnabled ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          {/* Audition any sentence */}
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={auditionText}
              onChange={(e) => setAuditionText(e.target.value)}
              placeholder="输入任意一句话试听你的音色"
              className="min-w-0 flex-1 rounded-xl border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
            />
            <button
              type="button"
              disabled={auditioning}
              onClick={() => void handleAudition()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#10B981] px-3 py-1.5 text-xs font-black text-white active:scale-95 disabled:opacity-50"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{auditioning ? '合成中' : '试听'}</span>
            </button>
          </div>

          {/* Prewarm all cards */}
          <button
            type="button"
            disabled={prewarming}
            onClick={() => void handlePrewarmAll()}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#DCFCE7] py-2 text-xs font-black text-[#15803D] active:scale-[0.98] disabled:opacity-50"
          >
            <Wand2 className="h-4 w-4" />
            <span>
              {prewarming ? '正在预生成全库提问语音…' : '用我的音色一键预生成全库提问语音'}
            </span>
          </button>

          {prewarming && (
            <div className="mt-2 space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                  style={{ width: `${prewarmPct}%` }}
                />
              </div>
              <p className="text-center text-[10px] font-bold text-[#15803D]">{prewarmMsg}</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleDeleteClonedVoice()}
            className="mt-2.5 flex w-full items-center justify-center gap-1 text-[11px] font-bold text-[#DC2626]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>删除该音色并重新采样</span>
          </button>
        </div>
      )}

      {/* Voice Clone Studio */}
      <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-black text-[#5C4332]">
          <Mic className="h-4.5 w-4.5 text-[#F59E0B]" />
          <span>一键复刻我的音色（CosyVoice2）</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed font-medium text-[#9C826E]">
          只需在安静环境下朗读 8～12 秒，以后所有新生成的题目和夸奖都会自动用<strong>你的声音</strong>读给宝宝听！
        </p>

        {/* Reference script */}
        <label className="mt-3 block text-[11px] font-bold text-[#7A5E48]">
          参考朗读稿（请与录音内容保持完全一致）：
        </label>
        <textarea
          rows={3}
          value={sampleScript}
          onChange={(e) => setSampleScript(e.target.value)}
          className="mt-1 w-full rounded-2xl border-2 border-[#EFE0CC] bg-[#FFFDF8] p-2.5 text-xs font-bold leading-relaxed text-[#5C4332] outline-none focus:border-[#F59E0B]"
        />

        {/* Record / Upload buttons */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!recSupported}
            onClick={() => void handleToggleSampleRecord()}
            className={`flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-black text-white shadow-sm active:scale-95 disabled:opacity-40 ${
              sampleRecording ? 'animate-pulse bg-[#EF4444]' : 'bg-[#FF9F43]'
            }`}
          >
            {sampleRecording ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                <span>停止 ({sampleElapsedSec.toFixed(1)}s)</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                <span>开始采样录音</span>
              </>
            )}
          </button>

          <input
            ref={uploadRef}
            type="file"
            accept="audio/*"
            onChange={handleUploadAudioFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#F5B57C] bg-[#FFF8EE] py-3 text-xs font-black text-[#D97706] active:scale-95"
          >
            <Upload className="h-4 w-4" />
            <span>上传录音文件</span>
          </button>
        </div>

        {sampleBlob && (
          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#FFF6E8] px-3 py-2 text-[11px] font-bold text-[#9A5B13]">
            <span className="truncate">{sampleLabel}</span>
            <button
              type="button"
              onClick={() => void previewRecordingBlob(sampleBlob)}
              className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[#D97706] shadow-sm"
            >
              <Play className="h-3 w-3 fill-current" />
              试听
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={cloning || !sampleBlob}
          onClick={() => void handleCloneVoice()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#059669] bg-gradient-to-b from-[#34D399] to-[#10B981] py-3 text-sm font-black text-white shadow-md active:translate-y-0.5 disabled:opacity-50"
        >
          <Sparkles className="h-4.5 w-4.5" />
          <span>{cloning ? '正在上传并克隆音色…' : '开始克隆我的音色'}</span>
        </button>

        {cloneError && (
          <div
            role="alert"
            className="mt-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#DC2626]"
          >
            {cloneError}
          </div>
        )}

        <p className="mt-2.5 text-[10px] leading-relaxed text-[#9C826E]">
          提示：硅基流动自定义音色克隆需在官网完成实名认证；若需配置 API Key，请在「AI 图库」页顶部填入或在 Cloudflare 环境变量中设置。
        </p>
      </div>

      {/* Collapsible Manual Single-Item Recording */}
      <div className="rounded-3xl border-2 border-[#EDE0CE] bg-[#FFFCF5] p-3.5">
        <button
          type="button"
          onClick={() => setShowManual((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div>
            <div className="text-xs font-black text-[#5C4332]">
              手动单条录音（可选，优先级最高）
            </div>
            <div className="text-[10px] font-medium text-[#9C826E]">
              若想对某个词亲口单独录制，会覆盖克隆音色
            </div>
          </div>
          {showManual ? (
            <ChevronUp className="h-4 w-4 text-[#8E715B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#8E715B]" />
          )}
        </button>

        {showManual && (
          <div className="mt-3 space-y-2.5 border-t border-[#EFE0CC] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#7A5E48]">录音语言</span>
              <div className="flex gap-1.5">
                {(['zh', 'en'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      manualSessionRef.current?.cancel();
                      setActiveRecKey(null);
                      setVoiceLang(lang);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-black ${
                      voiceLang === lang
                        ? 'bg-[#F59E0B] text-white'
                        : 'bg-[#F5EBDC] text-[#8E715B]'
                    }`}
                  >
                    {lang === 'zh' ? '中文' : 'English'}
                  </button>
                ))}
              </div>
            </div>

            {voiceItems.map((entry) => {
              const key = buildRecordingKey(entry.id, voiceLang);
              const hasRec = recordingKeys.has(key);
              const isRec = activeRecKey === key;

              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#F0DFC8] bg-white px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-[#5C4332]">
                      {entry.label}
                      {hasRec && (
                        <span className="ml-1.5 rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                          已录
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] font-medium text-[#9C826E]">
                      {entry.sub}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {hasRec && !isRec && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handlePlayManual(entry.id)}
                          aria-label="试听录音"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteManual(entry.id)}
                          aria-label="删除录音"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!recSupported}
                      onClick={() => void handleToggleManualRecord(entry.id)}
                      className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-black text-white disabled:opacity-40 ${
                        isRec ? 'animate-pulse bg-[#EF4444]' : 'bg-[#FF9F43]'
                      }`}
                    >
                      {isRec ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          <span>停止</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3 w-3" />
                          <span>{hasRec ? '重录' : '录'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
