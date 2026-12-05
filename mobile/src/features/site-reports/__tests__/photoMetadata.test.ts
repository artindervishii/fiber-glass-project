import {
  orientationSegment,
  PhotoFormatError,
  readExifOrientation,
  stripJpegMetadata,
  stripPngMetadata,
} from '../photoMetadata';

const bytes = (...parts: (number[] | Uint8Array | string)[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : Array.from(part),
    ),
  );

function segment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return bytes([0xff, marker, length >> 8, length & 0xff], payload);
}

/** A little-endian EXIF block with the orientation and a GPS pointer (as phone cameras write it). */
function exifPayload(orientation: number): Uint8Array {
  return bytes(
    'Exif\0\0',
    [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00], // "II", 42, IFD0 at 8
    [0x02, 0x00], // two entries
    [0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00], // orientation
    [0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x26, 0x00, 0x00, 0x00], // GPS IFD pointer
    [0x00, 0x00, 0x00, 0x00],
    'GPS 51.3397N 12.3731E',
  );
}

/** Whether the bytes hold the sequence (a latin-1 string or byte values). */
function contains(haystack: Uint8Array, needle: string | readonly number[]): boolean {
  const wanted = typeof needle === 'string' ? Array.from(needle, (char) => char.charCodeAt(0)) : needle;
  for (let start = 0; start + wanted.length <= haystack.length; start += 1) {
    if (wanted.every((value, offset) => haystack[start + offset] === value)) return true;
  }
  return false;
}

function camera(orientation: number): Uint8Array {
  return bytes(
    [0xff, 0xd8],
    segment(0xe1, exifPayload(orientation)),
    segment(0xe0, bytes('JFIF\0', [1, 1, 0, 0, 1, 0, 1, 0, 0])),
    segment(0xe2, bytes('ICC_PROFILE\0', [1, 1, 9, 9])),
    segment(0xed, bytes('Photoshop 3.0\0', '8BIM location')),
    segment(0xfe, bytes('Shot by Arben near the depot')),
    segment(0xdb, bytes([0, 1, 2, 3])), // quantisation table
    segment(0xc0, bytes([8, 0, 1, 0, 1, 1, 1, 0x11, 0])), // frame
    segment(0xda, bytes([1, 1, 0, 0, 0x3f, 0])), // scan header
    [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56], // entropy data with a stuffed byte and a restart marker
    [0xff, 0xd9],
    'MPF trailer GPS 51.3397N', // extra data after the image
  );
}

describe('stripJpegMetadata', () => {
  it('drops EXIF with GPS, Photoshop data, comments and trailers; keeps the picture and ICC profile', () => {
    const clean = stripJpegMetadata(camera(6));
    expect(contains(clean, 'GPS')).toBe(false);
    expect(contains(clean, '8BIM')).toBe(false);
    expect(contains(clean, 'Arben')).toBe(false);
    expect(contains(clean, 'MPF')).toBe(false);
    expect(contains(clean, 'ICC_PROFILE')).toBe(true);
    expect(contains(clean, 'JFIF')).toBe(true);
    expect(Array.from(clean.subarray(-2))).toEqual([0xff, 0xd9]);
    expect(contains(clean, [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])).toBe(true);
  });

  it('keeps the photo upright with an orientation-only EXIF block after JFIF', () => {
    const clean = stripJpegMetadata(camera(6));
    const jfifEnd = 2 + 2 + 16;
    expect(clean[jfifEnd]).toBe(0xff);
    expect(clean[jfifEnd + 1]).toBe(0xe1);
    const length = ((clean[jfifEnd + 2] ?? 0) << 8) | (clean[jfifEnd + 3] ?? 0);
    expect(readExifOrientation(clean.subarray(jfifEnd + 4, jfifEnd + 2 + length))).toBe(6);
  });

  it('adds no EXIF block when the photo is already upright', () => {
    expect(contains(stripJpegMetadata(camera(1)), 'Exif')).toBe(false);
  });

  it('refuses data that is not a JPEG', () => {
    expect(() => stripJpegMetadata(bytes('not a jpeg'))).toThrow(PhotoFormatError);
    expect(() => stripJpegMetadata(bytes([0xff, 0xd8, 0xff, 0xe1, 0x00]))).toThrow(PhotoFormatError);
  });

  it('writes orientation blocks that read back', () => {
    for (const value of [3, 6, 8]) {
      const block = orientationSegment(value);
      expect(readExifOrientation(block.subarray(4))).toBe(value);
    }
  });
});

describe('stripPngMetadata', () => {
  function chunk(type: string, data: Uint8Array): Uint8Array {
    const length = data.length;
    return bytes(
      [length >>> 24, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff],
      type,
      data,
      [0, 0, 0, 0],
    );
  }
  const png = bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk('IHDR', bytes([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
    chunk('eXIf', bytes('GPS 51.3N')),
    chunk('tEXt', bytes('Author\0Arben')),
    chunk('tIME', bytes([7, 234, 12, 5, 10, 0, 0])),
    chunk('IDAT', bytes([1, 2, 3])),
    chunk('IEND', bytes([])),
  );

  it('drops EXIF, text and time chunks and keeps the image chunks', () => {
    const clean = stripPngMetadata(png);
    expect(contains(clean, 'GPS')).toBe(false);
    expect(contains(clean, 'Arben')).toBe(false);
    expect(contains(clean, 'tIME')).toBe(false);
    expect(contains(clean, 'IHDR')).toBe(true);
    expect(contains(clean, 'IDAT')).toBe(true);
    expect(contains(clean, 'IEND')).toBe(true);
  });

  it('refuses a cut-off PNG', () => {
    expect(() => stripPngMetadata(png.subarray(0, 40))).toThrow(PhotoFormatError);
  });
});
