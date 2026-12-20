import JSZip from 'jszip';

export interface ParsedXlsxCardRow {
  rowNumber: number;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
  imageFilename?: string;
}

export interface ParsedXlsxThemeResult {
  sheetName: string;
  suggestedThemeTitle: string;
  rows: ParsedXlsxCardRow[];
  warnings: string[];
}

interface ImageAsset {
  bytes: Uint8Array;
  mimeType: string;
  ext: string;
}

interface ParsedCell {
  colIndex: number;
  value: string;
  formula?: string;
  vm?: string;
}

interface RelationshipEntry {
  id: string;
  type: string;
  target: string;
}

type FieldKey =
  | 'imageCol'
  | 'zhName'
  | 'enName'
  | 'zhPrompt'
  | 'enPrompt'
  | 'zhPraise'
  | 'enPraise';

const HEADER_ALIASES: Record<FieldKey, string[]> = {
  imageCol: ['图片', '图示', '插图', '照片', 'image', 'picture', 'photo'],
  zhName: [
    '正确答案(中文)',
    '正确答案（中文）',
    '正确答案',
    '中文名',
    '中文名称',
    '名称',
    'zhname',
    'zh_name',
    'name',
  ],
  enName: ['英文名', '英文名称', 'enname', 'en_name', 'english'],
  zhPrompt: ['中文提问', '中文问题', '问题', '提问', 'zhprompt', 'zh_prompt', 'prompt'],
  enPrompt: ['英文提问', '英文问题', 'enprompt', 'en_prompt'],
  zhPraise: ['答对中文夸奖', '中文夸奖', '中文表扬', '夸奖', '表扬', 'zhpraise', 'zh_praise', 'praise'],
  enPraise: ['答对英文夸奖', '英文夸奖', '英文表扬', 'enpraise', 'en_praise'],
};

function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (full, entity: string) => {
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        if (entity.startsWith('#x')) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        if (entity.startsWith('#')) {
          const code = Number.parseInt(entity.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        return full;
      }
    }
  });
}

function getAttr(attrText: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrText);
  if (!match) return undefined;
  return decodeXmlEntities(match[1] ?? match[2] ?? '');
}

function extractTextRuns(xmlFragment: string): string {
  const parts: string[] = [];
  const tRegex = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g;
  let m: RegExpExecArray | null;
  while ((m = tRegex.exec(xmlFragment)) !== null) {
    parts.push(decodeXmlEntities(m[1]));
  }
  return parts.join('');
}

function colLettersToIndex(letters: string): number {
  let index = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    index = index * 26 + (upper.charCodeAt(i) - 64);
  }
  return index - 1;
}

function resolveZipTarget(baseDir: string, target: string): string {
  const cleaned = target.replace(/\\/g, '/').trim();
  const baseParts = cleaned.startsWith('/') ? [] : baseDir.split('/').filter(Boolean);
  const targetParts = cleaned.replace(/^\/+/, '').split('/').filter(Boolean);
  const out = [...baseParts];
  for (const part of targetParts) {
    if (part === '.') continue;
    if (part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function dirnamePosix(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function basenamePosix(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? path : path.slice(idx + 1);
}

function parseRelationships(xml: string): RelationshipEntry[] {
  const entries: RelationshipEntry[] = [];
  const regex = /<(?:\w+:)?Relationship\b([^>]*?)\/?\s*>/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xml)) !== null) {
    const attrs = m[1];
    const id = getAttr(attrs, 'Id');
    const type = getAttr(attrs, 'Type') ?? '';
    const target = getAttr(attrs, 'Target');
    if (id && target) {
      entries.push({ id, type, target });
    }
  }
  return entries;
}

function detectMimeAndExt(path: string, bytes: Uint8Array): { mimeType: string; ext: string } {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return { mimeType: 'image/gif', ext: 'gif' };
  }

  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return { mimeType: 'image/png', ext: 'png' };
  if (lower.endsWith('.webp')) return { mimeType: 'image/webp', ext: 'webp' };
  if (lower.endsWith('.gif')) return { mimeType: 'image/gif', ext: 'gif' };
  return { mimeType: 'image/jpeg', ext: 'jpg' };
}

