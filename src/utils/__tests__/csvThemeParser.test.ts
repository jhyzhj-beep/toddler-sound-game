import { describe, expect, it } from 'vitest';
import {
  generateThemeCsvTemplate,
  parseFilenameToNames,
  parseThemeCsv,
} from '../csvThemeParser';

describe('parseFilenameToNames', () => {
  it('extracts plain Chinese name from filename', () => {
    expect(parseFilenameToNames('爸爸.jpg')).toEqual({ zhName: '爸爸', enName: '' });
  });

  it('splits bilingual filenames separated by underscore or dash', () => {
    expect(parseFilenameToNames('爸爸_Daddy.png')).toEqual({ zhName: '爸爸', enName: 'Daddy' });
    expect(parseFilenameToNames('Mommy-妈妈.webp')).toEqual({ zhName: '妈妈', enName: 'Mommy' });
  });
});

describe('parseThemeCsv', () => {
  it('parses UTF-8 BOM CSV template accurately with Chinese headers', () => {
    const template = generateThemeCsvTemplate();
    const map = parseThemeCsv(template);
    const dad = map.get('爸爸.jpg');
    expect(dad).toBeDefined();
    expect(dad?.zhName).toBe('爸爸');
    expect(dad?.enName).toBe('Daddy');
    expect(dad?.zhPrompt).toBe('哪一个是爱笑的爸爸呀？');
    expect(dad?.enPrompt).toBe('Where is Daddy?');
    expect(map.get('妈妈')?.enName).toBe('Mommy');
  });

  it('handles quoted commas and English headers', () => {
    const csv = [
      'filename,zhName,enName,zhPrompt,enPrompt',
      '"car.jpg","小汽车","Toy Car","哪一个是小汽车，嘟嘟？","Where is the car?"',
    ].join('\n');
    const map = parseThemeCsv(csv);
    expect(map.get('car')?.zhPrompt).toBe('哪一个是小汽车，嘟嘟？');
    expect(map.get('car.jpg')?.enName).toBe('Toy Car');
  });
});
