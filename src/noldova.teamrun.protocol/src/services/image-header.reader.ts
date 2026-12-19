/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ImageHeader } from "../models/image-header.js";
import { ImageSection } from "./image-section.js";

export class ImageHeaderReader {
  private static readonly FILE_LIMIT: number = 0xffffffff;
  private static readonly SEGMENT_LIMIT: number = 256;
  private static readonly ENTRY_LIMIT: number = 128;
  private static readonly PNG_MEDIA_TYPE: string = "image/png";
  private static readonly PNG_SIGNATURE: string = "\x89PNG\r\n\x1a\n";
  private static readonly PNG_HEADER: string = "IHDR";
  private static readonly PNG_HEADER_LENGTH: number = 13;
  private static readonly PNG_DENSITY: string = "pHYs";
  private static readonly PNG_DENSITY_LENGTH: number = 9;
  private static readonly PNG_METER: number = 1;
  private static readonly PNG_EXIF: string = "eXIf";
  private static readonly PNG_LAST_CHUNKS: readonly string[] = ["IDAT", "IEND"];
  private static readonly GIF_MEDIA_TYPE: string = "image/gif";
  private static readonly GIF_SIGNATURES: readonly string[] = ["GIF87a", "GIF89a"];
  private static readonly JPEG_MEDIA_TYPE: string = "image/jpeg";
  private static readonly JPEG_START: number = 0xffd8;
  private static readonly JPEG_FILL: number = 0xffff;
  private static readonly JPEG_FIRST_SEGMENT: number = 0xffc0;
  private static readonly JPEG_TEMPORARY: number = 0xff01;
  private static readonly JPEG_FIRST_RESTART: number = 0xffd0;
  private static readonly JPEG_STOPS: readonly number[] = [ImageHeaderReader.JPEG_START, 0xffd9, 0xffda];
  private static readonly JPEG_FRAMES: readonly number[] = [0xffc0, 0xffc1, 0xffc2, 0xffc3, 0xffc5, 0xffc6, 0xffc7, 0xffc9, 0xffca, 0xffcb, 0xffcd, 0xffce, 0xffcf];
  private static readonly JPEG_JFIF: number = 0xffe0;
  private static readonly JPEG_EXIF: number = 0xffe1;
  private static readonly JFIF_HEADER: string = "JFIF\0";
  private static readonly JFIF_LENGTH: number = 14;
  private static readonly JFIF_INCH: number = 1;
  private static readonly JFIF_CENTIMETER: number = 2;
  private static readonly EXIF_HEADER: string = "Exif\0\0";
  private static readonly WEBP_MEDIA_TYPE: string = "image/webp";
  private static readonly RIFF: string = "RIFF";
  private static readonly WEBP: string = "WEBP";
  private static readonly WEBP_LOSSY: string = "VP8 ";
  private static readonly WEBP_LOSSY_START: number = 0x2a019d;
  private static readonly WEBP_LOSSLESS: string = "VP8L";
  private static readonly WEBP_LOSSLESS_START: number = 0x2f;
  private static readonly WEBP_SIDES: number = 2 ** 14;
  private static readonly WEBP_EXTENDED: string = "VP8X";
  private static readonly WEBP_EXTENDED_LENGTH: number = 10;
  private static readonly WEBP_EXIF: string = "EXIF";
  private static readonly TIFF_LITTLE_ENDIAN: string = "II*\0";
  private static readonly TIFF_BIG_ENDIAN: string = "MM\0*";
  private static readonly TIFF_ENTRY_LENGTH: number = 12;
  private static readonly TIFF_SHORT: number = 3;
  private static readonly TIFF_RATIONAL: number = 5;
  private static readonly ORIENTATION_TAG: number = 0x0112;
  private static readonly TURNED_ORIENTATIONS: readonly number[] = [5, 6, 7, 8];
  private static readonly HORIZONTAL_TAG: number = 0x011a;
  private static readonly VERTICAL_TAG: number = 0x011b;
  private static readonly UNIT_TAG: number = 0x0128;
  private static readonly EXIF_INCH: number = 2;
  private static readonly EXIF_CENTIMETER: number = 3;
  private static readonly INCHES_PER_METER: number = 0.0254;
  private static readonly INCHES_PER_CENTIMETER: number = 2.54;
  private static readonly SINGLE_DENSITY: number = 72;
  private static readonly HIGHEST_SINGLE_DENSITY: number = 100;
  private static readonly HIGHEST_DENSITY: number = 288;

