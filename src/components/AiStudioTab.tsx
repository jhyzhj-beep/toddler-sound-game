import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_LLM_MODEL,
  type GameItem,
  type GameSettings,
  type ThemeMeta,
} from '../data/items';
import {
  addManualCard,
  checkApiHealth,
  deleteItemFromCloud,
  deleteThemeFromCloud,
  exportCatalogPack,
  generateThemePack,
  importCatalogPack,
  pushAllLocalCatalogToCloud,
  regenerateCardImage,
  testApiConnection,
  updateCustomCard,
  type ApiHealthStatus,
  type ConnectionTestResult,
} from '../services/aiStudioService';
import {
  deleteCustomItem,
  deleteCustomItemsByTheme,
  deleteCustomTheme,
  type StoredCustomTheme,
} from '../services/storageService';
import { speakPrompt } from '../services/speechService';

interface AiStudioTabProps {
  settings: GameSettings;
  themes: ThemeMeta[];
  items: GameItem[];
  customThemes: StoredCustomTheme[];
  onChangeSettings: (next: GameSettings) => void;
  onCatalogChanged: () => Promise<void>;
  onFlashStatus: (msg: string) => void;
}

const PRESET_NEW_THEMES = [
  '恐龙世界',
  '海洋动物',
  '蔬菜宝宝',
  '工程车',
  '乐器家族',
  '日常用品',
];

const COUNT_OPTIONS = [2, 4, 6, 8, 12];

