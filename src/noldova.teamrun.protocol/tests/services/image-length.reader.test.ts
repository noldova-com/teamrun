/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ImageLengthReader } from "@noldova/teamrun.protocol";

@TestClass
export class ImageLengthReaderTests {
  private static readonly HORIZONTAL: number = 0x011a;
  private static readonly VERTICAL: number = 0x011b;
  private static readonly UNIT: number = 0x0128;

  @TestMethod
  public readsAPngAtItsPhysicalPixelSize(): void {
    const lengthAt = (perMeter: number): number | null => ImageLengthReaderTests.read(ImageLengthReaderTests.png(ImageLengthReaderTests.physical(perMeter)));

    Assert.areEqual("600,600,600,400,300,150", [2835, 3780, 3937, 4252, 5669, 11339].map(t => String(lengthAt(t))).join(","));
    Assert.areEqual(300, ImageLengthReaderTests.read(ImageLengthReaderTests.png(ImageLengthReaderTests.chunk("iCCP", Buffer.alloc(70_000)),
      ImageLengthReaderTests.physical(5669))));
    Assert.areEqual(300, ImageLengthReaderTests.read(ImageLengthReaderTests.pngOf(400, 600, ImageLengthReaderTests.physical(5669))));
  }

  @TestMethod
  public readsNoLengthFromAPngWithoutADensityThatMakesSense(): void {
    const physical = ImageLengthReaderTests.physical(5669);
    const unreadable = [
      ImageLengthReaderTests.png(),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(0)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(1000)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(11_811)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(0xffffffff)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(5669, 2835)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.physical(5669, 5669, 0)),
      ImageLengthReaderTests.png(ImageLengthReaderTests.chunk("pHYs", Buffer.alloc(8))),
      ImageLengthReaderTests.png(ImageLengthReaderTests.chunk("IDAT", Buffer.alloc(4)), physical),
      ImageLengthReaderTests.png(ImageLengthReaderTests.chunk("tEXt", Buffer.alloc(0), 0xffffffff), physical),
      ImageLengthReaderTests.png(...Array.from({ length: 300 }, () => ImageLengthReaderTests.chunk("tEXt", Buffer.alloc(1))), physical),
      ImageLengthReaderTests.png(physical).subarray(0, 45),
      ImageLengthReaderTests.pngOf(0, 0, physical),
      Buffer.concat([ImageLengthReaderTests.png().subarray(0, 12), Buffer.from("IHDX", "latin1"), Buffer.alloc(30)]),
      Buffer.from("not an image at all, just text", "latin1"),
      Buffer.alloc(0)
    ];

