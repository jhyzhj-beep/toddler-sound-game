export interface ParsedCsvCardRow {
  fileKey: string;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
}

export function stripFileExtension(filename: string): string {
  return filename.trim().replace(/\.[^.]+$/, '').trim();
}

export function parseFilenameToNames(filename: string): {
  zhName: string;
  enName: string;
} {
  const base = stripFileExtension(filename);
  if (!base) return { zhName: '', enName: '' };

  const parts = base
    .split(/[_-]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const hasZh = (s: string) => /[\u4e00-\u9fa5]/.test(s);
    const hasEn = (s: string) => /[a-zA-Z]/.test(s) && !hasZh(s);
    const zhPart = parts.find(hasZh);
    const enPart = parts.find(hasEn);
    if (zhPart && enPart) {
      return { zhName: zhPart, enName: enPart };
    }
    if (zhPart) {
      return { zhName: zhPart, enName: '' };
    }
  }

  return { zhName: base, enName: '' };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const HEADER_ALIASES: Record<keyof ParsedCsvCardRow, string[]> = {
  fileKey: ['文件名', '图片', '图片名', 'filename', 'file', 'image'],
  zhName: ['中文名', '正确答案', '名称', '中文名称', 'zhname', 'zh_name', 'name'],
  enName: ['英文名', '英文名称', 'enname', 'en_name', 'english'],
  zhPrompt: ['中文提问', '中文问题', '问题', '提问', 'zhprompt', 'zh_prompt', 'prompt'],
  enPrompt: ['英文提问', '英文问题', 'enprompt', 'en_prompt'],
  zhPraise: ['中文夸奖', '中文表扬', '夸奖', '表扬', 'zhpraise', 'zh_praise', 'praise'],
  enPraise: ['英文夸奖', '英文表扬', 'enpraise', 'en_praise'],
};

function matchHeaderColumn(header: string): keyof ParsedCsvCardRow | null {
  const normalized = header.replace(/^\uFEFF/, '').trim().toLowerCase();
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<
    [keyof ParsedCsvCardRow, string[]]
  >) {
    if (aliases.some((alias) => normalized === alias.toLowerCase())) {
      return field;
    }
  }
  return null;
}

export function parseThemeCsv(text: string): Map<string, ParsedCsvCardRow> {
  const map = new Map<string, ParsedCsvCardRow>();
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return map;

  const firstCols = splitCsvLine(lines[0]);
  const mappedHeaders = firstCols.map(matchHeaderColumn);
  const hasHeader = mappedHeaders.some(Boolean);

  const colIndex: Partial<Record<keyof ParsedCsvCardRow, number>> = {};
  if (hasHeader) {
    mappedHeaders.forEach((field, idx) => {
      if (field && colIndex[field] === undefined) {
        colIndex[field] = idx;
      }
    });
  } else {
    // Positional fallback: 文件名,中文名,英文名,中文提问,英文提问,中文夸奖,英文夸奖
    colIndex.fileKey = 0;
    colIndex.zhName = 1;
    colIndex.enName = 2;
    colIndex.zhPrompt = 3;
    colIndex.enPrompt = 4;
    colIndex.zhPraise = 5;
    colIndex.enPraise = 6;
  }

  const startRow = hasHeader ? 1 : 0;
  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const get = (field: keyof ParsedCsvCardRow) => {
      const idx = colIndex[field];
      return idx !== undefined ? (cols[idx] ?? '').trim() : '';
    };

    const fileKey = get('fileKey');
    const zhName = get('zhName');
    if (!fileKey && !zhName) continue;

    const row: ParsedCsvCardRow = {
      fileKey,
      zhName,
      enName: get('enName'),
      zhPrompt: get('zhPrompt'),
      enPrompt: get('enPrompt'),
      zhPraise: get('zhPraise'),
      enPraise: get('enPraise'),
    };

    if (fileKey) {
      map.set(fileKey.toLowerCase(), row);
      map.set(stripFileExtension(fileKey).toLowerCase(), row);
    }
    if (zhName) {
      map.set(zhName.toLowerCase(), row);
    }
  }

  return map;
}

export function generateThemeCsvTemplate(): string {
  const bom = '\uFEFF';
  const rows = [
    ['文件名', '中文名', '英文名', '中文提问', '英文提问', '中文夸奖', '英文夸奖'],
    ['爸爸.jpg', '爸爸', 'Daddy', '哪一个是爱笑的爸爸呀？', 'Where is Daddy?', '太棒啦！这就是爸爸！', 'Yay! That is Daddy!'],
    ['妈妈.jpg', '妈妈', 'Mommy', '找一找温柔的妈妈在哪里？', 'Where is Mommy?', '真聪明！这就是妈妈！', 'Great job! That is Mommy!'],
    ['爷爷.jpg', '爷爷', 'Grandpa', '点一点爷爷在哪里？', 'Where is Grandpa?', '答对啦！这就是爷爷！', 'Awesome! That is Grandpa!'],
  ];
  return `${bom}${rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\r\n')}\r\n`;
}
