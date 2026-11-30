import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { MediaStorage } from '../../../../../packages/contracts/src/index.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_VIDEO_BYTES = 24 * 1024 * 1024; // 24 MB
export const MAX_MEDIA_BYTES = MAX_VIDEO_BYTES;

const SAFE_STORAGE_KEY_RE = /^[a-zA-Z0-9._-]+$/;

export interface InspectedImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  extension: 'png' | 'jpg' | 'webp' | 'gif';
  width: number;
  height: number;
}

export interface InspectedMedia {
  mimeType:
    | 'image/png'
    | 'image/jpeg'
    | 'image/webp'
    | 'image/gif'
    | 'video/mp4'
    | 'video/webm'
    | 'application/pdf'
    | 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    | 'application/vnd.openxmlformats-officedocument.presentationml.slideshow'
    | 'application/vnd.ms-powerpoint'
    | 'application/vnd.oasis.opendocument.presentation';
  extension: 'png' | 'jpg' | 'webp' | 'gif' | 'mp4' | 'webm' | 'pdf' | 'pptx' | 'ppsx' | 'ppt' | 'pps' | 'odp';
  width: number;
  height: number;
  isVideo: boolean;
}

function estimatePptxSlideCount(bytes: Uint8Array): number {
  try {
    const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1');
    const matches = text.match(/ppt\/slides\/slide\d+\.xml/g);
    if (matches && matches.length > 0) {
      return Math.max(1, Math.min(200, new Set(matches).size));
    }
  } catch {
    // Fallback to 1 slide if scanning fails.
  }
  return 1;
}

function estimatePdfPageCount(bytes: Uint8Array): number {
  try {
    const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1');
    const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
    if (matches && matches.length > 0) {
      return Math.max(1, Math.min(200, matches.length));
    }
  } catch {
    // Fallback to 1 page if scanning fails.
  }
  return 1;
}

/**
 * Inspects raw binary magic bytes to verify genuine raster image formats.
 * Explicitly excludes SVG and active web formats to prevent stored XSS.
 */
export function inspectImageBuffer(bytes: Uint8Array): InspectedImage | null {
  if (bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return { mimeType: 'image/png', extension: 'png', width, height };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let width = 0;
    let height = 0;
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1]!;
      if (marker === 0xc0 || marker === 0xc2) {
        height = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
        width = (bytes[offset + 7]! << 8) | bytes[offset + 8]!;
        break;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const segmentLen = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
      if (segmentLen < 2) break;
      offset += 2 + segmentLen;
    }
    return { mimeType: 'image/jpeg', extension: 'jpg', width, height };
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    const width = bytes[6]! | (bytes[7]! << 8);
    const height = bytes[8]! | (bytes[9]! << 8);
    return { mimeType: 'image/gif', extension: 'gif', width, height };
  }

  // WebP: RIFF....WEBP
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
    return { mimeType: 'image/webp', extension: 'webp', width: 0, height: 0 };
  }

  return null;
}

/**
 * Inspects raw binary magic bytes to verify genuine raster images (PNG, JPEG, GIF, WebP)
 * or loopable projection videos (MP4 ISO BMFF `ftyp`, WebM EBML `\x1A\x45\xDF\xA3`).
 */
export function inspectMediaBuffer(bytes: Uint8Array, fileName = ''): InspectedMedia | null {
  if (bytes.length < 12 || bytes.length > MAX_MEDIA_BYTES) {
    return null;
  }

  const image = inspectImageBuffer(bytes);
  if (image) {
    return { ...image, isVideo: false };
  }

  // MP4 (ISO Base Media File Format): bytes 4..7 == 'ftyp' (0x66 0x74 0x79 0x70)
  if (
    bytes.length <= MAX_VIDEO_BYTES &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return {
      mimeType: 'video/mp4',
      extension: 'mp4',
      width: 0,
      height: 0,
      isVideo: true,
    };
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    bytes.length <= MAX_VIDEO_BYTES &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return {
      mimeType: 'video/webm',
      extension: 'webm',
      width: 0,
      height: 0,
      isVideo: true,
    };
  }

  // PDF presentation document: '%PDF-' (0x25 0x50 0x44 0x46 0x2D)
  if (
    bytes.length <= MAX_VIDEO_BYTES &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return {
      mimeType: 'application/pdf',
      extension: 'pdf',
      width: estimatePdfPageCount(bytes),
      height: 0,
      isVideo: false,
    };
  }

  const lowerName = fileName.trim().toLowerCase();

  // OOXML / OpenDocument presentations (ZIP container: PK\x03\x04)
  if (
    bytes.length <= MAX_VIDEO_BYTES &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    if (lowerName.endsWith('.pptx')) {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        extension: 'pptx',
        width: estimatePptxSlideCount(bytes),
        height: 0,
        isVideo: false,
      };
    }
    if (lowerName.endsWith('.ppsx')) {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
        extension: 'ppsx',
        width: estimatePptxSlideCount(bytes),
        height: 0,
        isVideo: false,
      };
    }
    if (lowerName.endsWith('.odp')) {
      return {
        mimeType: 'application/vnd.oasis.opendocument.presentation',
        extension: 'odp',
        width: 1,
        height: 0,
        isVideo: false,
      };
    }
  }

  // Legacy binary PowerPoint (.ppt, .pps): OLE2 Compound File (D0 CF 11 E0 A1 B1 1A E1)
  if (
    bytes.length <= MAX_VIDEO_BYTES &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1 &&
    (lowerName.endsWith('.ppt') || lowerName.endsWith('.pps'))
  ) {
    return {
      mimeType: 'application/vnd.ms-powerpoint',
      extension: lowerName.endsWith('.pps') ? 'pps' : 'ppt',
      width: 1,
      height: 0,
      isVideo: false,
    };
  }

  return null;
}

export class LocalMediaStorage implements MediaStorage {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    if (!SAFE_STORAGE_KEY_RE.test(key) || key.includes('..')) {
      throw new Error('INVALID_STORAGE_KEY');
    }
    const resolved = resolve(this.baseDir, key);
    if (!resolved.startsWith(this.baseDir + sep)) {
      throw new Error('PATH_TRAVERSAL_BLOCKED');
    }
    return resolved;
  }

  async write(key: string, data: Uint8Array): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    const target = this.resolveSafePath(key);
    await writeFile(target, data);
  }

  async read(key: string): Promise<Uint8Array> {
    const target = this.resolveSafePath(key);
    const buf = await readFile(target);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  async remove(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    await rm(target, { force: true });
  }
}

export class MemoryMediaStorage implements MediaStorage {
  private readonly blobs = new Map<string, Uint8Array>();

  async write(key: string, data: Uint8Array): Promise<void> {
    if (!SAFE_STORAGE_KEY_RE.test(key)) throw new Error('INVALID_STORAGE_KEY');
    this.blobs.set(key, new Uint8Array(data));
  }

  async read(key: string): Promise<Uint8Array> {
    const found = this.blobs.get(key);
    if (!found) throw new Error('MEDIA_BLOB_NOT_FOUND');
    return found;
  }

  async remove(key: string): Promise<void> {
    this.blobs.delete(key);
  }
}

export function createMediaStorage(mediaDir?: string): MediaStorage {
  if (mediaDir && mediaDir.trim().length > 0) {
    return new LocalMediaStorage(mediaDir.trim());
  }
  return new MemoryMediaStorage();
}
