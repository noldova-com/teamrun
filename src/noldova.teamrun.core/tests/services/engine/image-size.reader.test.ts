/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import fs, { writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { devNull } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ImageSizeReader } from "@noldova/teamrun.core";
import { type ImageHeader, ImageHeaderReader } from "@noldova/teamrun.protocol";

import { PictureBytes } from "../../fixtures/picture-bytes.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ImageSizeReaderTests {
  @TestMethod
  public readsEachPicturesHeaderTheSameFromASharedFileAndFromInlineData(): void {
    using directory = new TemporaryDataDirectory();
    const cases = [...ImageSizeReaderTests.plainCases(), ...ImageSizeReaderTests.densityCases(), ...ImageSizeReaderTests.exifCases()];
    const read = cases.map(([name, picture], i) => {
      const path = join(directory.path, `${i}.picture`);
      writeFileSync(path, picture);
      return [name, ImageSizeReader.readFile(path), ImageHeaderReader.readBase64(picture.toString("base64")), ImageSizeReader.readBuffer(picture)] as const;
    });

    const expected = cases.map(([name, , size]) => `${name}: ${size}`).join("\n");
    Assert.areEqual(expected, read.map(([name, shared]) => `${name}: ${ImageSizeReaderTests.describe(shared)}`).join("\n"));
    Assert.areEqual(expected, read.map(([name, , inline]) => `${name}: ${ImageSizeReaderTests.describe(inline)}`).join("\n"));
    Assert.areEqual(expected, read.map(([name, , , held]) => `${name}: ${ImageSizeReaderTests.describe(held)}`).join("\n"));
  }

  @TestMethod
  public async readsEachPicturesHeaderTheSameFromAnOpenFileAlsoOneThatStartsFarIntoIt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const far = PictureBytes.jpeg(PictureBytes.segment(0xe2, Buffer.alloc(65533)), PictureBytes.segment(0xe2, Buffer.alloc(65533)));
    const filled = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(1024 * 1024, 0xff)]);
    const cases = [...ImageSizeReaderTests.plainCases(), ...ImageSizeReaderTests.densityCases(), ...ImageSizeReaderTests.exifCases()];
    const pictures = [...cases.map(([, picture]) => picture), far, filled, Buffer.alloc(0)];
    const read: string[] = [];

    for (const [i, picture] of pictures.entries()) {
      const path = join(directory.path, `${i}.picture`);
      writeFileSync(path, picture);
      await using file = await open(path);
      read.push(ImageSizeReaderTests.describe(await ImageSizeReader.readOpenedAsync(file)));
    }

    Assert.areEqual([...cases.map(([, , size]) => size), "600x400", "null", "null"].join("\n"), read.join("\n"));
  }

  @TestMethod
  public changesItsAnswerForACutPictureAtTheExactByteThatCompletesIt(): void {
    using directory = new TemporaryDataDirectory();
    const path = join(directory.path, "cut.picture");
    const good = PictureBytes.tiff(true, [...PictureBytes.resolution(144), [PictureBytes.ORIENTATION, 6]]);
    const odd = Buffer.concat([good, Buffer.alloc(1)]);
    const exif = PictureBytes.segment(0xe1, Buffer.concat([Buffer.from("Exif\0\0", "latin1"), good]));
    const pictures: readonly (readonly [string, Buffer, string])[] = [
      ["PNG", PictureBytes.png(), "0:null 29:600x400"],
      ["PNG with a density", PictureBytes.png(PictureBytes.physical(5669)), "0:null 29:600x400 54:600x400@2"],
      ["PNG with an EXIF", PictureBytes.png(PictureBytes.chunk("eXIf", good)), "0:null 29:600x400 111:400x600"],
      ["GIF", PictureBytes.gif("GIF89a", 600, 400), "0:null 10:600x400"],
      ["JPEG", PictureBytes.jpeg(), "0:null 21:600x400"],
      ["JPEG with a JFIF", PictureBytes.jpeg(PictureBytes.jfif(1, 144)), "0:null 39:600x400@2"],
      ["JPEG with an EXIF", PictureBytes.jpeg(exif), "0:null 101:400x600@2"],
      ["JPEG with a JFIF and an EXIF", PictureBytes.jpeg(PictureBytes.jfif(1, 72), exif), "0:null 119:400x600@2"],
      ["WebP lossy", PictureBytes.riff(PictureBytes.lossy(600, 400)), "0:null 30:600x400"],
      ["WebP lossless", PictureBytes.riff(PictureBytes.lossless(600, 400)), "0:null 30:600x400"],
      ["WebP extended", PictureBytes.webp(PictureBytes.lossy(600, 400)), "0:null 30:600x400"],
      ["WebP with an EXIF", PictureBytes.webp(PictureBytes.lossy(600, 400), PictureBytes.riffChunk("EXIF", good)), "0:null 30:600x400 130:600x400@2"],
      ["WebP with an EXIF of an odd length", PictureBytes.webp(PictureBytes.lossy(600, 400), PictureBytes.riffChunk("EXIF", odd)), "0:null 30:600x400 132:600x400@2"]
    ];
    const changesOf = (picture: Buffer, read: (cut: Buffer) => ImageHeader | null): string => {
      const answers = Array.from({ length: picture.length + 1 }, (_, length) => ImageSizeReaderTests.describe(read(picture.subarray(0, length))));
      return answers.flatMap((t, i) => t === answers[i - 1] ? [] : [`${i}:${t}`]).join(" ");
    };

    for (const [name, picture, expected] of pictures) {
      Assert.areEqual(`${name} ${expected}`, `${name} ${changesOf(picture, cut => {
        writeFileSync(path, cut);
        return ImageSizeReader.readFile(path);
      })}`);
      Assert.areEqual(`${name} ${expected}`, `${name} ${changesOf(picture, cut => ImageHeaderReader.readBase64(cut.toString("base64")))}`);
    }
  }

  @TestMethod
  public looksAtABoundedNumberOfBytesWhateverThePictureClaims(): void {
    const filler = (length: number): Buffer => PictureBytes.exifSegment(true, Array.from({ length }, () => [0x0110, 1]));
    const pictures = [
      PictureBytes.png(...Array.from({ length: 5000 }, () => PictureBytes.chunk("tEXt", Buffer.alloc(0)))),
      Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(1024 * 1024, 0xff)]),
      PictureBytes.webp(...Array.from({ length: 5000 }, () => PictureBytes.riffChunk("ANMF", Buffer.alloc(0)))),
      PictureBytes.jpeg(PictureBytes.exifSegment(true, Array.from({ length: 3000 }, () => [0x0110, 1]))),
      PictureBytes.jpeg(...Array.from({ length: 200 }, () => filler(100))),
      PictureBytes.webp(...Array.from({ length: 200 }, () => PictureBytes.riffChunk("EXIF", PictureBytes.tiff(true, Array.from({ length: 100 }, () => [0x0110, 1])))))
    ];

    for (const picture of pictures) {
      let total = 0;
      let farthest = 0;
      const header = ImageHeaderReader.read((offset, length) => {
        total += length;
        farthest = Math.max(farthest, offset);
        return picture.subarray(offset, offset + length);
      });
      Assert.isNull(header?.density ?? null);
      Assert.isTrue(total < 12_288, `${total} bytes`);
      Assert.isTrue(farthest <= 0xffffffff, `offset ${farthest}`);
    }
  }

  @TestMethod
  public asksForNothingPastTheEndOfAWebpWithoutExifAndOnceAtMostPastACutPng(): void {
    const missesOf = (picture: Buffer): number => {
      let misses = 0;
      ImageHeaderReader.read((offset, length) => {
        misses += offset + length > picture.length ? 1 : 0;
        return picture.subarray(offset, offset + length);
      });
      return misses;
    };

    Assert.areEqual(0, missesOf(PictureBytes.webp(PictureBytes.lossy(600, 400))));
    Assert.areEqual(1, missesOf(PictureBytes.png(PictureBytes.chunk("tEXt", Buffer.alloc(8)))));
  }

  @TestMethod
  public readsNoHeaderFromInlineDataThatIsntBase64(): void {
    Assert.isNull(ImageHeaderReader.readBase64("%%%%"));
    Assert.isNull(ImageHeaderReader.readBase64(String.empty));
  }

  @TestMethod
  public namesAnImagesKindFromItsBytesWhateverItsName(): void {
    const images = [PictureBytes.png(), PictureBytes.gif("GIF89a", 2, 3), PictureBytes.webp(), PictureBytes.jpeg(), PictureBytes.pngOf(0, 3), Buffer.alloc(0)];

    Assert.areEqual("image/png,image/gif,image/webp,image/jpeg,null,null", images.map(t => String(ImageSizeReader.mediaTypeOf(t))).join(","));
  }

  @TestMethod
  public namesAnSvgFromItsRootElementAfterItsPrologue(): void {
    const prologue = "\uFEFF<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!-- drawn - by hand -->\n"
      + "<!DOCTYPE svg PUBLIC \"-//W3C//DTD SVG 1.1//EN\" \"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd\" [ <!ENTITY a \"b\"> ]>\n";
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"/>";
    const svgs = [svg, "<svg>", `${prologue}<svg\nviewBox="0 0 2 1">`, `<!---->${" ".repeat(64 * 1024)}<svg/>`,
      "<svgs/>", "<html><svg/></html>", "text <svg/>", "<!-- open <svg/>", "<!-- a -- b --><svg/>", "<?xml version=\"1.0\"><svg/>"];

    Assert.areEqual("image/svg+xml,image/svg+xml,image/svg+xml,null,null,null,null,null,null,null",
      svgs.map(t => String(ImageSizeReader.mediaTypeOf(Buffer.from(t, "utf8")))).join(","));
    Assert.isNull(ImageSizeReader.readBuffer(Buffer.from(svg, "utf8")));
  }

  @TestMethod
  public readsAFilesHeaderInChunksWithoutItsPixelsAndANamedPipeWithoutWaiting(): void {
    using directory = new TemporaryDataDirectory();
    const far = join(directory.path, "far.jpg");
    writeFileSync(far, Buffer.concat([PictureBytes.jpeg(PictureBytes.segment(0xe2, Buffer.alloc(65533)), PictureBytes.segment(0xe2, Buffer.alloc(65533))),
      Buffer.alloc(1024 * 1024)]));
    const filled = join(directory.path, "filled.jpg");
    writeFileSync(filled, Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(1024 * 1024, 0xff)]));
    let reads = 0;
    const original = fs.readSync;
    const read = mock.method(fs, "readSync", (...args: Parameters<typeof original>): number => {
      reads++;
      return original(...args);
    });
    syncBuiltinESMExports();
    const counts: number[] = [];
    try {
      Assert.areEqual("600x400", ImageSizeReaderTests.describe(ImageSizeReader.readFile(far)));
      counts.push(reads);
      reads = 0;
      Assert.isNull(ImageSizeReader.readFile(filled));
      counts.push(reads);
    }
    finally {
      read.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.isTrue(counts.every(t => t < 12), `${counts.join(" and ")} reads`);
    Assert.isNull(ImageSizeReader.readFile(devNull));
    Assert.throws(() => ImageSizeReader.readFile(join(directory.path, "gone.png")), Error);
    if (process.platform !== "win32") {
      const pipe = join(directory.path, "pipe.png");
      execFileSync("mkfifo", [pipe]);
      Assert.isNull(ImageSizeReader.readFile(pipe));
    }
  }

  private static plainCases(): readonly (readonly [string, Buffer, string])[] {
    const physical = PictureBytes.physical(5669);
    const start = Buffer.from([0xff, 0xd8]);
    const xmp = PictureBytes.segment(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1"));
    const claiming = (picture: Buffer, offset: number, length: number): Buffer => {
      const data = Buffer.from(picture);
      data.writeUInt32LE(length, offset);
      return data;
    };
    return [
      ["PNG", PictureBytes.png(), "600x400"],
      ["PNG taller than wide", PictureBytes.pngOf(400, 600, physical), "400x600@2"],
      ["PNG header of a wrong length", PictureBytes.png(physical).fill(12, 11, 12), "null"],
      ["PNG header of another name", PictureBytes.png(physical).fill("x", 15, 16, "latin1"), "null"],
      ["PNG signature with a wrong byte", PictureBytes.png(physical).fill(0x88, 0, 1), "null"],
      ["PNG zero width", PictureBytes.pngOf(0, 400, physical), "null"],
      ["PNG zero height", PictureBytes.pngOf(600, 0, physical), "null"],
      ["PNG chunk longer than the file", PictureBytes.png(PictureBytes.chunk("tEXt", Buffer.alloc(0), 0xffffffff), physical), "600x400"],
      ["GIF of 1989", PictureBytes.gif("GIF89a", 32, 16), "32x16"],
      ["GIF of 1987", PictureBytes.gif("GIF87a", 7, 9), "7x9"],
      ["GIF of another year", PictureBytes.gif("GIF90a", 32, 16), "null"],
      ["GIF zero width", PictureBytes.gif("GIF89a", 0, 16), "null"],
      ["GIF zero height", PictureBytes.gif("GIF89a", 32, 0), "null"],
      ["WebP lossy", PictureBytes.riff(PictureBytes.lossy(800 + 0x4000, 600)), "800x600"],
      ["WebP lossy zero width", PictureBytes.riff(PictureBytes.lossy(0, 600)), "null"],
      ["WebP lossy without its start code", PictureBytes.riff(PictureBytes.riffChunk("VP8 ", Buffer.alloc(14))), "null"],
      ["WebP lossy of a short chunk", PictureBytes.riff(PictureBytes.riffChunk("VP8 ", Buffer.from("0000009d012a2003", "hex")), PictureBytes.lossy(1, 1)), "null"],
      ["WebP lossless", PictureBytes.riff(PictureBytes.lossless(300, 16_000)), "300x16000"],
      ["WebP lossless without its signature", PictureBytes.riff(PictureBytes.riffChunk("VP8L", Buffer.alloc(10))), "null"],
      ["WebP extended", PictureBytes.webp(PictureBytes.lossy(600, 400)), "600x400"],
      ["WebP extended of a wrong length", claiming(PictureBytes.webp(PictureBytes.lossy(600, 400)), 16, 9), "null"],
      ["WebP chunk longer than the picture", claiming(PictureBytes.riff(PictureBytes.lossy(600, 400)), 16, 400), "null"],
      ["WebP shorter than its header", claiming(PictureBytes.webp(PictureBytes.lossy(600, 400)), 4, 12), "null"],
      ["WebP of an unknown chunk", PictureBytes.riff(PictureBytes.riffChunk("VP8Q", Buffer.alloc(10))), "null"],
      ["RIFF of another kind", Buffer.concat([Buffer.from("RIFF\x40\0\0\0WAVEfmt ", "latin1"), Buffer.alloc(60)]), "null"],
      ["JPEG", PictureBytes.jpeg(), "600x400"],
      ["JPEG after fill bytes, a bare marker and an XMP block", PictureBytes.jpeg(Buffer.from([0xff, 0xff, 0xd0]), xmp), "600x400"],
      ["JPEG after each bare marker", PictureBytes.jpeg(Buffer.from([1, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7].flatMap(t => [0xff, t]))), "600x400"],
      ["JPEG with a second start marker", PictureBytes.jpeg(start), "null"],
      ["JPEG with a second start marker after a block", PictureBytes.jpeg(xmp, start), "null"],
      ["JPEG with a reserved marker", PictureBytes.jpeg(Buffer.from([0xff, 0x02])), "null"],
      ["JPEG frame of no components", Buffer.concat([start, PictureBytes.frameOf(600, 400, 0)]), "null"],
      ["JPEG frame of one component", Buffer.concat([start, PictureBytes.frameOf(600, 400, 1)]), "600x400"],
      ["JPEG segment shorter than its length", Buffer.concat([start, Buffer.from([0xff, 0xe2, 0, 1]), PictureBytes.frame()]), "null"],
      ["JPEG segment longer than the file", Buffer.concat([start, Buffer.from([0xff, 0xe2, 0xff, 0xff]), PictureBytes.frame()]), "null"],
      ["JPEG frame with only its length", Buffer.concat([start, Buffer.from([0xff, 0xc2, 0, 2, 8, 1, 0x90, 2, 0x58, 3])]), "null"],
      ["JPEG frame without all its components", Buffer.concat([start, PictureBytes.frameOf(600, 400, 3, 12)]), "null"],
      ["JPEG zero width", Buffer.concat([start, PictureBytes.frameOf(0, 400)]), "null"],
      ["JPEG zero height", Buffer.concat([start, PictureBytes.frameOf(600, 0)]), "null"],
      ["JPEG without a frame", Buffer.concat([start, PictureBytes.jfif(1, 144)]), "null"],
      ["JPEG frame after its scan", Buffer.concat([start, PictureBytes.segment(0xda, Buffer.alloc(4)), PictureBytes.frame()]), "null"],
      ["JPEG frame after its end", Buffer.concat([start, Buffer.from([0xff, 0xd9]), PictureBytes.frame()]), "null"],
      ["JPEG with bytes that are no marker", Buffer.concat([start, Buffer.from([0x00, 0xc0, 0x00, 0x11]), PictureBytes.frame()]), "null"],
      ["BMP", Buffer.concat([Buffer.from("BM", "latin1"), Buffer.alloc(60, 1)]), "null"],
      ["text", Buffer.from("not an image at all, just text", "latin1"), "null"],
      ["nothing", Buffer.alloc(0), "null"]
    ];
  }

  private static densityCases(): readonly (readonly [string, Buffer, string])[] {
    const perMeter = (perInch: number): number => Math.round(perInch / 0.0254);
    const physical = PictureBytes.physical(5669);
    const jfif = PictureBytes.jfif(1, 144);
    const text = PictureBytes.chunk("tEXt", Buffer.alloc(1));
    const densities = [[0, ""], [71, ""], [72, "@1"], [96, "@1"], [100, "@1"], [108, "@1.5"], [144, "@2"], [288, "@4"], [289, ""], [300, ""]] as const;
    const fractions = [[71.9, ""], [72.1, "@1"], [99.9, "@1"], [100.1, "@1.39"], [287.9, "@4"], [288.1, ""], [288.4, ""]] as const;
    const meters = [[2834, ""], [2835, "@1"], [3937, "@1"], [3938, "@1.39"], [11_339, "@4"], [11_340, ""]] as const;
    const centimeters = [[27, ""], [28, "@1"], [39, "@1"], [40, "@1.41"], [113, "@3.99"], [114, ""]] as const;
    const centimeterFractions = [[28.3, ""], [28.4, "@1"], [39.3, "@1"], [39.4, "@1.39"], [113.3, "@4"], [113.4, ""]] as const;
    const exifOf = (density: number, unit: number): readonly Buffer[] => [PictureBytes.jpeg(PictureBytes.exifSegment(true, PictureBytes.resolution(density, unit))),
      PictureBytes.webp(PictureBytes.riffChunk("EXIF", PictureBytes.tiff(true, PictureBytes.resolution(density, unit))))];
    const pairs = [[100, 101], [101, 100], [288, 289], [289, 288], [144, 72], [0, 144], [144, 0]] as const;
    return [
      ...densities.flatMap(([density, shown]) => [
        [`PNG of ${density}`, PictureBytes.png(PictureBytes.physical(perMeter(density))), `600x400${shown}`],
        [`JFIF of ${density}`, PictureBytes.jpeg(PictureBytes.jfif(1, density)), `600x400${shown}`],
        [`EXIF of ${density}`, PictureBytes.jpeg(PictureBytes.exifSegment(true, PictureBytes.resolution(density))), `600x400${shown}`],
        [`WebP of ${density}`, PictureBytes.webp(PictureBytes.riffChunk("EXIF", PictureBytes.tiff(true, PictureBytes.resolution(density)))), `600x400${shown}`]
      ] as const),
      ...fractions.flatMap(([density, shown]) => exifOf(density, 2).map((t, i) => [`${["EXIF", "WebP"][i]} of ${density} per inch`, t, `600x400${shown}`] as const)),
      ...centimeterFractions.flatMap(([density, shown]) =>
        exifOf(density, 3).map((t, i) => [`${["EXIF", "WebP"][i]} of ${density} per centimeter`, t, `600x400${shown}`] as const)),
      ...meters.map(([density, shown]) => [`PNG of ${density} per meter`, PictureBytes.png(PictureBytes.physical(density)), `600x400${shown}`] as const),
      ...centimeters.map(([density, shown]) => [`JFIF of ${density} per centimeter`, PictureBytes.jpeg(PictureBytes.jfif(2, density)), `600x400${shown}`] as const),
      ...pairs.flatMap(([horizontal, vertical]) => {
        const name = `of ${horizontal} by ${vertical}`;
        const entries = [[PictureBytes.HORIZONTAL, horizontal], [PictureBytes.VERTICAL, vertical]];
        return [
          [`PNG ${name}`, PictureBytes.png(PictureBytes.physical(perMeter(horizontal), perMeter(vertical))), "600x400"],
          [`JFIF ${name}`, PictureBytes.jpeg(PictureBytes.jfif(1, horizontal, vertical)), "600x400"],
          [`EXIF ${name}`, PictureBytes.jpeg(PictureBytes.exifSegment(true, entries)), "600x400"],
          [`WebP ${name}`, PictureBytes.webp(PictureBytes.riffChunk("EXIF", PictureBytes.tiff(true, entries))), "600x400"]
        ] as const;
      }),
      ["PNG density after a long profile", PictureBytes.png(PictureBytes.chunk("iCCP", Buffer.alloc(70_000)), physical), "600x400@2"],
      ["PNG density too high to be one", PictureBytes.png(PictureBytes.physical(0xffffffff)), "600x400"],
      ["PNG density of no unit", PictureBytes.png(PictureBytes.physical(5669, 5669, 0)), "600x400"],
      ["PNG density of a wrong unit", PictureBytes.png(PictureBytes.physical(5669, 5669, 2)), "600x400"],
      ["PNG density of a short length", PictureBytes.png(PictureBytes.chunk("pHYs", Buffer.alloc(8))), "600x400"],
      ["PNG density of a long length", PictureBytes.png(PictureBytes.chunk("pHYs", Buffer.alloc(10, 1))), "600x400"],
      ["PNG density after its data", PictureBytes.png(PictureBytes.chunk("IDAT", Buffer.alloc(4)), physical), "600x400"],
      ["PNG density after its end", PictureBytes.png(PictureBytes.chunk("IEND", Buffer.alloc(0)), physical), "600x400"],
      ["PNG density after 300 chunks", PictureBytes.png(...Array.from({ length: 300 }, () => text), physical), "600x400"],
      ["JFIF in centimeters", PictureBytes.jpeg(PictureBytes.jfif(2, 57)), "600x400@2.01"],
      ["JFIF of no unit", PictureBytes.jpeg(PictureBytes.jfif(0, 144)), "600x400"],
      ["JFIF of a wrong unit", PictureBytes.jpeg(PictureBytes.jfif(3, 144)), "600x400"],
      ["JFIF shorter than its fields", PictureBytes.jpeg(PictureBytes.jfif(1, 144, 144, 13)), "600x400"],
      ["JFIF of another name", PictureBytes.jpeg(PictureBytes.segment(0xe0, Buffer.from("JFXX\0\x01\x02\x01\0\x90\0\x90\0\0", "latin1"))), "600x400"],
      ["JFIF after the frame", Buffer.concat([PictureBytes.jpeg(), jfif]), "600x400"],
      ["JFIF repeated", PictureBytes.jpeg(PictureBytes.jfif(0, 144), jfif, PictureBytes.jfif(1, 72)), "600x400@2"],
      ["JFIF and an EXIF", PictureBytes.jpeg(PictureBytes.jfif(1, 72), PictureBytes.exifSegment(true, PictureBytes.resolution(144))), "600x400@2"],
      ["JFIF and an EXIF without a density", PictureBytes.jpeg(jfif, PictureBytes.exifSegment(true, PictureBytes.resolution(0))), "600x400@2"]
    ];
  }

  private static exifCases(): readonly (readonly [string, Buffer, string])[] {
    const { HORIZONTAL, VERTICAL, UNIT, ORIENTATION } = PictureBytes;
    const dense = PictureBytes.resolution(144);
    const turned = [ORIENTATION, 6] as const;
    const filler = Array.from({ length: 128 }, () => [0x0110, 1]);
    const block = (entries: readonly (readonly number[])[], little: boolean = true): Buffer => PictureBytes.tiff(little, entries);
    const named = (data: Buffer): Buffer => Buffer.concat([Buffer.from("Exif\0\0", "latin1"), data]);
    const xmp = Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>", "latin1");
    const pixels = PictureBytes.lossy(600, 400);
    const pngOf = (...blocks: Buffer[]): Buffer => PictureBytes.png(PictureBytes.physical(5669), ...blocks.map(t => PictureBytes.chunk("eXIf", t)));
    const jpegOf = (...blocks: Buffer[]): Buffer => PictureBytes.jpeg(...blocks.map(t => PictureBytes.segment(0xe1, t === xmp ? t : named(t))));
    const webpOf = (...blocks: Buffer[]): Buffer => PictureBytes.webp(pixels, ...blocks.map(t => PictureBytes.riffChunk(t === xmp ? "XMP " : "EXIF", t)));
    const odd = Buffer.concat([block(dense), Buffer.alloc(1)]);
    const padless = (): Buffer => {
      const data = webpOf(odd);
      data.writeUInt32LE(data.length - 9, 4);
      return data;
    };
    const claiming = (count: number): Buffer => {
      const data = block([turned, ...dense]);
      data.writeUInt16LE(count, 8);
      return data;
    };
    const kinds = [["PNG", pngOf, "@2", "@2", true], ["JPEG", jpegOf, "@2", "", true], ["WebP", webpOf, "@2", "", false]] as const;
    return [
      ...kinds.flatMap(([kind, pictureOf, density, none, turns]) => {
        const sizeOf = (isTurned: boolean): string => isTurned && turns ? "400x600" : "600x400";
        return [
          ...[true, false].flatMap(little => [
            ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(t =>
              [`${kind} turned ${t}`, pictureOf(block([[ORIENTATION, t], ...dense], little)), `${sizeOf(t > 4 && t < 9)}${density}`] as const),
            [`${kind} turned without a density`, pictureOf(block([turned], little)), `${sizeOf(true)}${none}`],
            [`${kind} turned by a value of a wrong type`, pictureOf(block([[ORIENTATION, 6, 4], ...dense], little)), `600x400${density}`],
            [`${kind} turned by no value`, pictureOf(block([[ORIENTATION, 6, 3, 0], ...dense], little)), `600x400${density}`],
            [`${kind} turned by two values`, pictureOf(block([[ORIENTATION, 6, 3, 2], ...dense], little)), `600x400${density}`],
            [`${kind} axis of a wrong type`, pictureOf(block([turned, [HORIZONTAL, 144, 4], [VERTICAL, 144]], little)), `${sizeOf(true)}${none}`],
            [`${kind} axis of no value`, pictureOf(block([turned, [HORIZONTAL, 144], [VERTICAL, 144, 5, 0]], little)), `${sizeOf(true)}${none}`],
            [`${kind} axis of two values`, pictureOf(block([turned, [HORIZONTAL, 144, 5, 2], [VERTICAL, 144]], little)), `${sizeOf(true)}${none}`],
            [`${kind} without an axis`, pictureOf(block([turned, [HORIZONTAL, 144]], little)), `${sizeOf(true)}${none}`],
            [`${kind} unit of a wrong type`, pictureOf(block([turned, ...dense, [UNIT, 2, 4]], little)), `${sizeOf(true)}${none}`],
            [`${kind} unit of two values`, pictureOf(block([turned, ...dense, [UNIT, 2, 3, 2]], little)), `${sizeOf(true)}${none}`]
          ] as const),
          [`${kind} directory of more entries than fit`, pictureOf(claiming(40)), `${sizeOf(true)}${none}`],
          [`${kind} directory past its block`, pictureOf(Buffer.from("II*\0\xff\xff\xff\xff", "latin1")), `600x400${none}`],
          [`${kind} block of no byte order`, pictureOf(Buffer.concat([Buffer.from("IM*\0", "latin1"), block([turned]).subarray(4)])), `600x400${none}`],
          [`${kind} with data after its end`, Buffer.concat([pictureOf(block([turned, ...dense])), Buffer.alloc(40, 1)]), `${sizeOf(true)}${density}`],
          [`${kind} block beyond 128 entries`, pictureOf(block([...filler, ...dense, turned])), `600x400${none}`],
          [`${kind} blocks, only the first turned`, pictureOf(block([turned, ...dense]), block([[ORIENTATION, 1]])), `${sizeOf(true)}${density}`],
          [`${kind} blocks, only the second turned`, pictureOf(block(dense), block([turned])), `600x400${density}`],
          [`${kind} blocks, the first of no byte order`, pictureOf(Buffer.alloc(20), block([turned, ...dense])), `600x400${density}`]
        ] as const;
      }),
      ...([["JPEG", jpegOf], ["WebP", webpOf]] as const).flatMap(([kind, pictureOf]) => {
        const size = kind === "JPEG" ? "400x600" : "600x400";
        return [
          [`${kind} with an XMP block before its EXIF`, pictureOf(xmp, block([turned, ...dense])), `${size}@2`],
          [`${kind} with an XMP block after its EXIF`, pictureOf(block([turned, ...dense]), xmp), `${size}@2`],
          [`${kind} blocks, the first density`, pictureOf(block(dense), block(PictureBytes.resolution(72))), "600x400@2"],
          [`${kind} blocks, the second density`, pictureOf(block([[HORIZONTAL, 144]]), block(dense)), "600x400@2"],
          [`${kind} blocks beyond 128 entries`, pictureOf(block(filler), block(dense)), "600x400"],
          [`${kind} blocks of 128 entries`, pictureOf(block(filler.slice(2)), block(dense)), "600x400@2"]
        ] as const;
      }),
      ["EXIF in inches", PictureBytes.jpeg(PictureBytes.exifSegment(false, PictureBytes.resolution(144, 2))), "600x400@2"],
      ["EXIF in centimeters", PictureBytes.jpeg(PictureBytes.exifSegment(false, PictureBytes.resolution(57, 3))), "600x400@2.01"],
      ["EXIF of no unit", jpegOf(block(PictureBytes.resolution(144, 1))), "600x400"],
      ["EXIF without its name", PictureBytes.jpeg(PictureBytes.segment(0xe1, block([turned, ...dense]))), "600x400"],
      ["PNG turned after its pixels", PictureBytes.png(PictureBytes.chunk("IDAT", Buffer.alloc(4)), PictureBytes.chunk("eXIf", block([turned]))), "600x400"],
      ["WebP EXIF with a JPEG's name", webpOf(named(block(dense))), "600x400@2"],
      ["WebP EXIF of an odd length with its pad", webpOf(odd), "600x400@2"],
      ["WebP EXIF of an odd length with its pad past the end", padless(), "600x400"],
      ["WebP EXIF of an odd length without its pad", padless().subarray(0, -1), "600x400"],
      ["WebP EXIF after the end", Buffer.concat([webpOf(), PictureBytes.riffChunk("EXIF", block(dense))]), "600x400"]
    ];
  }

  private static describe(header: ImageHeader | null): string {
    return Object.isNull(header) ? "null" : `${header.width}x${header.height}${Object.isNull(header.density) ? "" : `@${header.density}`}`;
  }
}
