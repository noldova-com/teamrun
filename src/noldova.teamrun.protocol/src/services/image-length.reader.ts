/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ImageSection } from "./image-section.js";

export class ImageLengthReader {
  private static readonly FILE_LIMIT: number = 0xffffffff;
  private static readonly SEGMENT_LIMIT: number = 256;
  private static readonly ENTRY_LIMIT: number = 128;
  private static readonly PNG_SIGNATURE: string = "\x89PNG\r\n\x1a\n";
  private static readonly PNG_HEADER: string = "IHDR";
  private static readonly PNG_HEADER_LENGTH: number = 13;
  private static readonly PNG_DENSITY: string = "pHYs";
  private static readonly PNG_DENSITY_LENGTH: number = 9;
  private static readonly PNG_METER: number = 1;
  private static readonly PNG_LAST_CHUNKS: readonly string[] = ["IDAT", "IEND"];
  private static readonly JPEG_START: number = 0xffd8;
  private static readonly JPEG_FILL: number = 0xffff;
  private static readonly JPEG_FIRST_SEGMENT: number = 0xffc0;
  private static readonly JPEG_RESTART: number = 0xffd0;
  private static readonly JPEG_SCAN: number = 0xffda;
  private static readonly JPEG_FRAMES: readonly number[] = [0xffc0, 0xffc1, 0xffc2, 0xffc3, 0xffc5, 0xffc6, 0xffc7, 0xffc9, 0xffca, 0xffcb, 0xffcd, 0xffce, 0xffcf];
  private static readonly JPEG_JFIF: number = 0xffe0;
  private static readonly JPEG_EXIF: number = 0xffe1;
  private static readonly JFIF_HEADER: string = "JFIF\0";
  private static readonly JFIF_LENGTH: number = 14;
  private static readonly JFIF_INCH: number = 1;
  private static readonly JFIF_CENTIMETER: number = 2;
  private static readonly EXIF_HEADER: string = "Exif\0\0";
  private static readonly RIFF: string = "RIFF";
  private static readonly WEBP: string = "WEBP";
  private static readonly WEBP_EXTENDED: string = "VP8X";
  private static readonly WEBP_EXTENDED_LENGTH: number = 10;
  private static readonly WEBP_EXIF: string = "EXIF";
  private static readonly TIFF_LITTLE_ENDIAN: string = "II*\0";
  private static readonly TIFF_BIG_ENDIAN: string = "MM\0*";
  private static readonly TIFF_ENTRY_LENGTH: number = 12;
  private static readonly TIFF_SHORT: number = 3;
  private static readonly TIFF_RATIONAL: number = 5;
  private static readonly HORIZONTAL_TAG: number = 0x011a;
  private static readonly VERTICAL_TAG: number = 0x011b;
  private static readonly UNIT_TAG: number = 0x0128;
  private static readonly EXIF_INCH: number = 2;
  private static readonly EXIF_CENTIMETER: number = 3;
  private static readonly INCHES_PER_METER: number = 0.0254;
  private static readonly INCHES_PER_CENTIMETER: number = 2.54;
  private static readonly LOWEST_DENSITY: number = 71.5;
  private static readonly HIGHEST_SINGLE_DENSITY: number = 100.5;
  private static readonly HIGHEST_DENSITY: number = 288.5;
  private static readonly SINGLE_DENSITY: number = 72;

  private readonly file: ImageSection;
  private entries: number = ImageLengthReader.ENTRY_LIMIT;

  private constructor(file: ImageSection) {
    this.file = file;
  }

  public static read(bytes: (offset: number, length: number) => Uint8Array): number | null {
    const reader = new ImageLengthReader(new ImageSection(bytes, 0, ImageLengthReader.FILE_LIMIT));
    return reader.png() ?? reader.jpeg() ?? reader.webp();
  }

