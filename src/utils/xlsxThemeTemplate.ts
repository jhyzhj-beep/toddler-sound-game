import JSZip from 'jszip';

export interface XlsxTemplateSampleRow {
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  imageBytes: Uint8Array;
  imageExt: 'jpg' | 'png' | 'webp';
}

export const DEFAULT_XLSX_SHEET_NAME = '自建主题示例';

export const DEFAULT_XLSX_TEMPLATE_SAMPLES: Array<
  Omit<XlsxTemplateSampleRow, 'imageBytes'> & { assetPath: string }
> = [
  {
    zhName: '小马',
    enName: 'Horse',
    zhPrompt: '哪一个是跑得快的小马呀？',
    enPrompt: 'Where is the horse?',
    zhPraise: '太棒啦！这就是小马！',
    enPraise: 'Yay! That is the horse!',
    imageExt: 'jpg',
    assetPath: './assets/cards/horse.jpg',
  },
  {
    zhName: '小猫',
    enName: 'Cat',
    zhPrompt: '听一听喵喵叫，小猫在哪里？',
    enPrompt: 'Where is the cat?',
    zhPraise: '真聪明！这就是小猫！',
    enPraise: 'Great job! That is the cat!',
    imageExt: 'jpg',
    assetPath: './assets/cards/cat.jpg',
  },
  {
    zhName: '苹果',
    enName: 'Apple',
    zhPrompt: '红彤彤的苹果在哪里呀？',
    enPrompt: 'Where is the apple?',
    zhPraise: '答对啦！这就是苹果！',
    enPraise: 'Awesome! That is the apple!',
    imageExt: 'jpg',
    assetPath: './assets/cards/apple.jpg',
  },
  {
    zhName: '小汽车',
    enName: 'Car',
    zhPrompt: '嘀嘀嘀，小汽车在哪里呀？',
    enPrompt: 'Where is the car?',
    zhPraise: '好厉害！这就是小汽车！',
    enPraise: 'Amazing! That is the car!',
    imageExt: 'jpg',
    assetPath: './assets/cards/car.jpg',
  },
];

const HEADER_LABELS = [
  '图片',
  '正确答案(中文)',
  '英文名',
  '中文提问',
  '英文提问',
  '答对中文夸奖',
  '答对英文夸奖',
];

const INSTRUCTION_NOTE =
  '填写说明：1) 修改底部工作表名即可设为新主题名；2) 在 A 列替换或插入新图（Excel 浮动插图 / WPS 嵌入单元格均支持）；3) B 列填正确答案，D~G 列可留空自动生成；4) 保存后直接拖入网页即可一键导入。';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function buildInlineCell(colIndex: number, rowNumber: number, value: string, styleIndex: number): string {
  const ref = `${colIndexToLetter(colIndex)}${rowNumber}`;
  if (!value) {
    return `<c r="${ref}" s="${styleIndex}"/>`;
  }
  return `<c r="${ref}" t="inlineStr" s="${styleIndex}"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

export async function buildThemeXlsxTemplateBytes(
  samples: XlsxTemplateSampleRow[],
  sheetName = DEFAULT_XLSX_SHEET_NAME,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const safeSheetName = escapeXml((sheetName.trim() || DEFAULT_XLSX_SHEET_NAME).slice(0, 31));

  // Content types
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="webp" ContentType="image/webp"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
</Types>`;
  zip.file('[Content_Types].xml', contentTypesXml);

  // Root relationships
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  );

  // Workbook & relationships
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`,
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  );

  // Minimal warm stylesheet
  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><color rgb="FF5C4332"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="11"/><color rgb="FF5C4332"/><name val="Microsoft YaHei"/></font>
    <font><sz val="10"/><color rgb="FF15803D"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0FDF4"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE5D3BD"/></left>
      <right style="thin"><color rgb="FFE5D3BD"/></right>
      <top style="thin"><color rgb="FFE5D3BD"/></top>
      <bottom style="thin"><color rgb="FFE5D3BD"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`,
  );

  // Worksheet rows
  const rowXmls: string[] = [];
  rowXmls.push(
    `<row r="1" ht="28" customHeight="1">${HEADER_LABELS.map((label, idx) => buildInlineCell(idx, 1, label, 1)).join('')}</row>`,
  );

  samples.forEach((sample, i) => {
    const rowNum = i + 2;
    const values = [
      '',
      sample.zhName,
      sample.enName,
      sample.zhPrompt,
      sample.enPrompt,
      sample.zhPraise,
      sample.enPraise,
    ];
    rowXmls.push(
      `<row r="${rowNum}" ht="88" customHeight="1">${values.map((v, idx) => buildInlineCell(idx, rowNum, v, 0)).join('')}</row>`,
    );
  });

  const noteRowNum = samples.length + 2;
  const noteCells = [
    buildInlineCell(0, noteRowNum, INSTRUCTION_NOTE, 2),
    ...Array.from({ length: 6 }, (_, i) => buildInlineCell(i + 1, noteRowNum, '', 2)),
  ].join('');
  rowXmls.push(`<row r="${noteRowNum}" ht="38" customHeight="1">${noteCells}</row>`);

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <cols>
    <col min="1" max="1" width="18" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="16" customWidth="1"/>
    <col min="4" max="4" width="30" customWidth="1"/>
    <col min="5" max="5" width="30" customWidth="1"/>
    <col min="6" max="6" width="28" customWidth="1"/>
    <col min="7" max="7" width="28" customWidth="1"/>
  </cols>
  <sheetData>
    ${rowXmls.join('\n    ')}
  </sheetData>
  <mergeCells count="1">
    <mergeCell ref="A${noteRowNum}:G${noteRowNum}"/>
  </mergeCells>
  <drawing r:id="rId1"/>
