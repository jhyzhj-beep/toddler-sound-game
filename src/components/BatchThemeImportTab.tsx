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
import { parseThemeXlsx, type ParsedXlsxCardRow } from '../utils/xlsxThemeParser';
import { buildDefaultThemeXlsxBlob } from '../utils/xlsxThemeTemplate';
import { saveCustomThemeBatch } from '../services/aiStudioService';

interface BatchThemeImportTabProps {
  themes: ThemeMeta[];
  onCatalogChanged: () => Promise<void>;
  onFlashStatus: (msg: string) => void;
}

interface DraftRow {
  uid: string;
  file: File | null;
  sourceName: string;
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

function makeUid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
    uid: makeUid(),
    file,
    sourceName: file.name,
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

function makeDraftFromXlsxRow(row: ParsedXlsxCardRow): DraftRow {
  const zhName = row.zhName.trim();
  const enName = row.enName.trim();
  const enLabel = enName || zhName;
  let file: File | null = null;
  let previewUrl = '';

  if (row.imageBytes && row.imageBytes.byteLength > 0) {
    const mimeType = row.imageMimeType || 'image/jpeg';
    const filename = row.imageFilename || `${zhName || `card_${row.rowNumber}`}.jpg`;
    file = new File([new Uint8Array(row.imageBytes)], filename, { type: mimeType });
    previewUrl = URL.createObjectURL(file);
  }

  return {
    uid: makeUid(),
    file,
    sourceName: file?.name || `excel_row_${row.rowNumber}`,
    previewUrl,
    zhName,
    enName,
    zhPrompt: row.zhPrompt || (zhName ? `哪一个是${zhName}呀？` : ''),
    enPrompt: row.enPrompt || (enLabel ? `Where is the ${enLabel.toLowerCase()}?` : ''),
    zhPraise: row.zhPraise || (zhName ? `太棒啦！这就是${zhName}！` : ''),
    enPraise: row.enPraise || (enLabel ? `Yay! That is the ${enLabel.toLowerCase()}!` : ''),
    zhPromptEdited: Boolean(row.zhPrompt),
    enPromptEdited: Boolean(row.enPrompt),
    zhPraiseEdited: Boolean(row.zhPraise),
    enPraiseEdited: Boolean(row.enPraise),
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
  const [warnings, setWarnings] = useState<string[]>([]);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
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
      rowsRef.current.forEach((r) => {
        if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
      });
    };
  }, []);

  const applyCsvToExistingRows = (map: Map<string, ParsedCsvCardRow>) => {
    setRows((prev) =>
      prev.map((row) => {
        const keySource = row.file?.name || row.sourceName;
        const matched =
          map.get(keySource.toLowerCase()) ||
          map.get(stripFileExtension(keySource).toLowerCase()) ||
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

    const legacyXls = fileList.filter((f) => /\.xls$/i.test(f.name));
    if (legacyXls.length > 0) {
      setErrorMsg('暂不支持旧版 .xls，请在 Excel 或 WPS 中另存为 .xlsx 格式后再导入。');
    }

    const xlsxFiles = fileList.filter(
      (f) =>
        /\.xlsx$/i.test(f.name) ||
        f.type.includes('spreadsheetml'),
    );
    const csvFiles = fileList.filter(
      (f) => f.name.toLowerCase().endsWith('.csv') || f.type.includes('csv'),
    );
    const imgFiles = fileList.filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp|gif)$/i.test(f.name),
    );

    if (xlsxFiles.length > 0) {
      const nextDrafts: DraftRow[] = [];
      const nextWarnings: string[] = [];
      let suggestedTitle = '';

      for (const xlsxFile of xlsxFiles) {
        try {
          const buffer = await xlsxFile.arrayBuffer();
          const parsed = await parseThemeXlsx(buffer);
          if (parsed.rows.length === 0) {
            nextWarnings.push(`「${xlsxFile.name}」未识别到有效的卡片行，请检查表格内容。`);
            continue;
          }
          if (!suggestedTitle && parsed.suggestedThemeTitle) {
            suggestedTitle = parsed.suggestedThemeTitle;
          }
          parsed.rows.forEach((r) => nextDrafts.push(makeDraftFromXlsxRow(r)));
          nextWarnings.push(...parsed.warnings);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : `解析「${xlsxFile.name}」失败`);
        }
      }

      if (targetThemeId === 'new' && !newThemeZhTitle.trim() && suggestedTitle) {
        setNewThemeZhTitle(suggestedTitle);
      }

      if (nextDrafts.length > 0) {
        setRows((prev) => [...prev, ...nextDrafts]);
        const withImgCount = nextDrafts.filter((d) => d.file !== null).length;
        onFlashStatus(`已从 Excel 解析 ${nextDrafts.length} 张卡片（含 ${withImgCount} 张嵌入图片）`);
      }

      if (nextWarnings.length > 0) {
        setWarnings((prev) => [...prev, ...nextWarnings]);
      }
    }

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

  const replaceRowImage = (uid: string, file: File) => {
    setErrorMsg('');
    setRows((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
        return {
          ...row,
          file,
          sourceName: file.name,
          previewUrl: URL.createObjectURL(file),
        };
      }),
    );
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
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.uid !== uid);
    });
  };

  const handleDownloadXlsxTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg('');
    try {
      let blob: Blob;
      try {
        blob = await buildDefaultThemeXlsxBlob();
      } catch {
        const res = await fetch('./templates/自建主题带图示例.xlsx');
        if (!res.ok) throw new Error('下载带图 Excel 示例失败');
        blob = await res.blob();
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '自建主题带图示例.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onFlashStatus('已下载带图 Excel 示例（含 4 张内嵌卡通图）');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成带图 Excel 示例失败，请重试。');
    } finally {
      setDownloadingTemplate(false);
    }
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
      setErrorMsg('请先拖入带图 Excel（.xlsx）或选择至少一张图片。');
      return;
    }
    if (targetThemeId === 'new' && !newThemeZhTitle.trim()) {
      setErrorMsg('请先输入新主题的中文名称（如“认识家人”）。');
      return;
    }
    const missingImgIndex = rows.findIndex((r) => !r.file);
    if (missingImgIndex !== -1) {
      const target = rows[missingImgIndex];
      setErrorMsg(
        `有卡片还没有配图（例如「${target.zhName || `#${missingImgIndex + 1}`}」），请点击左侧图片框补选图片或移除该行。`,
      );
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
          file: r.file!,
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
      rows.forEach((r) => {
        if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
      });
      setRows([]);
      setWarnings([]);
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
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={() => void handleDownloadXlsxTemplate()}
              className="inline-flex items-center gap-1 rounded-full border border-[#059669] bg-[#10B981] px-3 py-1 text-[11px] font-black text-white shadow-sm active:scale-95 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloadingTemplate ? '生成中…' : '下载带图 Excel 示例 (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-bold text-[#15803D] active:scale-95"
            >
              <span>CSV 模板</span>
            </button>
          </div>
        </div>
        <p className="mt-1 text-[11px] font-medium text-[#9C826E]">
          最省心方式：先下载<strong>带图 Excel 示例（.xlsx）</strong>，用 Excel 或 WPS 改图改字保存后，把单个表格直接拖进来即可一键导入！也支持多图 + CSV 命名匹配。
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
          accept="image/*,.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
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
            <FileSpreadsheet className="h-6 w-6 text-[#10B981]" />
            <ImagePlus className="h-5 w-5" />
          </div>
          <p className="mt-2 text-xs font-black text-[#5C4332]">
            点击或拖入带图 Excel（.xlsx）或批量图片
          </p>
          <p className="mt-1 text-[10px] font-medium text-[#9C826E]">
            推荐直接修改下载的 .xlsx 示例后拖入（兼容 Excel 与 WPS 嵌入图片），也支持多图 + CSV 组合导入。
            {csvCount > 0 ? ` · 已加载 ${csvCount} 条 CSV 规则` : ''}
          </p>
        </div>
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] font-medium text-[#B45309]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black">导入提示</span>
            <button
              type="button"
              onClick={() => setWarnings([])}
              className="text-[10px] font-bold underline"
            >
              关闭
            </button>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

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
                rows.forEach((r) => {
                  if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
                });
                setRows([]);
                setWarnings([]);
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
                <label className="group relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[#EFE0CC] bg-[#FFFDF7]">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = '';
                      if (picked) replaceRowImage(row.uid, picked);
                    }}
                  />
                  {row.previewUrl ? (
                    <>
                      <img
                        src={row.previewUrl}
                        alt={row.zhName || row.sourceName}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-[#5C4332]/70 py-0.5 text-center text-[9px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                        更换图片
                      </span>
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center border-2 border-dashed border-[#F5B57C] bg-[#FFF8EE] text-[#D97706]">
                      <ImagePlus className="h-5 w-5" />
                      <span className="mt-1 text-[9px] font-black">点击补图</span>
                    </div>
                  )}
                  <span className="absolute top-1 left-1 rounded bg-[#5C4332]/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    #{idx + 1}
                  </span>
                </label>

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