  private readonly file: ImageSection;
  private entries: number = ImageHeaderReader.ENTRY_LIMIT;
  private density: number | null = null;

  private constructor(file: ImageSection) {
    this.file = file;
  }

  public static read(bytes: (offset: number, length: number) => Uint8Array): ImageHeader | null {
    const reader = new ImageHeaderReader(new ImageSection(bytes, 0, ImageHeaderReader.FILE_LIMIT));
    return reader.png() ?? reader.gif() ?? reader.jpeg() ?? reader.webp();
  }

  public static readBase64(data: string): ImageHeader | null {
    try {
      return ImageHeaderReader.read((offset, length) => {
        const start = Math.floor(offset / 3);
        const bytes = atob(data.slice(start * 4, Math.ceil((offset + length) / 3) * 4));
        return Uint8Array.from(bytes.slice(offset - start * 3, offset - start * 3 + length), t => t.charCodeAt(0));
      });
    }
    catch {
      return null;
    }
  }

  private png(): ImageHeader | null {
    const header = this.file.section(16, ImageHeaderReader.PNG_HEADER_LENGTH);
    if (Object.isNull(header) || this.file.text(0, 8) !== ImageHeaderReader.PNG_SIGNATURE
      || this.file.number(8, 4) !== ImageHeaderReader.PNG_HEADER_LENGTH || this.file.text(12, 4) !== ImageHeaderReader.PNG_HEADER)
      return null;
    let density: number | null = null;
    let isTurned: boolean | null = null;
    let offset = 20 + ImageHeaderReader.PNG_HEADER_LENGTH;
    for (let i = 0; i < ImageHeaderReader.SEGMENT_LIMIT; i++) {
      const head = this.file.section(offset, 8);
      const kind = head?.text(4, 4) ?? String.empty;
      if (Object.isNull(head) || ImageHeaderReader.PNG_LAST_CHUNKS.includes(kind))
        break;
      const length = head.number(0, 4);
      if (kind === ImageHeaderReader.PNG_DENSITY)
        density ??= ImageHeaderReader.pngDensityOf(this.file.section(offset + 8, length + 4));
      else if (kind === ImageHeaderReader.PNG_EXIF)
        isTurned ??= this.exif(this.file.section(offset + 8, length));
      offset += 12 + length;
    }
    return ImageHeaderReader.headerOf(ImageHeaderReader.PNG_MEDIA_TYPE, header.number(0, 4), header.number(4, 4), density, isTurned);
  }

  private gif(): ImageHeader | null {
    const file = this.file.ordered(true);
    return ImageHeaderReader.GIF_SIGNATURES.includes(file.text(0, 6)) ? ImageHeaderReader.headerOf(ImageHeaderReader.GIF_MEDIA_TYPE, file.number(6, 2), file.number(8, 2)) : null;
  }

