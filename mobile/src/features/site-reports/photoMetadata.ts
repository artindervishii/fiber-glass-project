/**
 * Removes metadata from a photo before it leaves the phone: GPS position, camera and owner details, embedded
 * thumbnails and comments. JPEG keeps only what draws the picture (quantisation and Huffman tables, frame and
 * scan data, JFIF, the ICC colour profile, Adobe colour info) plus, when the camera set one, a minimal EXIF
 * block with nothing but the orientation, so the photo still shows upright. PNG drops its text, time and EXIF
 * chunks. Pure byte handling; nothing is decoded or re-compressed here.
 */
export class PhotoFormatError extends Error {
  constructor() {
    super('Unreadable image data');
    this.name = 'PhotoFormatError';
  }
}

const ascii = (text: string) => Uint8Array.from([...text].map((char) => char.charCodeAt(0)));

function startsWith(bytes: Uint8Array, prefix: Uint8Array, offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((value, index) => bytes[offset + index] === value);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// ---------------------------------------------------------------- JPEG

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const TEM = 0x01;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const COM = 0xfe;

const EXIF_HEADER = ascii('Exif\0\0');
const ICC_HEADER = ascii('ICC_PROFILE\0');
const ADOBE_HEADER = ascii('Adobe');
const ORIENTATION_TAG = 0x0112;
const TYPE_SHORT = 3;

function isStandalone(marker: number): boolean {
  return marker === TEM || (marker >= 0xd0 && marker <= 0xd7);
}

/** Metadata segments are dropped; everything that draws the picture stays. */
function keepSegment(marker: number, payload: Uint8Array): boolean {
  if (marker === APP0) return true;
  if (marker === APP2) return startsWith(payload, ICC_HEADER);
  if (marker === APP14) return startsWith(payload, ADOBE_HEADER);
  if (marker >= APP1 && marker <= 0xef) return false;
  return marker !== COM;
}

/** EXIF orientation (1–8) from an APP1 payload, or null. */
export function readExifOrientation(payload: Uint8Array): number | null {
  if (!startsWith(payload, EXIF_HEADER)) return null;
  const tiff = EXIF_HEADER.length;
  if (payload.length < tiff + 8) return null;
  const little = payload[tiff] === 0x49 && payload[tiff + 1] === 0x49;
  const big = payload[tiff] === 0x4d && payload[tiff + 1] === 0x4d;
  if (!little && !big) return null;
  const u16 = (at: number) =>
    little
      ? (payload[at] ?? 0) | ((payload[at + 1] ?? 0) << 8)
      : ((payload[at] ?? 0) << 8) | (payload[at + 1] ?? 0);
  const u32 = (at: number) =>
    little ? (u16(at) | (u16(at + 2) << 16)) >>> 0 : ((u16(at) << 16) | u16(at + 2)) >>> 0;
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > payload.length) return null;
  const count = u16(ifd);
  for (let entry = 0; entry < count; entry += 1) {
    const at = ifd + 2 + entry * 12;
    if (at + 12 > payload.length) return null;
    if (u16(at) === ORIENTATION_TAG && u16(at + 2) === TYPE_SHORT) {
      const value = u16(at + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** An APP1 segment holding a big-endian EXIF block with only the orientation tag. */
export function orientationSegment(orientation: number): Uint8Array {
  const tiff = [
    0x4d,
    0x4d,
    0x00,
    0x2a, // "MM", 42
    0x00,
    0x00,
    0x00,
    0x08, // IFD0 right after the header
    0x00,
    0x01, // one entry
    0x01,
    0x12,
    0x00,
    TYPE_SHORT,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
  ];
  const payload = concat([EXIF_HEADER, Uint8Array.from(tiff)]);
  const length = payload.length + 2;
  return concat([Uint8Array.from([0xff, APP1, length >> 8, length & 0xff]), payload]);
}

/** Entropy-coded data runs until the next marker that is not a stuffed 0xFF00 or a restart marker. */
function scanEnd(bytes: Uint8Array, from: number): number {
  let at = from;
  while (at < bytes.length - 1) {
    if (bytes[at] === 0xff) {
      const next = bytes[at + 1] ?? 0;
      if (next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at;
    }
    at += 1;
  }
  throw new PhotoFormatError();
}

export function stripJpegMetadata(input: Uint8Array): Uint8Array {
  if (input[0] !== 0xff || input[1] !== SOI) throw new PhotoFormatError();
  const kept: Uint8Array[] = [input.subarray(0, 2)];
  let exifAt = 1;
  let orientation: number | null = null;
  let offset = 2;
  for (;;) {
    if (offset >= input.length || input[offset] !== 0xff) throw new PhotoFormatError();
    while (input[offset + 1] === 0xff) offset += 1; // fill bytes
    const marker = input[offset + 1];
    if (marker === undefined) throw new PhotoFormatError();
    if (marker === EOI) {
      kept.push(input.subarray(offset, offset + 2));
      break; // anything after the image (extra MPF pictures, trailers) is left out
    }
    if (isStandalone(marker)) {
      kept.push(input.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    const length = ((input[offset + 2] ?? 0) << 8) | (input[offset + 3] ?? 0);
    const end = offset + 2 + length;
    if (length < 2 || end > input.length) throw new PhotoFormatError();
    const payload = input.subarray(offset + 4, end);
    if (keepSegment(marker, payload)) {
      kept.push(input.subarray(offset, end));
      if (marker === APP0 && kept.length === 2) exifAt = 2;
    } else if (marker === APP1 && orientation === null) {
      orientation = readExifOrientation(payload);
    }
    offset = end;
    if (marker === SOS) {
      const dataEnd = scanEnd(input, offset);
      kept.push(input.subarray(offset, dataEnd));
      offset = dataEnd;
    }
  }
  if (orientation !== null && orientation !== 1) kept.splice(exifAt, 0, orientationSegment(orientation));
  return concat(kept);
}

// ---------------------------------------------------------------- PNG

const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_METADATA = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

export function stripPngMetadata(input: Uint8Array): Uint8Array {
  if (!startsWith(input, PNG_SIGNATURE)) throw new PhotoFormatError();
  const kept: Uint8Array[] = [input.subarray(0, PNG_SIGNATURE.length)];
  let offset = PNG_SIGNATURE.length;
  while (offset + 12 <= input.length) {
    const length =
      (((input[offset] ?? 0) << 24) |
        ((input[offset + 1] ?? 0) << 16) |
        ((input[offset + 2] ?? 0) << 8) |
        (input[offset + 3] ?? 0)) >>>
      0;
    const type = String.fromCharCode(...input.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (end > input.length) throw new PhotoFormatError();
    if (!PNG_METADATA.has(type)) kept.push(input.subarray(offset, end));
    offset = end;
    if (type === 'IEND') return concat(kept);
  }
  throw new PhotoFormatError();
}
