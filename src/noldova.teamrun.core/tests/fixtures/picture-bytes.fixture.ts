/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PictureBytes {
  public static readonly ORIENTATION: number = 0x0112;
  public static readonly HORIZONTAL: number = 0x011a;
  public static readonly VERTICAL: number = 0x011b;
  public static readonly UNIT: number = 0x0128;

  public static png(...chunks: Buffer[]): Buffer {
    return PictureBytes.pngOf(600, 400, ...chunks);
  }

  public static pngOf(width: number, height: number, ...chunks: Buffer[]): Buffer {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), PictureBytes.chunk("IHDR", header), ...chunks]);
  }

  public static physical(horizontal: number, vertical: number = horizontal, unit: number = 1): Buffer {
    const data = Buffer.alloc(9);
    data.writeUInt32BE(horizontal, 0);
    data.writeUInt32BE(vertical, 4);
    data.writeUInt8(unit, 8);
    return PictureBytes.chunk("pHYs", data);
  }

  public static chunk(kind: string, data: Buffer, length: number = data.length): Buffer {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(length, 0);
    head.write(kind, 4, "latin1");
    return Buffer.concat([head, data, Buffer.alloc(4)]);
  }

  public static jpeg(...segments: Buffer[]): Buffer {
    return Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments, PictureBytes.frame()]);
  }

  public static frame(): Buffer {
    return PictureBytes.frameOf(600, 400);
  }

  public static frameOf(width: number, height: number, components: number = 3, length: number = 6 + 3 * components): Buffer {
    const payload = Buffer.alloc(length);
    payload.writeUInt8(8, 0);
    payload.writeUInt16BE(height, 1);
    payload.writeUInt16BE(width, 3);
    payload.writeUInt8(components, 5);
    return PictureBytes.segment(0xc2, payload);
  }

  public static segment(marker: number, payload: Buffer): Buffer {
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([head, payload]);
  }

  public static jfif(unit: number, density: number, vertical: number = density, length?: number): Buffer {
    const payload = Buffer.from("JFIF\0\x01\x02\0\0\0\0\0\0\0", "latin1");
    payload.writeUInt8(unit, 7);
    payload.writeUInt16BE(density, 8);
    payload.writeUInt16BE(vertical, 10);
    return PictureBytes.segment(0xe0, payload.subarray(0, length));
  }

  public static resolution(density: number, unit: number | null = null): readonly (readonly number[])[] {
    const axes = [[PictureBytes.HORIZONTAL, density], [PictureBytes.VERTICAL, density]];
    return unit === null ? axes : [...axes, [PictureBytes.UNIT, unit]];
  }

  public static exifSegment(little: boolean, entries: readonly (readonly number[])[], length?: number): Buffer {
    const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), PictureBytes.tiff(little, entries)]);
    return PictureBytes.segment(0xe1, payload.subarray(0, length));
  }

  public static tiff(little: boolean, entries: readonly (readonly number[])[]): Buffer {
    const values = 10 + entries.length * 12;
    const data = Buffer.alloc(values + entries.length * 8);
    const write16 = (value: number, at: number): number => little ? data.writeUInt16LE(value, at) : data.writeUInt16BE(value, at);
    const write32 = (value: number, at: number): number => little ? data.writeUInt32LE(value, at) : data.writeUInt32BE(value, at);
    data.write(little ? "II" : "MM", 0, "latin1");
    write16(42, 2);
    write32(8, 4);
    write16(entries.length, 8);
    entries.forEach(([tag = 0, value = 0, kind = 0, count = 1], i) => {
      const entry = 10 + i * 12;
      const isRatio = tag === PictureBytes.HORIZONTAL || tag === PictureBytes.VERTICAL;
      write16(tag, entry);
      write16(kind === 0 ? isRatio ? 5 : 3 : kind, entry + 2);
      write32(count, entry + 4);
      if (!isRatio) {
        write16(value, entry + 8);
        return;
      }
      write32(values + i * 8, entry + 8);
      write32(Math.round(value * 10), values + i * 8);
      write32(10, values + i * 8 + 4);
    });
    return data;
  }

  public static webp(...chunks: Buffer[]): Buffer {
    const extended = Buffer.alloc(10);
    extended.writeUIntLE(599, 4, 3);
    extended.writeUIntLE(399, 7, 3);
    return PictureBytes.riff(PictureBytes.riffChunk("VP8X", extended), ...chunks);
  }

  public static riffChunk(kind: string, data: Buffer): Buffer {
    const head = Buffer.alloc(8);
    head.write(kind, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  }

  public static gif(signature: string, width: number, height: number): Buffer {
    const data = Buffer.alloc(13);
    data.write(signature, 0, "latin1");
    data.writeUInt16LE(width, 6);
    data.writeUInt16LE(height, 8);
    return data;
  }

  public static riff(...chunks: Buffer[]): Buffer {
    return PictureBytes.riffChunk("RIFF", Buffer.concat([Buffer.from("WEBP", "latin1"), ...chunks]));
  }

  public static lossy(width: number, height: number): Buffer {
    const data = Buffer.from("0000009d012a0000000000000000", "hex");
    data.writeUInt16LE(width, 6);
    data.writeUInt16LE(height, 8);
    return PictureBytes.riffChunk("VP8 ", data);
  }

  public static lossless(width: number, height: number): Buffer {
    const data = Buffer.alloc(10);
    data.writeUInt8(0x2f, 0);
    data.writeUInt32LE((height - 1) * 2 ** 14 + width - 1, 1);
    return PictureBytes.riffChunk("VP8L", data);
  }
}