function getZipEntryCaseInsensitive(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const exact = zip.file(targetPath);
  if (exact) return exact;
  const lower = targetPath.toLowerCase();
  const keys = Object.keys(zip.files);
  const found = keys.find((k) => k.toLowerCase() === lower);
  return found ? zip.files[found] : null;
}

async function readZipText(zip: JSZip, path: string): Promise<string | null> {
  const entry = getZipEntryCaseInsensitive(zip, path);
  if (!entry) return null;
  return entry.async('string');
}

async function readZipImage(zip: JSZip, path: string): Promise<ImageAsset | null> {
  const entry = getZipEntryCaseInsensitive(zip, path);
  if (!entry) return null;
  const bytes = await entry.async('uint8array');
  const { mimeType, ext } = detectMimeAndExt(path, bytes);
  return { bytes, mimeType, ext };
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRegex.exec(xml)) !== null) {
    strings.push(extractTextRuns(m[1]));
  }
  return strings;
}

function parseWorksheetCells(
  sheetXml: string,
  sharedStrings: string[],
): Map<number, Map<number, ParsedCell>> {
  const rows = new Map<number, Map<number, ParsedCell>>();
  const rowRegex = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
  let rowMatch: RegExpExecArray | null;
  let implicitRow = 0;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowBody = rowMatch[2] ?? '';
    const rAttr = getAttr(rowAttrs, 'r');
    const rowNumber = rAttr ? Number.parseInt(rAttr, 10) : implicitRow + 1;
    implicitRow = rowNumber;
    if (!Number.isFinite(rowNumber) || rowNumber <= 0 || !rowBody) continue;

    const cellMap = rows.get(rowNumber) ?? new Map<number, ParsedCell>();
    const cellRegex = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let cellMatch: RegExpExecArray | null;
    let implicitCol = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const cellAttrs = cellMatch[1];
      const cellBody = cellMatch[2] ?? '';
      const refAttr = getAttr(cellAttrs, 'r');
      const colMatch = refAttr ? /^([A-Za-z]+)\d+$/.exec(refAttr) : null;
      const colIndex = colMatch ? colLettersToIndex(colMatch[1]) : implicitCol;
      implicitCol = colIndex + 1;

      const cellType = getAttr(cellAttrs, 't') ?? '';
      const vm = getAttr(cellAttrs, 'vm');

      const fMatch = /<(?:\w+:)?f(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?f>/.exec(cellBody);
      const formula = fMatch ? decodeXmlEntities(fMatch[1]).trim() : undefined;

      let value = '';
      if (cellType === 'inlineStr') {
        const isMatch = /<(?:\w+:)?is(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?is>/.exec(cellBody);
        value = isMatch ? extractTextRuns(isMatch[1]) : extractTextRuns(cellBody);
      } else {
        const vMatch = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(cellBody);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = Number.parseInt(rawVal, 10);
          value = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else {
          value = rawVal;
        }
      }

      cellMap.set(colIndex, {
        colIndex,
        value: value.trim(),
        formula,
        vm,
      });
    }

    if (cellMap.size > 0) {
      rows.set(rowNumber, cellMap);
    }
  }

  return rows;
}