  private jpeg(): ImageHeader | null {
    if (this.file.number(0, 2) !== ImageHeaderReader.JPEG_START)
      return null;
    let jfif: number | null = null;
    let isTurned: boolean | null = null;
    let offset = 2;
    for (let i = 0; i < ImageHeaderReader.SEGMENT_LIMIT; i++) {
      const marker = this.file.number(offset, 2);
      if (marker === ImageHeaderReader.JPEG_FILL) {
        offset += 1;
        continue;
      }
      if (marker === ImageHeaderReader.JPEG_TEMPORARY || (marker >= ImageHeaderReader.JPEG_FIRST_RESTART && marker < ImageHeaderReader.JPEG_START)) {
        offset += 2;
        continue;
      }
      const length = this.file.number(offset + 2, 2);
      if (!(marker >= ImageHeaderReader.JPEG_FIRST_SEGMENT) || ImageHeaderReader.JPEG_STOPS.includes(marker) || !(length >= 2))
        return null;
      const segment = this.file.section(offset + 4, length - 2);
      if (ImageHeaderReader.JPEG_FRAMES.includes(marker))
        return Object.isNull(segment) || !(segment.number(5, 1) > 0) || segment.length !== 6 + 3 * segment.number(5, 1) ? null
          : ImageHeaderReader.headerOf(ImageHeaderReader.JPEG_MEDIA_TYPE, segment.number(3, 2), segment.number(1, 2), this.density ?? jfif, isTurned);
      if (marker === ImageHeaderReader.JPEG_JFIF)
        jfif ??= ImageHeaderReader.jfifDensityOf(segment);
      else if (marker === ImageHeaderReader.JPEG_EXIF && segment?.text(0, 6) === ImageHeaderReader.EXIF_HEADER) {
        const turns = this.exif(segment.section(6, segment.length - 6));
        isTurned ??= turns;
      }
      offset += 2 + length;
    }
    return null;
  }

  private webp(): ImageHeader | null {
    const riff = this.file.ordered(true, 8 + this.file.ordered(true).number(4, 4));
    if (riff.text(0, 4) !== ImageHeaderReader.RIFF || riff.text(8, 4) !== ImageHeaderReader.WEBP)
      return null;
    const length = riff.number(16, 4);
    const frame = riff.length - 20 >= length ? riff.section(20, Math.min(length, ImageHeaderReader.WEBP_EXTENDED_LENGTH)) : null;
    if (Object.isNull(frame))
      return null;
    switch (riff.text(12, 4)) {
      case ImageHeaderReader.WEBP_LOSSY:
        return frame.number(3, 3) !== ImageHeaderReader.WEBP_LOSSY_START ? null
          : ImageHeaderReader.headerOf(ImageHeaderReader.WEBP_MEDIA_TYPE, frame.number(6, 2) % ImageHeaderReader.WEBP_SIDES, frame.number(8, 2) % ImageHeaderReader.WEBP_SIDES);
      case ImageHeaderReader.WEBP_LOSSLESS:
        return frame.number(0, 1) !== ImageHeaderReader.WEBP_LOSSLESS_START ? null
          : ImageHeaderReader.headerOf(ImageHeaderReader.WEBP_MEDIA_TYPE, 1 + frame.number(1, 4) % ImageHeaderReader.WEBP_SIDES,
            1 + Math.floor(frame.number(1, 4) / ImageHeaderReader.WEBP_SIDES) % ImageHeaderReader.WEBP_SIDES);
      case ImageHeaderReader.WEBP_EXTENDED:
        if (length !== ImageHeaderReader.WEBP_EXTENDED_LENGTH)
          return null;
        this.webpExif(riff);
        return ImageHeaderReader.headerOf(ImageHeaderReader.WEBP_MEDIA_TYPE, 1 + frame.number(4, 3), 1 + frame.number(7, 3), this.density);
      default:
        return null;
    }
  }

  private webpExif(riff: ImageSection): void {
    let offset = 20 + ImageHeaderReader.WEBP_EXTENDED_LENGTH;
    for (let i = 0; i < ImageHeaderReader.SEGMENT_LIMIT; i++) {
      const head = riff.section(offset, 8);
      if (Object.isNull(head))
        return;
      const length = head.number(4, 4);
      const chunk = head.text(0, 4) === ImageHeaderReader.WEBP_EXIF ? riff.section(offset + 8, length + length % 2) : null;
      const header = chunk?.text(0, 6) === ImageHeaderReader.EXIF_HEADER ? 6 : 0;
      this.exif(chunk?.section(header, length - header) ?? null);
      offset += 8 + length + length % 2;
    }
  }