export function AiStudioTab({
  settings,
  themes,
  items,
  customThemes,
  onChangeSettings,
  onCatalogChanged,
  onFlashStatus,
}: AiStudioTabProps) {
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  // Target mode: 'new' or existing theme id
  const [targetThemeId, setTargetThemeId] = useState<string>('new');
  const [customThemeName, setCustomThemeName] = useState<string>('恐龙世界');
  const [count, setCount] = useState<number>(4);
  const [synthesizeVoice, setSynthesizeVoice] = useState<boolean>(true);

  const [generating, setGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [busyCardId, setBusyCardId] = useState<string | null>(null);

  // Manual gallery card creator state
  const [showManualCard, setShowManualCard] = useState(false);
  const [manualZhName, setManualZhName] = useState('');
  const [manualEnName, setManualEnName] = useState('');
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualSaving, setManualSaving] = useState(false);
  const manualFileRef = useRef<HTMLInputElement | null>(null);
  const importPackRef = useRef<HTMLInputElement | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const [confirmDeleteThemeId, setConfirmDeleteThemeId] = useState<string | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  // Inline card editor state
  const [editingItem, setEditingItem] = useState<GameItem | null>(null);
  const [editZhName, setEditZhName] = useState('');
  const [editEnName, setEditEnName] = useState('');
  const [editZhPrompt, setEditZhPrompt] = useState('');
  const [editEnPrompt, setEditEnPrompt] = useState('');
  const [editZhPraise, setEditZhPraise] = useState('');
  const [editEnPraise, setEditEnPraise] = useState('');
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const editImageInputRef = useRef<HTMLInputElement | null>(null);

  const openEditCard = (item: GameItem) => {
    setEditingItem(item);
    setEditZhName(item.zhName);
    setEditEnName(item.enName);
    setEditZhPrompt(item.zhPrompt);
    setEditEnPrompt(item.enPrompt);
    setEditZhPraise(item.zhPraise);
    setEditEnPraise(item.enPraise);
    setEditImageFile(null);
  };

  const handleSaveCardEdit = async () => {
    if (!editingItem) return;
    setEditSaving(true);
    setErrorMsg('');
    try {
      await updateCustomCard({
        id: editingItem.id,
        zhName: editZhName,
        enName: editEnName,
        zhPrompt: editZhPrompt,
        enPrompt: editEnPrompt,
        zhPraise: editZhPraise,
        enPraise: editEnPraise,
        newImageFile: editImageFile ?? undefined,
      });
      await onCatalogChanged();
      onFlashStatus(`已更新「${editZhName.trim()}」的双语题目并同步`);
      setEditingItem(null);
      setEditImageFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存修改失败');
    } finally {
      setEditSaving(false);
    }
  };

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setTestResult(null);
    void checkApiHealth(settings).then((res) => {
      if (!active) return;
      setHealth(res);
      if (
        settings.aiProvider === 'siliconflow' &&
        ((!res.serverKeyConfigured && !settings.siliconFlowApiKey) ||
          (res.serverKeyConfigured && Boolean(settings.siliconFlowApiKey)))
      ) {
        setShowKeyConfig(true);
      }
    });
    return () => {
      active = false;
    };
    // Only re-check when key or provider changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.siliconFlowApiKey, settings.aiProvider]);

  const expandableThemes = themes.filter((t) => t.id !== 'all');
  const selectedThemeObj = expandableThemes.find((t) => t.id === targetThemeId);
  const hasManualKey = Boolean(settings.siliconFlowApiKey?.trim());
  const isOverridingServer = Boolean(health?.serverKeyConfigured && hasManualKey);
  const hasApiKey = Boolean(health?.serverKeyConfigured || hasManualKey);

  const handleTestConnection = async () => {
    setTestingConn(true);
    setTestResult(null);
    try {
      const result = await testApiConnection(settings);
      setTestResult(result);
    } finally {
      setTestingConn(false);
    }
  };

  const handleClearManualKey = () => {
    onChangeSettings({
      ...settings,
      siliconFlowApiKey: undefined,
    });
    setTestResult(null);
    onFlashStatus('已清空浏览器手填 Key，改用服务端 .env.local');
  };

  const handleGenerate = async () => {
    const themeName =
      targetThemeId === 'new'
        ? customThemeName.trim()
        : selectedThemeObj?.zhTitle || '';

    if (!themeName) {
      setErrorMsg('请先输入一个想生成的主题名称，比如“恐龙世界”或“海洋动物”。');
      return;
    }

    setErrorMsg('');
    setGenerating(true);
    setProgressPct(5);
    setProgressMsg('正在连接 AI 服务…');

    try {
      const result = await generateThemePack({
        targetThemeId,
        themeName,
        count,
        existingItems: items,
        settings,
        synthesizeVoice: synthesizeVoice && Boolean(settings.clonedVoiceUri),
        onProgress: (msg, step, total) => {
          setProgressMsg(msg);
          setProgressPct(total > 0 ? Math.min(100, Math.round((step / total) * 100)) : 50);
        },
      });
      await onCatalogChanged();
      setProgressPct(100);
      onFlashStatus(`成功为「${themeName}」生成 ${result.addedCount} 张新卡片！`);
      if (targetThemeId === 'new') {
        setTargetThemeId(result.themeId);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成失败，请稍后重试。');
    } finally {
      await onCatalogChanged();
      setGenerating(false);
    }
  };

  const handleRedrawCard = async (item: GameItem) => {
    setBusyCardId(item.id);
    setErrorMsg('');
    try {
      await regenerateCardImage(item.id, settings);
      await onCatalogChanged();
      onFlashStatus(`已重新绘制「${item.zhName}」`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '重绘失败，请重试。');
    } finally {
      setBusyCardId(null);
    }
  };

  const handleDeleteCard = async (item: GameItem) => {
    setBusyCardId(item.id);
    try {
      await deleteCustomItem(item.id);
      void deleteItemFromCloud(item.id);
      await onCatalogChanged();
      onFlashStatus(`已删除「${item.zhName}」`);
    } finally {
      setBusyCardId(null);
    }
  };

  const handleDeleteTheme = async (ct: StoredCustomTheme) => {
    if (confirmDeleteThemeId !== ct.id) {
      setConfirmDeleteThemeId(ct.id);
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmDeleteThemeId((curr) => (curr === ct.id ? null : curr));
      }, 4000);
      return;
    }
    setConfirmDeleteThemeId(null);
    await deleteCustomItemsByTheme(ct.id);
    await deleteCustomTheme(ct.id);
    void deleteThemeFromCloud(ct.id);
    if (targetThemeId === ct.id) {
      setTargetThemeId('new');
    }
    await onCatalogChanged();
    onFlashStatus(`已删除主题「${ct.zhTitle}」及其全部卡片`);
  };

  const handleToggleBuiltInThemeVisibility = (themeId: string) => {
    const currentHidden = settings.hiddenThemeIds ?? [];
    const isHidden = currentHidden.includes(themeId);
    if (!isHidden) {
      const visibleCount = expandableThemes.filter((t) => !currentHidden.includes(t.id)).length;
      if (visibleCount <= 1) {
        setErrorMsg('首页至少需要保留 1 个可见主题。');
        return;
      }
      onChangeSettings({
        ...settings,
        hiddenThemeIds: [...currentHidden, themeId],
      });
      onFlashStatus('已从首页隐藏该主题（可随时恢复显示）');
    } else {
      onChangeSettings({
        ...settings,
        hiddenThemeIds: currentHidden.filter((id) => id !== themeId),
      });
      onFlashStatus('已在首页恢复显示该主题');
    }
  };

  const handleClearBuiltInExpansions = async (theme: ThemeMeta) => {
    const addedItems = items.filter((i) => i.theme === theme.id && i.isCustom);
    if (addedItems.length === 0) return;
    await deleteCustomItemsByTheme(theme.id);
    for (const item of addedItems) {
      void deleteItemFromCloud(item.id);
    }
    await onCatalogChanged();
    onFlashStatus(`已清空「${theme.zhTitle}」的 ${addedItems.length} 张 AI 扩充卡片`);
  };

  const handlePushAllToCloud = async () => {
    setPackBusy(true);
    setErrorMsg('');
    try {
      const { themesSynced, itemsSynced } = await pushAllLocalCatalogToCloud();
      if (themesSynced === 0 && itemsSynced === 0) {
        setErrorMsg('本机还没有可同步的自定义主题或卡片。');
        return;
      }
      onFlashStatus(`已同步 ${themesSynced} 个主题、${itemsSynced} 张卡片到云端！`);
    } catch {
      setErrorMsg('同步到云端失败，请检查网络后重试。');
    } finally {
      setPackBusy(false);
    }
  };

  const handleExportPack = async () => {
    setPackBusy(true);
    setErrorMsg('');
    try {
      const { blob, themeCount, itemCount } = await exportCatalogPack();
      if (itemCount === 0) {
        setErrorMsg('目前还没有可导出的自定义卡片，请先生成或添加卡片。');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `toddler-theme-pack-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onFlashStatus(`已导出 ${themeCount} 个主题、${itemCount} 张卡片`);
    } catch {
      setErrorMsg('导出图库包失败，请重试。');
    } finally {
      setPackBusy(false);
    }
  };

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPackBusy(true);
    setErrorMsg('');
    try {
      const { themesAdded, itemsAdded } = await importCatalogPack(file);
      await onCatalogChanged();
      onFlashStatus(`导入成功：${themesAdded} 个主题、${itemsAdded} 张卡片`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导入失败，请检查文件。');
    } finally {
      setPackBusy(false);
    }
  };

  const handleSaveManualCard = async () => {
    if (!manualFile) {
      setErrorMsg('请先从相册选择一张图片。');
      return;
    }
    if (!manualZhName.trim()) {
      setErrorMsg('请填写图案的中文名称。');
      return;
    }
    setErrorMsg('');
    setManualSaving(true);
    try {
      const res = await addManualCard({
        targetThemeId,
        newThemeName: customThemeName,
        zhName: manualZhName,
        enName: manualEnName || undefined,
        file: manualFile,
      });
      await onCatalogChanged();
      if (targetThemeId === 'new') {
        setTargetThemeId(res.themeId);
      }
      onFlashStatus(`已手动添加卡片「${manualZhName.trim()}」`);
      setManualZhName('');
      setManualEnName('');
      setManualFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '添加失败，请重试。');
    } finally {
      setManualSaving(false);
    }
  };

  const customItems = items.filter((item) => item.isCustom);
  const isFreeMode = settings.aiProvider !== 'siliconflow';

  return (
    <div className="mx-auto max-w-md space-y-4">
      {/* API Status & Key Configuration */}
      <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-3.5 shadow-sm">
        <button
          type="button"
          onClick={() => setShowKeyConfig((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                isFreeMode
                  ? 'bg-[#10B981]'
                  : isOverridingServer
                    ? 'bg-[#F59E0B]'
                    : hasApiKey
                      ? 'bg-[#10B981]'
                      : 'bg-[#F59E0B]'
              }`}
            />
            <span className="text-xs font-black text-[#5C4332]">
              {isFreeMode
                ? health?.cfAiAvailable
                  ? '免费 AI 引擎已就绪（Cloudflare FLUX · 无需充值）'
                  : '免费 AI 引擎已就绪（免 Key 免费通道 · 无需充值）'
                : isOverridingServer
                  ? '正在使用浏览器手填 Key（已覆盖服务端 .env.local）'
                  : health?.serverKeyConfigured
                    ? '已连接服务端 SiliconFlow 密钥'
                    : hasManualKey
                      ? '已使用本机填入的 API Key'
                      : '未检测到 API Key（点击配置）'}
            </span>
          </div>
          {showKeyConfig ? (
            <ChevronUp className="h-4 w-4 text-[#8E715B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#8E715B]" />
          )}
        </button>

        {showKeyConfig && (
          <div className="mt-3 space-y-2.5 border-t border-[#F3E6D3] pt-3">
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#7A5E48]">
                <KeyRound className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span>硅基流动 API Key（可选覆盖，仅存本机）</span>
              </label>
              <input
                type="password"
                value={settings.siliconFlowApiKey ?? ''}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    siliconFlowApiKey: e.target.value.trim() || undefined,
                  })
                }
                placeholder="pk-... 或 sk-...（已配 .env.local / 环境变量请留空）"
                className="w-full rounded-xl border border-[#E5D3BD] bg-[#FFFDF8] px-3 py-2 text-xs font-medium text-[#5C4332] outline-none focus:border-[#F59E0B]"
              />
              {isOverridingServer && (
                <button
                  type="button"
                  onClick={handleClearManualKey}
                  className="mt-2 w-full rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-3 py-1.5 text-[11px] font-black text-[#B45309] active:scale-[0.98]"
                >
                  清空手填 Key，改用服务端 .env.local
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testingConn}
                onClick={() => void handleTestConnection()}
                className="rounded-xl border border-[#E5D3BD] bg-[#FFF8EE] px-3 py-1.5 text-[11px] font-black text-[#D97706] active:scale-95 disabled:opacity-50"
              >
                {testingConn ? '测试中…' : '测试连接'}
              </button>
              {hasManualKey && !isOverridingServer && (
                <button
                  type="button"
                  onClick={handleClearManualKey}
                  className="rounded-xl border border-[#E5D3BD] bg-white px-3 py-1.5 text-[11px] font-bold text-[#8E715B]"
                >
                  清空输入框
                </button>
              )}
            </div>

            {testResult && (
              <div
                role="status"
                className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${
                  testResult.ok
                    ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                }`}
              >
                {testResult.ok
                  ? `✅ 连接成功（来源：${testResult.keySource === 'header' ? '浏览器手填 Key' : '服务端 .env.local / 环境变量'}）`
                  : testResult.error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#9C826E]">
                  出题大模型（推荐免费 30B）
                </label>
                <input
                  type="text"
                  list="llm-model-presets"
                  value={settings.llmModel}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      llmModel: e.target.value || DEFAULT_LLM_MODEL,
                    })
                  }
                  className="w-full rounded-xl border border-[#E5D3BD] bg-[#FFFDF8] px-2.5 py-1.5 text-[11px] font-medium text-[#5C4332] outline-none focus:border-[#F59E0B]"
                />
                <datalist id="llm-model-presets">
                  <option value="Qwen/Qwen3-30B-A3B-Instruct-2507" />
                  <option value="Qwen/Qwen2.5-7B-Instruct" />
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#9C826E]">
                  卡通生图模型（推荐 Kolors）
                </label>
                <input
                  type="text"
                  list="image-model-presets"
                  value={settings.imageModel}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      imageModel: e.target.value || DEFAULT_IMAGE_MODEL,
                    })
                  }
                  className="w-full rounded-xl border border-[#E5D3BD] bg-[#FFFDF8] px-2.5 py-1.5 text-[11px] font-medium text-[#5C4332] outline-none focus:border-[#F59E0B]"
                />
                <datalist id="image-model-presets">
                  <option value="Kwai-Kolors/Kolors" />
                  <option value="Qwen/Qwen-Image" />
                </datalist>
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-[#9C826E]">
              获取密钥：登录 <strong>cloud.siliconflow.cn</strong> 创建 API Key；推荐线上部署时直接填进 Cloudflare Pages 环境变量 <code className="rounded bg-[#F2E5D3] px-1">SILICONFLOW_API_KEY</code>，手机端无需输入。
            </p>
          </div>
        )}
      </div>

      {/* Generator Card */}
      <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[#5C4332]">
            <Wand2 className="h-4.5 w-4.5 text-[#F59E0B]" />
            <span>按主题随机生成新图库 & 问题</span>
          </div>
        </div>

        {/* Provider Toggle */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FAF2E6] p-1">
          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, aiProvider: 'free' })}
            className={`rounded-xl py-1.5 text-[11px] font-black transition-all ${
              isFreeMode
                ? 'bg-white text-[#059669] shadow-sm'
                : 'text-[#8E715B]'
            }`}
          >
            免费通道（推荐 · 0元）
          </button>
          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, aiProvider: 'siliconflow' })}
            className={`rounded-xl py-1.5 text-[11px] font-black transition-all ${
              !isFreeMode
                ? 'bg-white text-[#C26A14] shadow-sm'
                : 'text-[#8E715B]'
            }`}
          >
            硅基流动通道
          </button>
        </div>

        <p className="mt-2 text-[11px] font-medium text-[#9C826E]">
          {isFreeMode
            ? '使用 Cloudflare FLUX（每日免费约50张）+ Pollinations 免 Key 自动兜底，图片永久存本机离线秒开。'
            : '使用你的硅基流动 API Key 生成（若余额不足请切回「免费通道」）。'}
        </p>

        {/* Choose expand existing or create new */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {expandableThemes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTargetThemeId(t.id)}
              className={`rounded-full border-2 px-3 py-1 text-[11px] font-extrabold transition-all ${
                targetThemeId === t.id
                  ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                  : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
              }`}
            >
              扩充「{t.zhTitle}」
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTargetThemeId('new')}
            className={`rounded-full border-2 px-3 py-1 text-[11px] font-extrabold transition-all ${
              targetThemeId === 'new'
                ? 'border-[#8B5CF6] bg-[#EDE9FE] text-[#6D28D9]'
                : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
            }`}
          >
            + 新建主题
          </button>
        </div>

        {/* New theme name input + presets */}
        {targetThemeId === 'new' && (
          <div className="mt-3 space-y-2 rounded-2xl bg-[#FAF5FF] p-3">
            <input
              type="text"
              value={customThemeName}
              onChange={(e) => setCustomThemeName(e.target.value)}
              placeholder="输入任意主题，如：恐龙世界、厨房用品"
              className="w-full rounded-xl border-2 border-[#DDD6FE] bg-white px-3 py-2 text-xs font-bold text-[#5C4332] outline-none focus:border-[#8B5CF6]"
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESET_NEW_THEMES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomThemeName(preset)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    customThemeName === preset
                      ? 'bg-[#8B5CF6] text-white'
                      : 'bg-white text-[#7C3AED]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Count & Voice toggle */}
        <div className="mt-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-[#7A5E48]">数量：</span>
            {COUNT_OPTIONS.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setCount(num)}
                className={`rounded-full border px-3 py-1 text-[11px] font-black ${
                  count === num
                    ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                    : 'border-[#E5D3BD] bg-white text-[#8E715B]'
                }`}
              >
                {num}张
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7A5E48]">
            <input
              type="checkbox"
              checked={synthesizeVoice}
              disabled={!settings.clonedVoiceUri}
              onChange={(e) => setSynthesizeVoice(e.target.checked)}
              className="h-4 w-4 accent-[#F59E0B]"
            />
            <span>{settings.clonedVoiceUri ? '同步克隆提问语音' : '未克隆音色（克隆后可同步生成语音）'}</span>
          </label>
        </div>

        {/* Generate CTA */}
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerate()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#D97706] bg-gradient-to-b from-[#FFB347] to-[#FF8C24] py-3.5 text-sm font-black text-white shadow-md transition-transform active:translate-y-0.5 active:scale-[0.99] disabled:opacity-60"
        >
          <Sparkles className="h-4.5 w-4.5" />
          <span>{generating ? 'AI 正在创作中…' : '一键随机生成新图库'}</span>
        </button>

        {/* Progress Bar */}
        {generating && (
          <div className="mt-3 space-y-1.5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3E6D3]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF9F43] to-[#F59E0B] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-center text-[11px] font-bold text-[#C26A14]">
              {progressMsg}
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#DC2626]"
          >
            {errorMsg}
          </div>
        )}
      </div>

      {/* Manual Gallery Card Creator (Always Free Unlimited) */}
      <div className="rounded-3xl border-2 border-[#EDE0CE] bg-[#FFFCF5] p-3.5">
        <button
          type="button"
          onClick={() => setShowManualCard((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-[#10B981]" />
            <div>
              <div className="text-xs font-black text-[#5C4332]">
                从相册手动添加卡片（永久免费不限量）
              </div>
              <div className="text-[10px] font-medium text-[#9C826E]">
                随时选自己喜欢的绘本图，填名字就能加入上面选中的主题
              </div>
            </div>
          </div>
          {showManualCard ? (
            <ChevronUp className="h-4 w-4 text-[#8E715B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#8E715B]" />
          )}
        </button>

        {showManualCard && (
          <div className="mt-3 space-y-2.5 border-t border-[#EFE0CC] pt-3">
            <input
              ref={manualFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                setManualFile(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => manualFileRef.current?.click()}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#6EE7B7] bg-[#ECFDF5] py-2.5 text-xs font-black text-[#059669] active:scale-[0.98]"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{manualFile ? `已选：${manualFile.name}` : '选择图片'}</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={manualZhName}
                onChange={(e) => setManualZhName(e.target.value)}
                placeholder="中文名（如：挖掘机）"
                className="rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-2 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
              />
              <input
                type="text"
                value={manualEnName}
                onChange={(e) => setManualEnName(e.target.value)}
                placeholder="英文名（可选）"
                className="rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-2 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
              />
            </div>
            <button
              type="button"
              disabled={manualSaving}
              onClick={() => void handleSaveManualCard()}
              className="w-full rounded-xl bg-[#10B981] py-2.5 text-xs font-black text-white active:scale-[0.98] disabled:opacity-50"
            >
              {manualSaving ? '正在保存…' : `添加到「${targetThemeId === 'new' ? customThemeName || '新主题' : selectedThemeObj?.zhTitle || ''}」`}
            </button>
          </div>
        )}
      </div>

      {/* Cross-device sync (Cloudflare KV + Portable Export/Import) */}
      <div className="rounded-3xl border-2 border-[#EDE0CE] bg-white p-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-black text-[#5C4332]">
            跨设备同步（电脑 ↔ 手机）
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              health?.cloudSyncAvailable
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {health?.cloudSyncAvailable ? '云端自动同步已开启' : '仅存本机'}
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-[#9C826E]">
          {health?.cloudSyncAvailable
            ? '在任意设备生成的主题和卡片会自动同步到其他扫码打开的手机。'
            : '当前生成的主题仅保存在本机浏览器，换手机扫码不会自动出现；可导出图库包发到微信在手机上导入。'}
        </p>
        <input
          ref={importPackRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImportPack(e)}
          className="hidden"
        />
        {health?.cloudSyncAvailable && (
          <button
            type="button"
            disabled={packBusy}
            onClick={() => void handlePushAllToCloud()}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#10B981] py-2 text-[11px] font-black text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4" />
            <span>{packBusy ? '正在同步到云端…' : '将本机已有图库同步到云端'}</span>
          </button>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={packBusy}
            onClick={() => void handleExportPack()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5D3BD] bg-[#FFF8EE] py-2 text-[11px] font-black text-[#D97706] active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出图库包</span>
          </button>
          <button
            type="button"
            disabled={packBusy}
            onClick={() => importPackRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] py-2 text-[11px] font-black text-[#059669] active:scale-[0.98] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>导入图库包</span>
          </button>
        </div>
      </div>

      {/* Theme Management & Deletion Config */}
      <div className="rounded-3xl border-2 border-[#EDE0CE] bg-[#FFFCF5] p-3.5 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-xs font-black text-[#5C4332]">
            主题管理与删除配置
          </div>
          <span className="text-[10px] font-semibold text-[#9C826E]">
            自定义主题可删除 · 内置主题可隐藏
          </span>
        </div>

        {/* Custom AI Themes */}
        {customThemes.length > 0 && (
          <div className="mb-3 space-y-2">
            <div className="text-[10px] font-bold text-[#8E715B]">
              自定义主题（{customThemes.length} 个）
            </div>
            {customThemes.map((ct) => {
              const cardCount = items.filter((i) => i.theme === ct.id).length;
              const confirming = confirmDeleteThemeId === ct.id;
              return (
                <div
                  key={ct.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5D3BD] bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-[#5C4332]">
                      {ct.zhTitle}
                    </div>
                    <div className="text-[10px] font-medium text-[#9C826E]">
                      {cardCount} 张卡片{health?.cloudSyncAvailable ? ' · 删除后同步移除手机端' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTheme(ct)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black transition-all active:scale-95 ${
                      confirming
                        ? 'bg-[#DC2626] text-white shadow'
                        : 'bg-[#FEE2E2] text-[#DC2626]'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{confirming ? '确认删除？' : '删除主题'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Built-in Themes Show/Hide & Clear Expansions */}
        <div className="space-y-2">
          <div className="text-[10px] font-bold text-[#8E715B]">
            内置主题显示开关
          </div>
          {expandableThemes
            .filter((t) => !t.isCustom)
            .map((theme) => {
              const isHidden = (settings.hiddenThemeIds ?? []).includes(theme.id);
              const extraCount = items.filter((i) => i.theme === theme.id && i.isCustom).length;
              const totalCount = items.filter((i) => i.theme === theme.id).length;
              return (
                <div
                  key={theme.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#EDE0CE] bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div
                      className={`truncate text-xs font-black ${
                        isHidden ? 'text-[#A89684] line-through' : 'text-[#5C4332]'
                      }`}
                    >
                      {theme.zhTitle}
                    </div>
                    <div className="text-[10px] font-medium text-[#9C826E]">
                      共 {totalCount} 张{extraCount > 0 ? `（含扩充 ${extraCount} 张）` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {extraCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleClearBuiltInExpansions(theme)}
                        className="rounded-xl bg-[#FEF3C7] px-2 py-1 text-[10px] font-bold text-[#B45309]"
                      >
                        清空扩充
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleBuiltInThemeVisibility(theme.id)}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black ${
                        isHidden
                          ? 'bg-[#E5E7EB] text-[#4B5563]'
                          : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {isHidden ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>已隐藏</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>显示中</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Manage Custom Cards */}
      {customItems.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-black text-[#8E715B]">
            已生成的 AI 卡片（{customItems.length} 张）
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            {customItems.map((item) => {
              const busy = busyCardId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex flex-col rounded-2xl border-2 border-[#F2DFC6] bg-white p-2.5 shadow-sm"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#FFFDF7]">
                    <img
                      src={item.image}
                      alt={item.zhName}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="mt-1.5 truncate text-center text-xs font-black text-[#5C4332]">
                    {item.zhName}
                  </div>
                  <div className="truncate text-center text-[10px] font-medium text-[#9C826E]">
                    {item.zhPrompt}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => void speakPrompt(item, settings)}
                      aria-label="试听提问"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCard(item)}
                      aria-label="编辑答案与双语"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRedrawCard(item)}
                      aria-label="重新绘图"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309] disabled:opacity-40"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteCard(item)}
                      aria-label="删除卡片"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inline Card Editor Modal */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#F2DFC6] bg-[#FFF9EC] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-black text-[#5C4332]">
                编辑卡片答案与双语题目
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFE0CC] text-[#5C4332]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-3">
                <img
                  src={editingItem.image}
                  alt={editingItem.zhName}
                  className="h-14 w-14 shrink-0 rounded-xl border border-[#E5D3BD] bg-white object-cover"
                />
                <input
                  ref={editImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    setEditImageFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => editImageInputRef.current?.click()}
                  className="rounded-xl border border-[#E5D3BD] bg-white px-3 py-1.5 text-[11px] font-bold text-[#7A5E48]"
                >
                  {editImageFile ? `已换图：${editImageFile.name}` : '替换图片（可选）'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                    正确答案（中文）
                  </label>
                  <input
                    type="text"
                    value={editZhName}
                    onChange={(e) => setEditZhName(e.target.value)}
                    className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-bold text-[#5C4332]"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                    英文名
                  </label>
                  <input
                    type="text"
                    value={editEnName}
                    onChange={(e) => setEditEnName(e.target.value)}
                    className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-bold text-[#5C4332]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                  中文提问
                </label>
                <input
                  type="text"
                  value={editZhPrompt}
                  onChange={(e) => setEditZhPrompt(e.target.value)}
                  className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-medium text-[#5C4332]"
                />
              </div>

              <div>
                <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                  英文提问
                </label>
                <input
                  type="text"
                  value={editEnPrompt}
                  onChange={(e) => setEditEnPrompt(e.target.value)}
                  className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-medium text-[#5C4332]"
                />
              </div>

              <div>
                <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                  答对中文夸奖
                </label>
                <input
                  type="text"
                  value={editZhPraise}
                  onChange={(e) => setEditZhPraise(e.target.value)}
                  className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-medium text-[#5C4332]"
                />
              </div>

              <div>
                <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                  答对英文夸奖
                </label>
                <input
                  type="text"
                  value={editEnPraise}
                  onChange={(e) => setEditEnPraise(e.target.value)}
                  className="w-full rounded-xl border border-[#E5D3BD] bg-white px-2.5 py-1.5 font-medium text-[#5C4332]"
                />
              </div>

              <button
                type="button"
                disabled={editSaving}
                onClick={() => void handleSaveCardEdit()}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#10B981] py-2.5 text-xs font-black text-white shadow active:scale-[0.98] disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{editSaving ? '保存中…' : '保存修改并同步云端'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
