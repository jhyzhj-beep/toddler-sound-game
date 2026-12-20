import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseThemeXlsx } from '../xlsxThemeParser';
import {
  buildThemeXlsxTemplateBytes,
  DEFAULT_XLSX_SHEET_NAME,
  type XlsxTemplateSampleRow,
} from '../xlsxThemeTemplate';

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]);

const TINY_JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

function makeSample(zhName: string, enName: string, bytes: Uint8Array, ext: 'jpg' | 'png'): XlsxTemplateSampleRow {
  return {
    zhName,
    enName,
    zhPrompt: `哪一个是${zhName}呀？`,
    enPrompt: `Where is the ${enName.toLowerCase()}?`,
    zhPraise: `太棒啦！这就是${zhName}！`,
    enPraise: `Yay! That is the ${enName.toLowerCase()}!`,
    imageBytes: bytes,
    imageExt: ext,
  };
}

describe('xlsxThemeParser & xlsxThemeTemplate', () => {
  it('round-trips generated embedded-image xlsx with exact image bytes and bilingual fields', async () => {
    const img1 = new Uint8Array([...TINY_JPG, 1]);
    const img2 = new Uint8Array([...TINY_PNG, 2]);
    const img3 = new Uint8Array([...TINY_JPG, 3]);
    const img4 = new Uint8Array([...TINY_PNG, 4]);

    const samples = [
      makeSample('小马', 'Horse', img1, 'jpg'),
      makeSample('小猫', 'Cat', img2, 'png'),
      makeSample('苹果', 'Apple', img3, 'jpg'),
      makeSample('小汽车', 'Car', img4, 'png'),
    ];

    const xlsxBytes = await buildThemeXlsxTemplateBytes(samples, DEFAULT_XLSX_SHEET_NAME);
    const parsed = await parseThemeXlsx(xlsxBytes);

    expect(parsed.sheetName).toBe(DEFAULT_XLSX_SHEET_NAME);
    expect(parsed.suggestedThemeTitle).toBe('');
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.rows).toHaveLength(4);

    parsed.rows.forEach((row, idx) => {
      expect(row.zhName).toBe(samples[idx].zhName);
      expect(row.enName).toBe(samples[idx].enName);
      expect(row.zhPrompt).toBe(samples[idx].zhPrompt);
      expect(row.enPrompt).toBe(samples[idx].enPrompt);
      expect(row.zhPraise).toBe(samples[idx].zhPraise);
      expect(row.enPraise).toBe(samples[idx].enPraise);
      expect(row.imageBytes).toEqual(samples[idx].imageBytes);
    });
  });

  it('extracts custom sheet name as suggestedThemeTitle and ignores Sheet1', async () => {
    const customBytes = await buildThemeXlsxTemplateBytes(
      [makeSample('爸爸', 'Daddy', TINY_JPG, 'jpg')],
      '认识家人',
    );
    const customParsed = await parseThemeXlsx(customBytes);
    expect(customParsed.suggestedThemeTitle).toBe('认识家人');

    const defaultBytes = await buildThemeXlsxTemplateBytes(
      [makeSample('爸爸', 'Daddy', TINY_JPG, 'jpg')],
      'Sheet1',
    );
    const defaultParsed = await parseThemeXlsx(defaultBytes);
    expect(defaultParsed.suggestedThemeTitle).toBe('');
  });

  it('parses static public/templates/自建主题带图示例.xlsx generated on disk', async () => {
    const templatePath = path.resolve(process.cwd(), 'public', 'templates', '自建主题带图示例.xlsx');
    const fileBuf = await fs.readFile(templatePath);
    const parsed = await parseThemeXlsx(new Uint8Array(fileBuf));

    expect(parsed.rows).toHaveLength(4);
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.rows.map((r) => r.zhName)).toEqual(['小马', '小猫', '苹果', '小汽车']);
    expect(parsed.rows.map((r) => r.enName)).toEqual(['Horse', 'Cat', 'Apple', 'Car']);
    parsed.rows.forEach((row) => {
      expect(row.imageBytes).toBeDefined();
      expect((row.imageBytes?.byteLength ?? 0)).toBeGreaterThan(5000);
      expect(row.imageMimeType).toBe('image/jpeg');
    });
  });

  it('supports WPS Office DISPIMG embedded cell images (xl/cellimages.xml)', async () => {
    const zip = new JSZip();
    zip.file(
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="WPS测试" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
    );
    zip.file(
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>图片</t></is></c>
      <c r="B1" t="inlineStr"><is><t>正确答案(中文)</t></is></c>
      <c r="C1" t="inlineStr"><is><t>英文名</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="str"><f>_xlfn.DISPIMG("ID_ABC123",1)</f><v>=DISPIMG("ID_ABC123",1)</v></c>
      <c r="B2" t="inlineStr"><is><t>妈妈</t></is></c>
      <c r="C2" t="inlineStr"><is><t>Mommy</t></is></c>
    </row>
  </sheetData>
</worksheet>`,
    );
    zip.file(
      'xl/cellimages.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<etc:cellImages xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <etc:cellImage>
    <xdr:pic>
      <xdr:nvPicPr><xdr:cNvPr id="2" name="ID_ABC123"/></xdr:nvPicPr>
      <xdr:blipFill><a:blip r:embed="rId1"/></xdr:blipFill>
    </xdr:pic>
  </etc:cellImage>
</etc:cellImages>`,
    );
    zip.file(
      'xl/_rels/cellimages.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
</Relationships>`,
    );
    zip.file('xl/media/image1.png', TINY_PNG);

    const parsed = await parseThemeXlsx(await zip.generateAsync({ type: 'uint8array' }));
    expect(parsed.suggestedThemeTitle).toBe('WPS测试');
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].zhName).toBe('妈妈');
    expect(parsed.rows[0].enName).toBe('Mommy');
    expect(parsed.rows[0].imageMimeType).toBe('image/png');
    expect(parsed.rows[0].imageBytes).toEqual(TINY_PNG);
  });

  it('supports Excel 365 richData Place-in-Cell images', async () => {
    const zip = new JSZip();
    zip.file(
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="蔬菜宝宝" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
    );
    zip.file(
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>图片</t></is></c>
      <c r="B1" t="inlineStr"><is><t>中文名</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="e" vm="1"><v>#VALUE!</v></c>
      <c r="B2" t="inlineStr"><is><t>西红柿</t></is></c>
    </row>
  </sheetData>
</worksheet>`,
    );
    zip.file(
      'xl/metadata.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<metadata xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <valueMetadata count="1"><bk><rc t="1" v="0"/></bk></valueMetadata>
</metadata>`,
    );
    zip.file(
      'xl/richData/rdrichvalue.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<rvData xmlns="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata">
  <rv s="0"><v>0</v><v>5</v></rv>
</rvData>`,
    );
    zip.file(
      'xl/richData/richValueRel.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<richValueRels xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/richvaluerel" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <rel r:id="rId1"/>
</richValueRels>`,
    );
    zip.file(
      'xl/richData/_rels/richValueRel.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.jpg"/>
</Relationships>`,
    );
    zip.file('xl/media/image1.jpg', TINY_JPG);

    const parsed = await parseThemeXlsx(await zip.generateAsync({ type: 'uint8array' }));
    expect(parsed.suggestedThemeTitle).toBe('蔬菜宝宝');
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].zhName).toBe('西红柿');
    expect(parsed.rows[0].imageMimeType).toBe('image/jpeg');
    expect(parsed.rows[0].imageBytes).toEqual(TINY_JPG);
  });

  it('keeps rows missing an embedded image and emits a clear warning', async () => {
    const zip = new JSZip();
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>图片</t></is></c>
      <c r="B1" t="inlineStr"><is><t>正确答案(中文)</t></is></c>
    </row>
    <row r="2">
      <c r="A2"/>
      <c r="B2" t="inlineStr"><is><t>长颈鹿</t></is></c>
    </row>
  </sheetData>
</worksheet>`,
    );

    const parsed = await parseThemeXlsx(await zip.generateAsync({ type: 'uint8array' }));
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].zhName).toBe('长颈鹿');
    expect(parsed.rows[0].imageBytes).toBeUndefined();
    expect(parsed.warnings).toHaveLength(1);
    expect(parsed.warnings[0]).toContain('长颈鹿');
  });
});