  private exif(block: ImageSection | null): boolean {
    const order = block?.text(0, 4);
    if (Object.isNull(block) || (order !== ImageHeaderReader.TIFF_LITTLE_ENDIAN && order !== ImageHeaderReader.TIFF_BIG_ENDIAN))
      return false;
    const tiff = block.ordered(order === ImageHeaderReader.TIFF_LITTLE_ENDIAN);
    const directory = tiff.number(4, 4);
    const count = tiff.number(directory, 2);
    if (Number.isNaN(count))
      return false;
    const looked = Math.min(count, this.entries);
    this.entries -= looked;
    const valueOf = (tag: number, type: number, length: number, missing: number = Number.NaN): number => {
      for (let i = 0, entry = directory + 2; i < looked; i++, entry += ImageHeaderReader.TIFF_ENTRY_LENGTH) {
        if (tiff.number(entry, 2) === tag)
          return tiff.number(entry + 2, 2) === type && tiff.number(entry + 4, 4) === 1 ? tiff.number(entry + 8, length) : Number.NaN;
      }
      return missing;
    };
    const ratioOf = (tag: number): number => {
      const value = valueOf(tag, ImageHeaderReader.TIFF_RATIONAL, 4);
      return tiff.number(value, 4) / tiff.number(value + 4, 4);
    };
    if (looked === count && directory + 2 + count * ImageHeaderReader.TIFF_ENTRY_LENGTH <= tiff.length)
      this.density ??= ImageHeaderReader.densityOf(ratioOf(ImageHeaderReader.HORIZONTAL_TAG), ratioOf(ImageHeaderReader.VERTICAL_TAG),
        ImageHeaderReader.inchesOf(valueOf(ImageHeaderReader.UNIT_TAG, ImageHeaderReader.TIFF_SHORT, 2, ImageHeaderReader.EXIF_INCH),
          ImageHeaderReader.EXIF_INCH, ImageHeaderReader.EXIF_CENTIMETER));
    return ImageHeaderReader.TURNED_ORIENTATIONS.includes(valueOf(ImageHeaderReader.ORIENTATION_TAG, ImageHeaderReader.TIFF_SHORT, 2));
  }

  private static headerOf(mediaType: string, width: number, height: number, density: number | null = null, isTurned: boolean | null = null): ImageHeader | null {
    if (!(width > 0 && height > 0))
      return null;
    return isTurned === true ? new ImageHeader(mediaType, height, width, density) : new ImageHeader(mediaType, width, height, density);
  }

  private static pngDensityOf(chunk: ImageSection | null): number | null {
    return Object.isNull(chunk) || chunk.length !== ImageHeaderReader.PNG_DENSITY_LENGTH + 4 || chunk.number(8, 1) !== ImageHeaderReader.PNG_METER ? null
      : ImageHeaderReader.densityOf(chunk.number(0, 4), chunk.number(4, 4), ImageHeaderReader.INCHES_PER_METER, true);
  }

  private static jfifDensityOf(segment: ImageSection | null): number | null {
    return Object.isNull(segment) || segment.length < ImageHeaderReader.JFIF_LENGTH || segment.text(0, 5) !== ImageHeaderReader.JFIF_HEADER ? null
      : ImageHeaderReader.densityOf(segment.number(8, 2), segment.number(10, 2),
        ImageHeaderReader.inchesOf(segment.number(7, 1), ImageHeaderReader.JFIF_INCH, ImageHeaderReader.JFIF_CENTIMETER), true);
  }

  private static inchesOf(unit: number, inch: number, centimeter: number): number {
    return unit === inch ? 1 : unit === centimeter ? ImageHeaderReader.INCHES_PER_CENTIMETER : Number.NaN;
  }

  private static densityOf(horizontal: number, vertical: number, inches: number, isWhole: boolean = false): number | null {
    const limitOf = (density: number): number => isWhole ? Math.round(density / inches) : density / inches;
    if (horizontal !== vertical || !(horizontal >= limitOf(ImageHeaderReader.SINGLE_DENSITY) && horizontal <= limitOf(ImageHeaderReader.HIGHEST_DENSITY)))
      return null;
    return horizontal <= limitOf(ImageHeaderReader.HIGHEST_SINGLE_DENSITY) ? 1 : Math.round(horizontal * inches / ImageHeaderReader.SINGLE_DENSITY * 100) / 100;
  }
}