</worksheet>`;
  zip.file('xl/worksheets/sheet1.xml', sheetXml);

  zip.file(
    'xl/worksheets/_rels/sheet1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`,
  );

  // Embedded images + drawing anchors
  const drawingAnchors: string[] = [];
  const drawingRels: string[] = [];

  samples.forEach((sample, i) => {
    const mediaIdx = i + 1;
    const filename = `image${mediaIdx}.${sample.imageExt}`;
    const relId = `rId${mediaIdx}`;
    const row0 = i + 1; // 0-based Excel row (row 2 = index 1)

    zip.file(`xl/media/${filename}`, sample.imageBytes);
    drawingRels.push(
      `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${filename}"/>`,
    );

    drawingAnchors.push(`<xdr:twoCellAnchor editAs="oneCell">
    <xdr:from>
      <xdr:col>0</xdr:col>
      <xdr:colOff>95250</xdr:colOff>
      <xdr:row>${row0}</xdr:row>
      <xdr:rowOff>57150</xdr:rowOff>
    </xdr:from>
    <xdr:to>
      <xdr:col>0</xdr:col>
      <xdr:colOff>1143000</xdr:colOff>
      <xdr:row>${row0}</xdr:row>
      <xdr:rowOff>1060450</xdr:rowOff>
    </xdr:to>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="${mediaIdx + 1}" name="Picture ${mediaIdx}"/>
        <xdr:cNvPicPr>
          <a:picLocks noChangeAspect="1"/>
        </xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="${relId}"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm>
          <a:off x="95250" y="${row0 * 1117600 + 57150}"/>
          <a:ext cx="1047750" cy="1003300"/>
        </a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`);
  });

  zip.file(
    'xl/drawings/drawing1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  ${drawingAnchors.join('\n  ')}
</xdr:wsDr>`,
  );

  zip.file(
    'xl/drawings/_rels/drawing1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${drawingRels.join('\n  ')}
</Relationships>`,
  );

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function buildDefaultThemeXlsxBlob(): Promise<Blob> {
  const samples: XlsxTemplateSampleRow[] = [];
  for (const item of DEFAULT_XLSX_TEMPLATE_SAMPLES) {
    const res = await fetch(item.assetPath);
    if (!res.ok) {
      throw new Error(`无法读取示例图片：${item.assetPath}`);
    }
    const imageBytes = new Uint8Array(await res.arrayBuffer());
    samples.push({
      zhName: item.zhName,
      enName: item.enName,
      zhPrompt: item.zhPrompt,
      enPrompt: item.enPrompt,
      zhPraise: item.zhPraise,
      enPraise: item.enPraise,
      imageBytes,
      imageExt: item.imageExt,
    });
  }
  const bytes = await buildThemeXlsxTemplateBytes(samples, DEFAULT_XLSX_SHEET_NAME);
  return new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
