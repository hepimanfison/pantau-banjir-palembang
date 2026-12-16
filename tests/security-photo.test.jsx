import { describe, it, expect } from 'vitest';
import {
  MAX_PHOTO_BYTES,
  detectImageType,
  sanitizeUploadedPhoto
} from '../src/lib/imageSanitize.js';

function buildMinimalJpegWithExif() {
  // SOI (FF D8) + APP1 EXIF containing fake GPS text + SOS (FF DA) + dummy data + EOI (FF D9)
  const exifPayload = new TextEncoder().encode('Exif\0\0GPS_LAT_-2.96075_LNG_104.73825');
  const app1Len = exifPayload.length + 2;
  const parts = [
    new Uint8Array([0xff, 0xd8]),
    new Uint8Array([0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff]),
    exifPayload,
    new Uint8Array([0xff, 0xfe, 0x00, 0x06, 0x41, 0x42, 0x43, 0x44]), // COM comment
    new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x11, 0x22, 0xff, 0xd9])
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildMinimalPngWithExif() {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const makeChunk = (type, dataBytes) => {
    const out = new Uint8Array(12 + dataBytes.length);
    const len = dataBytes.length;
    out[0] = (len >>> 24) & 0xff;
    out[1] = (len >>> 16) & 0xff;
    out[2] = (len >>> 8) & 0xff;
    out[3] = len & 0xff;
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(dataBytes, 8);
    return out;
  };
  const ihdr = makeChunk('IHDR', new Uint8Array(13));
  const exif = makeChunk('eXIf', new TextEncoder().encode('SECRET_GPS_COORDS'));
  const text = makeChunk('tEXt', new TextEncoder().encode('Comment\0private'));
  const iend = makeChunk('IEND', new Uint8Array(0));
  const parts = [sig, ihdr, exif, text, iend];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

describe('Image Sanitize & EXIF/GPS Stripping', () => {
  it('menghapus segmen APP1 (EXIF/GPS) dan COM dari JPEG sambil mempertahankan data gambar', () => {
    const raw = buildMinimalJpegWithExif();
    const rawText = new TextDecoder().decode(raw);
    expect(rawText).toContain('GPS_LAT_-2.96075');

    const cleaned = sanitizeUploadedPhoto(raw);
    expect(cleaned.mime).toBe('image/jpeg');
    expect(cleaned.ext).toBe('jpg');
    const cleanText = new TextDecoder().decode(cleaned.bytes);
    expect(cleanText).not.toContain('Exif');
    expect(cleanText).not.toContain('GPS_LAT');
    expect(cleaned.bytes[0]).toBe(0xff);
    expect(cleaned.bytes[1]).toBe(0xd8);
    expect(cleaned.bytes[cleaned.bytes.length - 2]).toBe(0xff);
    expect(cleaned.bytes[cleaned.bytes.length - 1]).toBe(0xd9);
  });

  it('menghapus chunk eXIf dan tEXt dari PNG', () => {
    const raw = buildMinimalPngWithExif();
    const cleaned = sanitizeUploadedPhoto(raw);
    expect(cleaned.mime).toBe('image/png');
    const cleanText = new TextDecoder().decode(cleaned.bytes);
    expect(cleanText).not.toContain('SECRET_GPS_COORDS');
    expect(cleanText).not.toContain('private');
  });

  it('menolak file palsu (HTML/SVG) dan file melebihi batas 5 MB', () => {
    const fakeSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectImageType(fakeSvg)).toBeNull();
    expect(() => sanitizeUploadedPhoto(fakeSvg)).toThrow(/Format file tidak didukung/i);

    const oversized = new Uint8Array(MAX_PHOTO_BYTES + 10);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() => sanitizeUploadedPhoto(oversized)).toThrow(/5 MB/i);
  });
});