  private png(): number | null {
    if (this.file.text(0, 8) !== ImageLengthReader.PNG_SIGNATURE || this.file.number(8, 4) !== ImageLengthReader.PNG_HEADER_LENGTH
      || this.file.text(12, 4) !== ImageLengthReader.PNG_HEADER)
      return null;
    let offset = 20 + ImageLengthReader.PNG_HEADER_LENGTH;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const head = this.file.section(offset, 8);
      if (Object.isNull(head) || ImageLengthReader.PNG_LAST_CHUNKS.includes(head.text(4, 4)))
        return null;
      const length = head.number(0, 4);
      if (head.text(4, 4) === ImageLengthReader.PNG_DENSITY)
        return ImageLengthReader.lengthOf(this.file.number(16, 4), this.file.number(20, 4), ImageLengthReader.pngDensityOf(this.file.section(offset + 8, length + 4)));
      offset += 12 + length;
    }
    return null;
  }

  private jpeg(): number | null {
    if (this.file.number(0, 2) !== ImageLengthReader.JPEG_START)
      return null;
    let jfif: number | null = null;
    let exif: number | null = null;
    let offset = 2;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const marker = this.file.number(offset, 2);
      if (marker === ImageLengthReader.JPEG_FILL) {
        offset += 1;
        continue;
      }
      const length = this.file.number(offset + 2, 2);
      if (!(marker >= ImageLengthReader.JPEG_FIRST_SEGMENT) || (marker >= ImageLengthReader.JPEG_RESTART && marker <= ImageLengthReader.JPEG_SCAN) || !(length >= 2))
        return null;
      if (ImageLengthReader.JPEG_FRAMES.includes(marker))
        return ImageLengthReader.frameLengthOf(this.file.section(offset + 4, length - 2), exif ?? jfif);
      if (marker === ImageLengthReader.JPEG_JFIF)
        jfif ??= ImageLengthReader.jfifDensityOf(this.file.section(offset + 4, length - 2));
      else if (marker === ImageLengthReader.JPEG_EXIF && this.file.text(offset + 4, 6) === ImageLengthReader.EXIF_HEADER)
        exif ??= this.exifDensityOf(this.file.section(offset + 10, length - 8));
      offset += 2 + length;
    }
    return null;
  }

  private webp(): number | null {
    if (this.file.text(0, 4) !== ImageLengthReader.RIFF || this.file.text(8, 8) !== ImageLengthReader.WEBP + ImageLengthReader.WEBP_EXTENDED)
      return null;
    const riff = this.file.section(8, this.file.ordered(true).number(4, 4), true);
    if (Object.isNull(riff) || riff.number(8, 4) !== ImageLengthReader.WEBP_EXTENDED_LENGTH)
      return null;
    let offset = 12 + ImageLengthReader.WEBP_EXTENDED_LENGTH;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const head = riff.section(offset, 8);
      if (Object.isNull(head))
        return null;
      const length = head.number(4, 4);
      if (head.text(0, 4) === ImageLengthReader.WEBP_EXIF) {
        const header = riff.text(offset + 8, 6) === ImageLengthReader.EXIF_HEADER ? ImageLengthReader.EXIF_HEADER.length : 0;
        const density = this.exifDensityOf(riff.section(offset + 8 + header, length - header));
        if (!Object.isNull(density))
          return ImageLengthReader.lengthOf(1 + riff.number(16, 3), 1 + riff.number(19, 3), density);
      }
      offset += 8 + length + length % 2;
    }
    return null;
  }

  private exifDensityOf(block: ImageSection | null): number | null {
    if (Object.isNull(block))
      return null;
    const little = block.text(0, 4) === ImageLengthReader.TIFF_LITTLE_ENDIAN;
    if (!little && block.text(0, 4) !== ImageLengthReader.TIFF_BIG_ENDIAN)
      return null;
    const tiff = block.ordered(little);
    const directory = tiff.number(4, 4);
    const count = tiff.number(directory, 2);
    const entries = tiff.section(directory + 2, count * ImageLengthReader.TIFF_ENTRY_LENGTH);
    if (Object.isNull(entries))
      return null;
    this.entries -= count;
    if (this.entries < 0)
      return null;
    const ratioOf = (tag: number): number => {
      const value = tiff.section(ImageLengthReader.valueOf(entries, tag, ImageLengthReader.TIFF_RATIONAL, 4, Number.NaN), 8);
      return Object.isNull(value) ? Number.NaN : value.number(0, 4) / value.number(4, 4);
    };
    const unit = ImageLengthReader.valueOf(entries, ImageLengthReader.UNIT_TAG, ImageLengthReader.TIFF_SHORT, 2, ImageLengthReader.EXIF_INCH);
    return ImageLengthReader.densityOf(ratioOf(ImageLengthReader.HORIZONTAL_TAG), ratioOf(ImageLengthReader.VERTICAL_TAG),
      ImageLengthReader.inchesOf(unit, ImageLengthReader.EXIF_INCH, ImageLengthReader.EXIF_CENTIMETER));
  }

  private static valueOf(entries: ImageSection, tag: number, type: number, length: number, missing: number): number {
    for (let entry = 0; entry < entries.length; entry += ImageLengthReader.TIFF_ENTRY_LENGTH) {
      if (entries.number(entry, 2) === tag)
        return entries.number(entry + 2, 2) === type && entries.number(entry + 4, 4) === 1 ? entries.number(entry + 8, length) : Number.NaN;
    }
    return missing;
  }

  private static pngDensityOf(chunk: ImageSection | null): number | null {
    return Object.isNull(chunk) || chunk.length !== ImageLengthReader.PNG_DENSITY_LENGTH + 4 || chunk.number(8, 1) !== ImageLengthReader.PNG_METER ? null
      : ImageLengthReader.densityOf(chunk.number(0, 4), chunk.number(4, 4), ImageLengthReader.INCHES_PER_METER);
  }

  private static jfifDensityOf(segment: ImageSection | null): number | null {
    return Object.isNull(segment) || segment.length < ImageLengthReader.JFIF_LENGTH || segment.text(0, 5) !== ImageLengthReader.JFIF_HEADER ? null
      : ImageLengthReader.densityOf(segment.number(8, 2), segment.number(10, 2),
        ImageLengthReader.inchesOf(segment.number(7, 1), ImageLengthReader.JFIF_INCH, ImageLengthReader.JFIF_CENTIMETER));
  }

  private static frameLengthOf(frame: ImageSection | null, density: number | null): number | null {
    return Object.isNull(frame) || frame.length !== 6 + 3 * frame.number(5, 1) ? null : ImageLengthReader.lengthOf(frame.number(3, 2), frame.number(1, 2), density);
  }

  private static inchesOf(unit: number, inch: number, centimeter: number): number {
    return unit === inch ? 1 : unit === centimeter ? ImageLengthReader.INCHES_PER_CENTIMETER : Number.NaN;
  }

  private static densityOf(horizontal: number, vertical: number, inches: number): number | null {
    const density = horizontal * inches;
    if (horizontal !== vertical || !(density >= ImageLengthReader.LOWEST_DENSITY && density <= ImageLengthReader.HIGHEST_DENSITY))
      return null;
    return density <= ImageLengthReader.HIGHEST_SINGLE_DENSITY ? 1 : Math.round(density / ImageLengthReader.SINGLE_DENSITY * 100) / 100;
  }

  private static lengthOf(width: number, height: number, density: number | null): number | null {
    return Object.isNull(density) || width < 1 || height < 1 ? null : Math.max(width, height) / density;
  }
}