    Assert.areEqual(unreadable.map(() => "null").join(","), unreadable.map(t => String(ImageLengthReaderTests.read(t))).join(","));
  }

  @TestMethod
  public readsAJpegAtItsExifResolutionOrElseItsJfifOne(): void {
    const exif = ImageLengthReaderTests.exifSegment(true, ImageLengthReaderTests.resolution(144));
    const cases = [
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 72)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 96)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 108)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 144)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(2, 57)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 72), Buffer.from([0xff]), exif),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.exifSegment(false, ImageLengthReaderTests.resolution(144, 2))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.exifSegment(false, ImageLengthReaderTests.resolution(57, 3))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(1, 144), ImageLengthReaderTests.exifSegment(true, ImageLengthReaderTests.resolution(0)))
    ];

    Assert.areEqual("600,600,400,300,298.5074626865672,300,300,298.5074626865672,300", cases.map(t => String(ImageLengthReaderTests.read(t))).join(","));
  }

  @TestMethod
  public readsNoLengthFromAJpegWithoutADensityThatMakesSense(): void {
    const jfif = ImageLengthReaderTests.jfif(1, 144);
    const exifOf = (entries: readonly (readonly number[])[], claimed?: number): Buffer => ImageLengthReaderTests.exifSegment(true, entries, claimed);
    const unreadable = [
      ImageLengthReaderTests.jpeg(),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.jfif(0, 144)),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.segment(0xe0, Buffer.from("JFXX\0\x10", "latin1"))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.segment(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1"))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.segment(0xe1, Buffer.from("Exif\0\0IM*\0", "latin1"))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.segment(0xe1, Buffer.from("Exif\0\0II*\0\xff\xff\xff\xff", "latin1"))),
      ImageLengthReaderTests.jpeg(exifOf(ImageLengthReaderTests.resolution(144, 1))),
      ImageLengthReaderTests.jpeg(exifOf([[ImageLengthReaderTests.HORIZONTAL, 144]])),
      ImageLengthReaderTests.jpeg(exifOf(ImageLengthReaderTests.resolution(144), 40)),
      ImageLengthReaderTests.jpeg(exifOf([...Array.from({ length: 200 }, () => [0x0110, 1]), ...ImageLengthReaderTests.resolution(144)])),
      Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, Buffer.from([0x00, 0xc0, 0x00, 0x11])]),
      Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, ImageLengthReaderTests.segment(0xda, Buffer.alloc(4)), ImageLengthReaderTests.frame()]),
      Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(1000, 0xff)]),
      Buffer.concat([Buffer.from([0xff, 0xd8]), jfif]),
      ImageLengthReaderTests.jpeg(jfif).subarray(0, 26)
    ];

    Assert.areEqual(unreadable.map(() => "null").join(","), unreadable.map(t => String(ImageLengthReaderTests.read(t))).join(","));
  }

  @TestMethod
  public readsAWebpAtTheExifResolutionAfterItsPixels(): void {
    const exif = (perInch: number): Buffer => ImageLengthReaderTests.tiff(true, ImageLengthReaderTests.resolution(perInch));
    const pixels = ImageLengthReaderTests.riffChunk("VP8 ", Buffer.alloc(7001));
    const cases = [
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", exif(72))),
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", exif(108))),
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", exif(144))),
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", Buffer.concat([Buffer.from("Exif\0\0", "latin1"), exif(144)]))),
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", exif(0))),
      ImageLengthReaderTests.webp(pixels),
      ImageLengthReaderTests.webp(pixels, ImageLengthReaderTests.riffChunk("EXIF", exif(144))).subarray(0, 7080),
      Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"), Buffer.alloc(30)]),
      Buffer.concat([Buffer.from("RIFF\0\0\0\0WAVEfmt ", "latin1"), Buffer.alloc(30)])
    ];

    Assert.areEqual("600,400,300,300,null,null,null,null,null", cases.map(t => String(ImageLengthReaderTests.read(t))).join(","));
  }

  @TestMethod
  public looksAtABoundedNumberOfBytesWhateverThePictureClaims(): void {
    const pictures = [
      ImageLengthReaderTests.png(...Array.from({ length: 5000 }, () => ImageLengthReaderTests.chunk("tEXt", Buffer.alloc(0)))),
      Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(1024 * 1024, 0xff)]),
      ImageLengthReaderTests.webp(...Array.from({ length: 5000 }, () => ImageLengthReaderTests.riffChunk("ANMF", Buffer.alloc(0)))),
      ImageLengthReaderTests.jpeg(ImageLengthReaderTests.exifSegment(true, Array.from({ length: 3000 }, () => [ImageLengthReaderTests.HORIZONTAL, 144])))
    ];

    for (const picture of pictures) {
      let total = 0;
      let farthest = 0;
      Assert.isNull(ImageLengthReader.read((offset, length) => {
        total += length;
        farthest = Math.max(farthest, offset);
        return picture.subarray(offset, offset + length);
      }));
      Assert.isTrue(total < 8192, `${total} bytes`);
      Assert.isTrue(farthest <= 0xffffffff, `offset ${farthest}`);
    }
  }

  private static read(data: Buffer): number | null {
    return ImageLengthReader.read((offset, length) => data.subarray(offset, offset + length));
  }

  private static png(...chunks: Buffer[]): Buffer {
    return ImageLengthReaderTests.pngOf(600, 400, ...chunks);
  }

  private static pngOf(width: number, height: number, ...chunks: Buffer[]): Buffer {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), ImageLengthReaderTests.chunk("IHDR", header), ...chunks]);
  }

  private static physical(horizontal: number, vertical: number = horizontal, unit: number = 1): Buffer {
    const data = Buffer.alloc(9);
    data.writeUInt32BE(horizontal, 0);
    data.writeUInt32BE(vertical, 4);
    data.writeUInt8(unit, 8);
    return ImageLengthReaderTests.chunk("pHYs", data);
  }

  private static chunk(kind: string, data: Buffer, length: number = data.length): Buffer {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(length, 0);
    head.write(kind, 4, "latin1");
    return Buffer.concat([head, data, Buffer.alloc(4)]);
  }

  private static jpeg(...segments: Buffer[]): Buffer {
    return Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments, ImageLengthReaderTests.frame()]);
  }

  private static frame(): Buffer {
    return ImageLengthReaderTests.segment(0xc2, Buffer.from([8, 0x01, 0x90, 0x02, 0x58, 3]));
  }

  private static segment(marker: number, payload: Buffer): Buffer {
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([head, payload]);
  }

  private static jfif(unit: number, density: number): Buffer {
    const payload = Buffer.from("JFIF\0\x01\x02\0\0\0\0\0\0\0", "latin1");
    payload.writeUInt8(unit, 7);
    payload.writeUInt16BE(density, 8);
    payload.writeUInt16BE(density, 10);
    return ImageLengthReaderTests.segment(0xe0, payload);
  }

  private static resolution(density: number, unit: number | null = null): readonly (readonly number[])[] {
    const axes = [[ImageLengthReaderTests.HORIZONTAL, density], [ImageLengthReaderTests.VERTICAL, density]];
    return unit === null ? axes : [...axes, [ImageLengthReaderTests.UNIT, unit]];
  }

  private static exifSegment(little: boolean, entries: readonly (readonly number[])[], length?: number): Buffer {
    const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), ImageLengthReaderTests.tiff(little, entries)]);
    return ImageLengthReaderTests.segment(0xe1, payload.subarray(0, length));
  }

  private static tiff(little: boolean, entries: readonly (readonly number[])[]): Buffer {
    const values = 10 + entries.length * 12;
    const data = Buffer.alloc(values + entries.length * 8);
    const write16 = (value: number, at: number): number => little ? data.writeUInt16LE(value, at) : data.writeUInt16BE(value, at);
    const write32 = (value: number, at: number): number => little ? data.writeUInt32LE(value, at) : data.writeUInt32BE(value, at);
    data.write(little ? "II" : "MM", 0, "latin1");
    write16(42, 2);
    write32(8, 4);
    write16(entries.length, 8);
    entries.forEach(([tag = 0, value = 0], i) => {
      const entry = 10 + i * 12;
      const isRatio = tag === ImageLengthReaderTests.HORIZONTAL || tag === ImageLengthReaderTests.VERTICAL;
      write16(tag, entry);
      write16(isRatio ? 5 : 3, entry + 2);
      write32(1, entry + 4);
      if (!isRatio) {
        write16(value, entry + 8);
        return;
      }
      write32(values + i * 8, entry + 8);
      write32(value * 10, values + i * 8);
      write32(10, values + i * 8 + 4);
    });
    return data;
  }

  private static webp(...chunks: Buffer[]): Buffer {
    const extended = Buffer.alloc(10);
    extended.writeUIntLE(599, 4, 3);
    extended.writeUIntLE(399, 7, 3);
    return Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBP", "latin1"), ImageLengthReaderTests.riffChunk("VP8X", extended), ...chunks]);
  }

  private static riffChunk(kind: string, data: Buffer): Buffer {
    const head = Buffer.alloc(8);
    head.write(kind, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  }
}
