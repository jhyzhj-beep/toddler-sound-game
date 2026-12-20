import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FolderPlus,
  ImagePlus,
  Save,
  Trash2,
} from 'lucide-react';
import type { ThemeMeta } from '../data/items';
import {
  generateThemeCsvTemplate,
  parseFilenameToNames,
  parseThemeCsv,
  stripFileExtension,
  type ParsedCsvCardRow,
} from '../utils/csvThemeParser';
import { saveCustomThemeBatch } from '../services/aiStudioService';

interface BatchThemeImportTabProps {
  themes: ThemeMeta[];
  onCatalogChanged: () => Promise<void>;
  onFlashStatus: (msg: string) => void;
}

interface DraftRow {
  uid: string;
  file: File;
  previewUrl: string;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  zhPromptEdited: boolean;
  enPromptEdited: boolean;
  zhPraiseEdited: boolean;
  enPraiseEdited: boolean;
  expanded: boolean;
}

function makeDraftFromFile(file: File, csvMap: Map<string, ParsedCsvCardRow>): DraftRow {
  const fullKey = file.name.toLowerCase();
  const baseKey = stripFileExtension(file.name).toLowerCase();
  const fromName = parseFilenameToNames(file.name);
  const matched =
    csvMap.get(fullKey) ||
    csvMap.get(baseKey) ||
    (fromName.zhName ? csvMap.get(fromName.zhName.toLowerCase()) : undefined);

  const zhName = (matched?.zhName || fromName.zhName).trim();
  const enName = (matched?.enName || fromName.enName).trim();
  const enLabel = enName || zhName;

  return {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    previewUrl: URL.createObjectURL(file),
    zhName,
    enName,
    zhPrompt: matched?.zhPrompt || (zhName ? `哪一个是${zhName}呀？` : ''),
    enPrompt: matched?.enPrompt || (enLabel ? `Where is the ${enLabel.toLowerCase()}?` : ''),
    zhPraise: matched?.zhPraise || (zhName ? `太棒啦！这就是${zhName}！` : ''),
    enPraise: matched?.enPraise || (enLabel ? `Yay! That is the ${enLabel.toLowerCase()}!` : ''),
    zhPromptEdited: Boolean(matched?.zhPrompt),
    enPromptEdited: Boolean(matched?.enPrompt),
    zhPraiseEdited: Boolean(matched?.zhPraise),
    enPraiseEdited: Boolean(matched?.enPraise),
    expanded: false,
  };
}

