/**
 * Validasi tipe file berbasis magic bytes & penghapusan metadata EXIF/GPS/XMP
 * secara biner murni (kompatibel Cloudflare Workers / Edge & browser).
 */

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Deteksi tipe gambar murni dari magic bytes (mengabaikan Content-Type header yang bisa dipalsukan).
 * @param {Uint8Array} bytes
 * @returns {{ mime: string, ext: string } | null}
 */
export function detectImageType(bytes) {
  if (!ArrayBuffer.isView(bytes) || bytes.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

/**
 * Hapus segmen APP1 (EXIF/GPS/XMP), APP2..APP15, dan COM dari JPEG.
 * Pertahankan APP0 (JFIF), DQT, DHT, SOF*, DRI, SOS, dan data gambar.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function stripJpegMetadata(bytes) {
  const chunks = [bytes.subarray(0, 2)]; // SOI (FF D8)
  let offset = 2;

  while (offset + 1 < bytes.length) {
    // Lewati padding FF
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset];
    offset += 1;

    // EOI (D9)
    if (marker === 0xd9) {
      chunks.push(new Uint8Array([0xff, 0xd9]));
      break;
    }

    // Standalone markers (RST0..RST7, TEM)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(new Uint8Array([0xff, marker]));
      continue;
    }

    // SOS (DA): sisa file sampai EOI adalah entropy-coded image data
    if (marker === 0xda) {
      chunks.push(bytes.subarray(offset - 2));
      break;
    }

    if (offset + 1 >= bytes.length) break;
    const segLen = (bytes[offset] << 8) | bytes[offset + 1];
    if (segLen < 2 || offset + segLen > bytes.length) {
      throw new Error('Struktur segmen JPEG tidak valid');
    }

    const isExifOrMeta =
      (marker >= 0xe1 && marker <= 0xef) || // APP1 (EXIF/GPS/XMP) .. APP15
      marker === 0xfe; // COM (komentar)

    if (!isExifOrMeta) {
      chunks.push(new Uint8Array([0xff, marker]));
      chunks.push(bytes.subarray(offset, offset + segLen));
    }

    offset += segLen;
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Hapus chunk metadata teks/EXIF dari PNG (eXIf, tEXt, iTXt, zTXt, tIME).
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function stripPngMetadata(bytes) {
  const STRIP_TYPES = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
  const chunks = [bytes.subarray(0, 8)]; // PNG signature
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length =
      ((bytes[offset] << 24) >>> 0) +
      (bytes[offset + 1] << 16) +
      (bytes[offset + 2] << 8) +
      bytes[offset + 3];
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const chunkTotal = 12 + length;
    if (offset + chunkTotal > bytes.length) {
      throw new Error('Struktur chunk PNG tidak valid');
    }

    if (!STRIP_TYPES.has(type)) {
      chunks.push(bytes.subarray(offset, offset + chunkTotal));
    }

    offset += chunkTotal;
    if (type === 'IEND') break;
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Hapus chunk EXIF dan XMP dari WebP (container RIFF).
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function stripWebpMetadata(bytes) {
  const STRIP_FOURCC = new Set(['EXIF', 'XMP ']);
  const kept = [];
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const size =
      bytes[offset + 4] |
      (bytes[offset + 5] << 8) |
      (bytes[offset + 6] << 16) |
      ((bytes[offset + 7] << 24) >>> 0);
    const padded = size + (size % 2);
    const chunkTotal = 8 + padded;
    if (offset + chunkTotal > bytes.length) {
      throw new Error('Struktur chunk WebP tidak valid');
    }
    if (!STRIP_FOURCC.has(fourcc)) {
      kept.push(bytes.subarray(offset, offset + chunkTotal));
    }
    offset += chunkTotal;
  }

  const payloadLen = kept.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(12 + payloadLen);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  const riffSize = 4 + payloadLen;
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >> 8) & 0xff;
  out[6] = (riffSize >> 16) & 0xff;
  out[7] = (riffSize >> 24) & 0xff;
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP

  let pos = 12;
  for (const c of kept) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Validasi ukuran + magic bytes dan hapus seluruh metadata EXIF/GPS/XMP.
 * @param {Uint8Array} rawBytes
 * @returns {{ bytes: Uint8Array, mime: string, ext: string }}
 */
export function sanitizeUploadedPhoto(rawBytes) {
  if (!ArrayBuffer.isView(rawBytes) || rawBytes.byteLength === 0) {
    throw new Error('Berkas foto kosong.');
  }
  if (rawBytes.length > MAX_PHOTO_BYTES) {
    throw new Error('Ukuran foto melebihi batas 5 MB.');
  }
  const detected = detectImageType(rawBytes);
  if (!detected) {
    throw new Error('Format file tidak didukung. Gunakan foto JPG, PNG, atau WebP asli.');
  }

  let cleaned = rawBytes;
  if (detected.mime === 'image/jpeg') {
    cleaned = stripJpegMetadata(rawBytes);
  } else if (detected.mime === 'image/png') {
    cleaned = stripPngMetadata(rawBytes);
  } else if (detected.mime === 'image/webp') {
    cleaned = stripWebpMetadata(rawBytes);
  }

  return { bytes: cleaned, mime: detected.mime, ext: detected.ext };
}