function parseAnchorRow(blockXml: string, tag: 'from' | 'to'): { row: number; rowOff: number } | null {
  const regex = new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`);
  const match = regex.exec(blockXml);
  if (!match) return null;
  const rowM = /<(?:\w+:)?row\b[^>]*>(\d+)<\/(?:\w+:)?row>/.exec(match[1]);
  if (!rowM) return null;
  const offM = /<(?:\w+:)?rowOff\b[^>]*>(-?\d+)<\/(?:\w+:)?rowOff>/.exec(match[1]);
  return {
    row: Number.parseInt(rowM[1], 10),
    rowOff: offM ? Number.parseInt(offM[1], 10) : 0,
  };
}

function extractBlipEmbedId(blockXml: string): string | null {
  const blipMatch = /<(?:\w+:)?blip\b([^>]*?)\/?\s*>/.exec(blockXml);
  if (!blipMatch) return null;
  const attrs = blipMatch[1];
  return getAttr(attrs, 'r:embed') ?? getAttr(attrs, 'embed') ?? null;
}

async function extractDrawingImages(
  zip: JSZip,
  sheetPath: string,
  rowImageMap: Map<number, ImageAsset>,
): Promise<void> {
  const sheetDir = dirnamePosix(sheetPath);
  const sheetFile = basenamePosix(sheetPath);
  const sheetRelsPath = sheetDir ? `${sheetDir}/_rels/${sheetFile}.rels` : `_rels/${sheetFile}.rels`;
  const sheetRelsXml = await readZipText(zip, sheetRelsPath);
  if (!sheetRelsXml) return;

  const drawingRels = parseRelationships(sheetRelsXml).filter(
    (rel) => rel.type.endsWith('/drawing') || rel.target.toLowerCase().includes('drawing'),
  );

  for (const rel of drawingRels) {
    const drawingPath = resolveZipTarget(sheetDir, rel.target);
    const drawingXml = await readZipText(zip, drawingPath);
    if (!drawingXml) continue;

    const drawingDir = dirnamePosix(drawingPath);
    const drawingFile = basenamePosix(drawingPath);
    const drawingRelsXml = await readZipText(zip, `${drawingDir}/_rels/${drawingFile}.rels`);
    if (!drawingRelsXml) continue;

    const rIdToMedia = new Map<string, string>();
    for (const dRel of parseRelationships(drawingRelsXml)) {
      if (dRel.type.endsWith('/image') || /\.(png|jpe?g|webp|gif)$/i.test(dRel.target)) {
        rIdToMedia.set(dRel.id, resolveZipTarget(drawingDir, dRel.target));
      }
    }

    const anchorRegex =
      /<(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)>/g;
    let anchorMatch: RegExpExecArray | null;
    while ((anchorMatch = anchorRegex.exec(drawingXml)) !== null) {
      const block = anchorMatch[1];
      const embedId = extractBlipEmbedId(block);
      if (!embedId) continue;
      const mediaPath = rIdToMedia.get(embedId);
      if (!mediaPath) continue;

      const from = parseAnchorRow(block, 'from');
      if (!from) continue;
      const to = parseAnchorRow(block, 'to');

      let row0 = from.row;
      if (to && to.row > from.row) {
        if (to.row === from.row + 1 && to.rowOff <= 100000) {
          row0 = from.row;
        } else {
          row0 = Math.floor((from.row + to.row) / 2);
        }
      }
      const row1Based = row0 + 1;

      if (!rowImageMap.has(row1Based)) {
        const asset = await readZipImage(zip, mediaPath);
        if (asset) {
          rowImageMap.set(row1Based, asset);
        }
      }
    }
  }
}

async function extractWpsDispImages(
  zip: JSZip,
  sheetCells: Map<number, Map<number, ParsedCell>>,
  rowImageMap: Map<number, ImageAsset>,
): Promise<void> {
  const cellImagesXml = await readZipText(zip, 'xl/cellimages.xml');
  const cellImagesRelsXml = await readZipText(zip, 'xl/_rels/cellimages.xml.rels');
  if (!cellImagesXml || !cellImagesRelsXml) return;

  const rIdToMedia = new Map<string, string>();
  for (const rel of parseRelationships(cellImagesRelsXml)) {
    rIdToMedia.set(rel.id, resolveZipTarget('xl', rel.target));
  }

  const imageIdToMedia = new Map<string, string>();
  const itemRegex = /<(?:\w+:)?cellImage\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellImage>/g;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(cellImagesXml)) !== null) {
    const block = itemMatch[1];
    const nameMatch = /<(?:\w+:)?cNvPr\b([^>]*?)\/?\s*>/.exec(block);
    const imgId = nameMatch ? getAttr(nameMatch[1], 'name') : undefined;
    const embedId = extractBlipEmbedId(block);
    if (!imgId || !embedId) continue;
    const mediaPath = rIdToMedia.get(embedId);
    if (mediaPath) {
      imageIdToMedia.set(imgId, mediaPath);
    }
  }

  if (imageIdToMedia.size === 0) return;

  for (const [rowNumber, cellMap] of sheetCells.entries()) {
    if (rowImageMap.has(rowNumber)) continue;
    for (const cell of cellMap.values()) {
      const candidate = `${cell.formula ?? ''} ${cell.value}`;
      const m = /DISPIMG\(\s*"([^"]+)"/i.exec(candidate);
      if (!m) continue;
      const mediaPath = imageIdToMedia.get(m[1]);
      if (!mediaPath) continue;
      const asset = await readZipImage(zip, mediaPath);
      if (asset) {
        rowImageMap.set(rowNumber, asset);
        break;
      }
    }
  }
}

async function extractRichDataImages(
  zip: JSZip,
  sheetCells: Map<number, Map<number, ParsedCell>>,
  rowImageMap: Map<number, ImageAsset>,
): Promise<void> {
  const metadataXml = await readZipText(zip, 'xl/metadata.xml');
  const richValueXml = await readZipText(zip, 'xl/richData/rdrichvalue.xml');
  const richValueRelXml = await readZipText(zip, 'xl/richData/richValueRel.xml');
  const richValueRelRelsXml = await readZipText(zip, 'xl/richData/_rels/richValueRel.xml.rels');

  if (!metadataXml || !richValueXml || !richValueRelXml || !richValueRelRelsXml) return;

  // 1) richValueRel.xml.rels: rId -> media path
  const rIdToMedia = new Map<string, string>();
  for (const rel of parseRelationships(richValueRelRelsXml)) {
    rIdToMedia.set(rel.id, resolveZipTarget('xl/richData', rel.target));
  }

  // 2) richValueRel.xml: 0-based relIdx -> rId -> media path
  const relMediaList: string[] = [];
  const relTagRegex = /<(?:\w+:)?rel\b([^>]*?)\/?\s*>/g;
  let relTagMatch: RegExpExecArray | null;
  while ((relTagMatch = relTagRegex.exec(richValueRelXml)) !== null) {
    const rId = getAttr(relTagMatch[1], 'r:id') ?? getAttr(relTagMatch[1], 'id');
    const mediaPath = rId ? rIdToMedia.get(rId) : undefined;
    relMediaList.push(mediaPath ?? '');
  }

  // 3) rdrichvalue.xml: 0-based rvIdx -> relIdx
  const rvToRelIdx: number[] = [];
  const rvRegex = /<(?:\w+:)?rv\b[^>]*>([\s\S]*?)<\/(?:\w+:)?rv>/g;
  let rvMatch: RegExpExecArray | null;
  while ((rvMatch = rvRegex.exec(richValueXml)) !== null) {
    const vRegex = /<(?:\w+:)?v\b[^>]*>(-?\d+)<\/(?:\w+:)?v>/g;
    let foundIdx = -1;
    let vMatch: RegExpExecArray | null;
    while ((vMatch = vRegex.exec(rvMatch[1])) !== null) {
      const candidate = Number.parseInt(vMatch[1], 10);
      if (candidate >= 0 && candidate < relMediaList.length && relMediaList[candidate]) {
        foundIdx = candidate;
        break;
      }
    }
    rvToRelIdx.push(foundIdx);
  }

  // 4) metadata.xml: 1-based vm -> 0-based rvIdx
  const vmToRvIdx: number[] = [];
  const valueMetaMatch = /<(?:\w+:)?valueMetadata\b[^>]*>([\s\S]*?)<\/(?:\w+:)?valueMetadata>/.exec(
    metadataXml,
  );
  if (!valueMetaMatch) return;

  const bkRegex = /<(?:\w+:)?bk\b[^>]*>([\s\S]*?)<\/(?:\w+:)?bk>/g;
  let bkMatch: RegExpExecArray | null;
  while ((bkMatch = bkRegex.exec(valueMetaMatch[1])) !== null) {
    const rcMatch = /<(?:\w+:)?rc\b([^>]*?)\/?\s*>/.exec(bkMatch[1]);
    const vStr = rcMatch ? getAttr(rcMatch[1], 'v') : undefined;
    const vNum = vStr ? Number.parseInt(vStr, 10) : -1;
    vmToRvIdx.push(Number.isFinite(vNum) ? vNum : -1);
  }

  for (const [rowNumber, cellMap] of sheetCells.entries()) {
    if (rowImageMap.has(rowNumber)) continue;
    for (const cell of cellMap.values()) {
      if (!cell.vm) continue;
      const vmIndex = Number.parseInt(cell.vm, 10) - 1;
      if (vmIndex < 0 || vmIndex >= vmToRvIdx.length) continue;
      const rvIdx = vmToRvIdx[vmIndex];
      if (rvIdx < 0 || rvIdx >= rvToRelIdx.length) continue;
      const relIdx = rvToRelIdx[rvIdx];
      if (relIdx < 0 || relIdx >= relMediaList.length) continue;
      const mediaPath = relMediaList[relIdx];
      if (!mediaPath) continue;
      const asset = await readZipImage(zip, mediaPath);
      if (asset) {
        rowImageMap.set(rowNumber, asset);
        break;
      }
    }
  }
}

function matchHeaderColumn(text: string): FieldKey | null {
  const normalized = text.replace(/^\uFEFF/, '').trim().toLowerCase();
  if (!normalized) return null;
  for (const [key, aliases] of Object.entries(HEADER_ALIASES) as Array<[FieldKey, string[]]>) {
    if (aliases.some((alias) => normalized === alias.toLowerCase())) {
      return key;
    }
  }
  return null;
}

function isDefaultSheetName(name: string): boolean {
  const trimmed = name.trim();
  return !trimmed || /^(sheet\d+|工作表\d+|自建主题示例)$/i.test(trimmed);
}

function isNoteRow(texts: string[]): boolean {
  return texts.some((t) => /^(填写说明|使用说明|说明[:：])/i.test(t.trim()));
}

export async function parseThemeXlsx(data: ArrayBuffer | Uint8Array): Promise<ParsedXlsxThemeResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('无法读取 Excel 文件，请确认是有效的 .xlsx 文件（非加密或旧版 .xls）。');
  }

  // Locate first worksheet
  let sheetName = 'Sheet1';
  let sheetPath = 'xl/worksheets/sheet1.xml';

  const workbookXml = await readZipText(zip, 'xl/workbook.xml');
  const workbookRelsXml = await readZipText(zip, 'xl/_rels/workbook.xml.rels');
  if (workbookXml) {
    const sheetTagMatch = /<(?:\w+:)?sheet\b([^>]*?)\/?\s*>/.exec(workbookXml);
    if (sheetTagMatch) {
      const attrs = sheetTagMatch[1];
      sheetName = getAttr(attrs, 'name') ?? sheetName;
      const rId = getAttr(attrs, 'r:id') ?? getAttr(attrs, 'id');
      if (rId && workbookRelsXml) {
        const rel = parseRelationships(workbookRelsXml).find((r) => r.id === rId);
        if (rel) {
          sheetPath = resolveZipTarget('xl', rel.target);
        }
      }
    }
  }

  const sheetXml = await readZipText(zip, sheetPath);
  if (!sheetXml) {
    throw new Error('Excel 文件中未找到可读取的工作表内容。');
  }

  const sharedStringsXml = await readZipText(zip, 'xl/sharedStrings.xml');
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];
  const sheetCells = parseWorksheetCells(sheetXml, sharedStrings);

  // Collect images from all 3 Excel/WPS mechanisms
  const rowImageMap = new Map<number, ImageAsset>();
  await extractDrawingImages(zip, sheetPath, rowImageMap);
  await extractWpsDispImages(zip, sheetCells, rowImageMap);
  await extractRichDataImages(zip, sheetCells, rowImageMap);

  // Detect header row
  const textRowNumbers = Array.from(sheetCells.keys()).sort((a, b) => a - b);
  let headerRowNumber: number | null = null;
  const colIndexMap: Partial<Record<FieldKey, number>> = {};

  if (textRowNumbers.length > 0) {
    const firstRowNum = textRowNumbers[0];
    const firstRowCells = sheetCells.get(firstRowNum)!;
    let matchedCount = 0;
    const candidateMap: Partial<Record<FieldKey, number>> = {};
    for (const [colIdx, cell] of firstRowCells.entries()) {
      const matched = matchHeaderColumn(cell.value);
      if (matched && candidateMap[matched] === undefined) {
        candidateMap[matched] = colIdx;
        matchedCount += 1;
      }
    }
    if (matchedCount >= 2) {
      headerRowNumber = firstRowNum;
      Object.assign(colIndexMap, candidateMap);
    }
  }

  if (headerRowNumber === null) {
    colIndexMap.imageCol = 0;
    colIndexMap.zhName = 1;
    colIndexMap.enName = 2;
    colIndexMap.zhPrompt = 3;
    colIndexMap.enPrompt = 4;
    colIndexMap.zhPraise = 5;
    colIndexMap.enPraise = 6;
  }

  const allRowNumbers = Array.from(new Set([...textRowNumbers, ...rowImageMap.keys()])).sort(
    (a, b) => a - b,
  );

  const rows: ParsedXlsxCardRow[] = [];
  const warnings: string[] = [];

  for (const rowNumber of allRowNumbers) {
    if (headerRowNumber !== null && rowNumber <= headerRowNumber) continue;

    const cellMap = sheetCells.get(rowNumber);
    const allTexts = cellMap ? Array.from(cellMap.values()).map((c) => c.value) : [];
    if (isNoteRow(allTexts)) continue;

    const getField = (key: FieldKey): string => {
      const colIdx = colIndexMap[key];
      if (colIdx === undefined || !cellMap) return '';
      const raw = cellMap.get(colIdx)?.value ?? '';
      // Do not keep raw WPS DISPIMG formula text as a name
      if (/^=?\s*DISPIMG\(/i.test(raw)) return '';
      return raw.trim();
    };

    const zhName = getField('zhName');
    const enName = getField('enName');
    const zhPrompt = getField('zhPrompt');
    const enPrompt = getField('enPrompt');
    const zhPraise = getField('zhPraise');
    const enPraise = getField('enPraise');
    const image = rowImageMap.get(rowNumber);

    if (!zhName && !enName && !image) continue;

    if (!image && (zhName || enName)) {
      warnings.push(`第 ${rowNumber} 行「${zhName || enName}」未检测到嵌入图片，可在预览卡片左侧点击补选。`);
    }

    const safeStem = (zhName || enName || `card_${rowNumber}`).replace(/[\\/:*?"<>|]/g, '_');

    rows.push({
      rowNumber,
      zhName,
      enName,
      zhPrompt,
      enPrompt,
      zhPraise,
      enPraise,
      imageBytes: image?.bytes,
      imageMimeType: image?.mimeType,
      imageFilename: image ? `${safeStem}.${image.ext}` : undefined,
    });
  }

  return {
    sheetName,
    suggestedThemeTitle: isDefaultSheetName(sheetName) ? '' : sheetName.trim(),
    rows,
    warnings,
  };
}