export function BatchThemeImportTab({
  themes,
  onCatalogChanged,
  onFlashStatus,
}: BatchThemeImportTabProps) {
  const expandableThemes = themes.filter((t) => t.id !== 'all');
  const [targetThemeId, setTargetThemeId] = useState<string>('new');
  const [newThemeZhTitle, setNewThemeZhTitle] = useState('');
  const [newThemeEnTitle, setNewThemeEnTitle] = useState('');

  const [rows, setRows] = useState<DraftRow[]>([]);
  const [csvCount, setCsvCount] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvMapRef = useRef<Map<string, ParsedCsvCardRow>>(new Map());
  const rowsRef = useRef<DraftRow[]>([]);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    return () => {
      rowsRef.current.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, []);

  const applyCsvToExistingRows = (map: Map<string, ParsedCsvCardRow>) => {
    setRows((prev) =>
      prev.map((row) => {
        const matched =
          map.get(row.file.name.toLowerCase()) ||
          map.get(stripFileExtension(row.file.name).toLowerCase()) ||
          (row.zhName ? map.get(row.zhName.toLowerCase()) : undefined);
        if (!matched) return row;
        const zhName = matched.zhName || row.zhName;
        const enName = matched.enName || row.enName;
        const enLabel = enName || zhName;
        return {
          ...row,
          zhName,
          enName,
          zhPrompt: matched.zhPrompt || (zhName ? `哪一个是${zhName}呀？` : row.zhPrompt),
          enPrompt:
            matched.enPrompt ||
            (enLabel ? `Where is the ${enLabel.toLowerCase()}?` : row.enPrompt),
          zhPraise: matched.zhPraise || (zhName ? `太棒啦！这就是${zhName}！` : row.zhPraise),
          enPraise:
            matched.enPraise ||
            (enLabel ? `Yay! That is the ${enLabel.toLowerCase()}!` : row.enPraise),
          zhPromptEdited: Boolean(matched.zhPrompt) || row.zhPromptEdited,
          enPromptEdited: Boolean(matched.enPrompt) || row.enPromptEdited,
          zhPraiseEdited: Boolean(matched.zhPraise) || row.zhPraiseEdited,
          enPraiseEdited: Boolean(matched.enPraise) || row.enPraiseEdited,
        };
      }),
    );
  };

  const ingestFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setErrorMsg('');

    const csvFiles = fileList.filter(
      (f) => f.name.toLowerCase().endsWith('.csv') || f.type.includes('csv'),
    );
    const imgFiles = fileList.filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp|gif)$/i.test(f.name),
    );

    const activeCsvMap = new Map(csvMapRef.current);
    let parsedRows = 0;
    for (const csvFile of csvFiles) {
      const text = await csvFile.text();
      const parsed = parseThemeCsv(text);
      parsed.forEach((value, key) => activeCsvMap.set(key, value));
      parsedRows += Math.max(0, new Set(parsed.values()).size);
    }

    if (csvFiles.length > 0) {
      csvMapRef.current = activeCsvMap;
      setCsvCount(parsedRows);
      applyCsvToExistingRows(activeCsvMap);
      onFlashStatus(`已导入 CSV 配置（识别 ${parsedRows} 条双语题目）`);
    }

    if (imgFiles.length > 0) {
      const newDrafts = imgFiles.map((file) => makeDraftFromFile(file, activeCsvMap));
      setRows((prev) => [...prev, ...newDrafts]);
    }
  };

  const updateRow = (uid: string, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        const next: DraftRow = { ...row, ...patch };
        if (patch.zhName !== undefined && !row.zhPromptEdited) {
          next.zhPrompt = patch.zhName ? `哪一个是${patch.zhName}呀？` : '';
        }
        if (patch.zhName !== undefined && !row.zhPraiseEdited) {
          next.zhPraise = patch.zhName ? `太棒啦！这就是${patch.zhName}！` : '';
        }
        if ((patch.enName !== undefined || patch.zhName !== undefined) && !row.enPromptEdited) {
          const enLabel = (next.enName || next.zhName).trim();
          next.enPrompt = enLabel ? `Where is the ${enLabel.toLowerCase()}?` : '';
        }
        if ((patch.enName !== undefined || patch.zhName !== undefined) && !row.enPraiseEdited) {
          const enLabel = (next.enName || next.zhName).trim();
          next.enPraise = enLabel ? `Yay! That is the ${enLabel.toLowerCase()}!` : '';
        }
        return next;
      }),
    );
  };

  const removeRow = (uid: string) => {
    setRows((prev) => {
      const target = prev.find((r) => r.uid === uid);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.uid !== uid);
    });
  };

  const handleDownloadTemplate = () => {
    const csv = generateThemeCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '自建主题双语模板.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onFlashStatus('已下载 Excel/CSV 双语模板');
  };

  const handleSaveBatch = async () => {
    if (rows.length === 0) {
      setErrorMsg('请先拖入或选择至少一张图片。');
      return;
    }
    if (targetThemeId === 'new' && !newThemeZhTitle.trim()) {
      setErrorMsg('请先输入新主题的中文名称（如“认识家人”）。');
      return;
    }
    const missingZh = rows.find((r) => !r.zhName.trim());
    if (missingZh) {
      setErrorMsg('有卡片还没有填写正确答案（中文名），请补充后再保存。');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    setProgressPct(5);
    setProgressMsg('准备保存…');
    try {
      const result = await saveCustomThemeBatch({
        targetThemeId,
        newThemeZhTitle,
        newThemeEnTitle,
        rows: rows.map((r) => ({
          file: r.file,
          zhName: r.zhName,
          enName: r.enName,
          zhPrompt: r.zhPrompt,
          enPrompt: r.enPrompt,
          zhPraise: r.zhPraise,
          enPraise: r.enPraise,
        })),
        onProgress: (done, total, label) => {
          setProgressMsg(label);
          setProgressPct(total > 0 ? Math.round((done / total) * 100) : 100);
        },
      });
      await onCatalogChanged();
      rows.forEach((r) => URL.revokeObjectURL(r.previewUrl));
      setRows([]);
      setCsvCount(0);
      csvMapRef.current = new Map();
      setTargetThemeId(result.themeId);
      setNewThemeZhTitle('');
      setNewThemeEnTitle('');
      onFlashStatus(`保存并同步成功！共添加 ${result.savedCount} 张双语卡片`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存失败，请重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Header & Target Theme */}
      <div className="rounded-3xl border-2 border-[#F2DFC6] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[#5C4332]">
            <FolderPlus className="h-4.5 w-4.5 text-[#10B981]" />
            <span>批量导入自建主题（含正确答案与双语题目）</span>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[11px] font-black text-[#15803D] active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>下载 CSV 模板</span>
          </button>
        </div>
        <p className="mt-1 text-[11px] font-medium text-[#9C826E]">
          把图片按「<strong>爸爸.jpg</strong>」或「<strong>爸爸_Daddy.png</strong>」命名直接拖进来，系统自动填好正确答案和双语提问！也可以搭配 CSV 表格一键匹配导入。
        </p>

        {/* Choose target theme */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTargetThemeId('new')}
            className={`rounded-full border-2 px-3 py-1 text-[11px] font-extrabold ${
              targetThemeId === 'new'
                ? 'border-[#10B981] bg-[#DCFCE7] text-[#15803D]'
                : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
            }`}
          >
            + 新建自建主题
          </button>
          {expandableThemes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTargetThemeId(t.id)}
              className={`rounded-full border-2 px-3 py-1 text-[11px] font-extrabold ${
                targetThemeId === t.id
                  ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309]'
                  : 'border-[#EDE0CE] bg-[#FFFCF7] text-[#8E715B]'
              }`}
            >
              追加到「{t.zhTitle}」
            </button>
          ))}
        </div>

        {targetThemeId === 'new' && (
          <div className="mt-3 grid grid-cols-1 gap-2 rounded-2xl bg-[#F0FDF4] p-3 sm:grid-cols-2">
            <input
              type="text"
              value={newThemeZhTitle}
              onChange={(e) => setNewThemeZhTitle(e.target.value)}
              placeholder="新主题中文名（如：认识家人）"
              className="rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
            />
            <input
              type="text"
              value={newThemeEnTitle}
              onChange={(e) => setNewThemeEnTitle(e.target.value)}
              placeholder="新主题英文名（如：My Family）"
              className="rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
            />
          </div>
        )}

        {/* Drag & Drop Zone */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.csv,text/csv"
          multiple
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            e.target.value = '';
            void ingestFiles(list);
          }}
          className="hidden"
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void ingestFiles(Array.from(e.dataTransfer.files ?? []));
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
            dragOver
              ? 'border-[#10B981] bg-[#ECFDF5]'
              : 'border-[#F5B57C] bg-[#FFF8EE] hover:bg-[#FFF2DE]'
          }`}
        >
          <div className="flex items-center gap-2 text-[#D97706]">
            <ImagePlus className="h-6 w-6" />
            <FileSpreadsheet className="h-5 w-5 text-[#10B981]" />
          </div>
          <p className="mt-2 text-xs font-black text-[#5C4332]">
            点击或拖入多张图片（可同时拖入 CSV 表格自动匹配）
          </p>
          <p className="mt-1 text-[10px] font-medium text-[#9C826E]">
            支持 JPG / PNG / WebP，自动压缩为 512px 手机秒开尺寸
            {csvCount > 0 ? ` · 已加载 ${csvCount} 条 CSV 规则` : ''}
          </p>
        </div>
      </div>

      {/* Draft Rows Editor */}
      {rows.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-black text-[#5C4332]">
              待导入卡片预览（共 {rows.length} 张，可直接修改答案与双语提问）
            </h3>
            <button
              type="button"
              onClick={() => {
                rows.forEach((r) => URL.revokeObjectURL(r.previewUrl));
                setRows([]);
              }}
              className="text-[11px] font-bold text-[#DC2626]"
            >
              全部清空
            </button>
          </div>

          {rows.map((row, idx) => (
            <div
              key={row.uid}
              className="rounded-2xl border-2 border-[#F2DFC6] bg-white p-3 shadow-sm"
            >
              <div className="flex gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#EFE0CC] bg-[#FFFDF7]">
                  <img
                    src={row.previewUrl}
                    alt={row.zhName || row.file.name}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute top-1 left-1 rounded bg-[#5C4332]/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    #{idx + 1}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                        正确答案（中文）*
                      </label>
                      <input
                        type="text"
                        value={row.zhName}
                        onChange={(e) => updateRow(row.uid, { zhName: e.target.value })}
                        placeholder="如：爸爸"
                        className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                        英文名（可选）
                      </label>
                      <input
                        type="text"
                        value={row.enName}
                        onChange={(e) => updateRow(row.uid, { enName: e.target.value })}
                        placeholder="如：Daddy"
                        className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-xs font-bold text-[#5C4332] outline-none focus:border-[#10B981]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={row.zhPrompt}
                      onChange={(e) =>
                        updateRow(row.uid, {
                          zhPrompt: e.target.value,
                          zhPromptEdited: true,
                        })
                      }
                      placeholder="中文提问（如：哪一个是爸爸呀？）"
                      className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-[11px] font-medium text-[#5C4332] outline-none focus:border-[#F59E0B]"
                    />
                    <input
                      type="text"
                      value={row.enPrompt}
                      onChange={(e) =>
                        updateRow(row.uid, {
                          enPrompt: e.target.value,
                          enPromptEdited: true,
                        })
                      }
                      placeholder="English question (e.g. Where is Daddy?)"
                      className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-[11px] font-medium text-[#5C4332] outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="flex shrink-0 flex-col justify-between">
                  <button
                    type="button"
                    onClick={() => removeRow(row.uid)}
                    aria-label="移除该卡片"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#DC2626]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRow(row.uid, { expanded: !row.expanded })}
                    aria-label="展开双语夸奖"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F5EBDC] text-[#7A5E48]"
                  >
                    {row.expanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {row.expanded && (
                <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-[#F3E6D3] pt-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                      答对中文夸奖语
                    </label>
                    <input
                      type="text"
                      value={row.zhPraise}
                      onChange={(e) =>
                        updateRow(row.uid, {
                          zhPraise: e.target.value,
                          zhPraiseEdited: true,
                        })
                      }
                      className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-[11px] text-[#5C4332] outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-bold text-[#9C826E]">
                      答对英文夸奖语
                    </label>
                    <input
                      type="text"
                      value={row.enPraise}
                      onChange={(e) =>
                        updateRow(row.uid, {
                          enPraise: e.target.value,
                          enPraiseEdited: true,
                        })
                      }
                      className="w-full rounded-lg border border-[#E5D3BD] bg-[#FFFDF8] px-2 py-1 text-[11px] text-[#5C4332] outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Save CTA */}
          <div className="rounded-2xl border-2 border-[#BBF7D0] bg-[#F0FDF4] p-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveBatch()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-[#059669] bg-gradient-to-b from-[#34D399] to-[#10B981] py-3 text-sm font-black text-white shadow-md active:translate-y-0.5 disabled:opacity-50"
            >
              <Save className="h-4.5 w-4.5" />
              <span>
                {saving
                  ? '正在压缩并同步到云端…'
                  : `一键保存并同步到手机（共 ${rows.length} 张）`}
              </span>
            </button>
            {saving && (
              <div className="mt-2 space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-center text-[11px] font-bold text-[#15803D]">
                  {progressMsg}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#DC2626]"
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}
