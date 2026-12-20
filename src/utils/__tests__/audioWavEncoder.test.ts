import { describe, expect, it } from 'vitest';
import { downsampleMono, encodePcm16Wav } from '../audioWavEncoder';

describe('downsampleMono', () => {
  it('returns identical array when rates match', () => {
    const input = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const out = downsampleMono(input, 16000, 16000);
    expect(out).toBe(input);
  });

  it('downsamples 48kHz to 16kHz averaging blocks of 3', () => {
    const input = new Float32Array([0.3, 0.3, 0.3, 0.6, 0.6, 0.6]);
    const out = downsampleMono(input, 48000, 16000);
    expect(out).toHaveLength(2);
    expect(out[0]).toBeCloseTo(0.3, 5);
    expect(out[1]).toBeCloseTo(0.6, 5);
  });

  it('throws on non-positive sample rate', () => {
    expect(() => downsampleMono(new Float32Array([0]), 0, 16000)).toThrow();
  });
});

describe('encodePcm16Wav', () => {
  it('writes valid 44-byte RIFF/WAVE PCM16 mono header and exact length', async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const wavBlob = encodePcm16Wav(samples, 16000);
    expect(wavBlob.type).toBe('audio/wav');
    expect(wavBlob.size).toBe(44 + samples.length * 2);

    const buf = await wavBlob.arrayBuffer();
    const view = new DataView(buf);
    const readAscii = (start: number, len: number) =>
      String.fromCharCode(...new Uint8Array(buf, start, len));

    expect(readAscii(0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(readAscii(8, 4)).toBe('WAVE');
    expect(readAscii(12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(28, true)).toBe(32000); // ByteRate = 16000 * 1 * 2
    expect(view.getUint16(32, true)).toBe(2); // BlockAlign
    expect(view.getUint16(34, true)).toBe(16); // BitsPerSample
    expect(readAscii(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(44 + 6, true)).toBe(32767);
    expect(view.getInt16(44 + 8, true)).toBe(-32768);
  });
});
