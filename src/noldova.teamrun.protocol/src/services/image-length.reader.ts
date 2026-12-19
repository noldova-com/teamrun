/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ImageLengthReader {
  private static readonly FARTHEST_OFFSET: number = 0xffffffff;
  private static readonly SEGMENT_LIMIT: number = 256;
  private static readonly ENTRY_LIMIT: number = 128;
  private static readonly EMPTY: Uint8Array = new Uint8Array(0);
  private static readonly PNG_SIGNATURE: string = "\x89PNG\r\n\x1a\n";
  private static readonly PNG_HEADER: string = "IHDR";
  private static readonly PNG_DENSITY: string = "pHYs";
  private static readonly PNG_DENSITY_LENGTH: number = 9;
  private static readonly PNG_METER: number = 1;
  private static readonly PNG_DATA: string = "IDAT";
  private static readonly JPEG_START: number = 0xffd8;
  private static readonly JPEG_FILL: number = 0xffff;
  private static readonly JPEG_FIRST_SEGMENT: number = 0xffc0;
  private static readonly JPEG_RESTART: number = 0xffd0;
  private static readonly JPEG_SCAN: number = 0xffda;
  private static readonly JPEG_FRAMES: readonly number[] = [0xffc0, 0xffc1, 0xffc2, 0xffc3, 0xffc5, 0xffc6, 0xffc7, 0xffc9, 0xffca, 0xffcb, 0xffcd, 0xffce, 0xffcf];
  private static readonly JPEG_JFIF: number = 0xffe0;
  private static readonly JPEG_EXIF: number = 0xffe1;
  private static readonly JFIF_HEADER: string = "JFIF\0";
  private static readonly JFIF_INCH: number = 1;
  private static readonly JFIF_CENTIMETER: number = 2;
  private static readonly EXIF_HEADER: string = "Exif\0\0";
  private static readonly RIFF: string = "RIFF";
  private static readonly WEBP: string = "WEBP";
  private static readonly WEBP_EXTENDED: string = "VP8X";
  private static readonly WEBP_EXIF: string = "EXIF";
  private static readonly TIFF_LITTLE_ENDIAN: string = "II*\0";
  private static readonly TIFF_BIG_ENDIAN: string = "MM\0*";
  private static readonly HORIZONTAL_TAG: number = 0x011a;
  private static readonly VERTICAL_TAG: number = 0x011b;
  private static readonly UNIT_TAG: number = 0x0128;
  private static readonly EXIF_INCH: number = 2;
  private static readonly EXIF_CENTIMETER: number = 3;
  private static readonly INCHES_PER_METER: number = 0.0254;
  private static readonly INCHES_PER_CENTIMETER: number = 2.54;
  private static readonly AXIS_TOLERANCE: number = 0.01;
  private static readonly LOWEST_DENSITY: number = 71.5;
  private static readonly HIGHEST_SINGLE_DENSITY: number = 100.5;
  private static readonly HIGHEST_DENSITY: number = 288.5;
  private static readonly SINGLE_DENSITY: number = 72;

  private readonly bytes: (offset: number, length: number) => Uint8Array;

  private constructor(bytes: (offset: number, length: number) => Uint8Array) {
    this.bytes = bytes;
  }

  public static read(bytes: (offset: number, length: number) => Uint8Array): number | null {
    const reader = new ImageLengthReader(bytes);
    return reader.png() ?? reader.jpeg() ?? reader.webp();
  }

  private png(): number | null {
    if (this.text(0, 8) !== ImageLengthReader.PNG_SIGNATURE || this.text(12, 4) !== ImageLengthReader.PNG_HEADER)
      return null;
    const pixels = Math.max(this.number(16, 4), this.number(20, 4));
    let offset = 8;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const length = this.number(offset, 4);
      const kind = this.text(offset + 4, 4);
      if (kind === ImageLengthReader.PNG_DENSITY)
        return length !== ImageLengthReader.PNG_DENSITY_LENGTH || this.number(offset + 16, 1) !== ImageLengthReader.PNG_METER ? null
          : ImageLengthReader.lengthOf(pixels,
            ImageLengthReader.densityOf(this.number(offset + 8, 4), this.number(offset + 12, 4), ImageLengthReader.INCHES_PER_METER));
      if (kind === ImageLengthReader.PNG_DATA)
        return null;
      offset += 12 + length;
    }
    return null;
  }

  private jpeg(): number | null {
    if (this.number(0, 2) !== ImageLengthReader.JPEG_START)
      return null;
    let jfif: number | null = null;
    let exif: number | null = null;
    let offset = 2;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const marker = this.number(offset, 2);
      if (marker === ImageLengthReader.JPEG_FILL) {
        offset += 1;
        continue;
      }
      if (!(marker >= ImageLengthReader.JPEG_FIRST_SEGMENT) || (marker >= ImageLengthReader.JPEG_RESTART && marker <= ImageLengthReader.JPEG_SCAN))
        return null;
      if (ImageLengthReader.JPEG_FRAMES.includes(marker))
        return ImageLengthReader.lengthOf(Math.max(this.number(offset + 5, 2), this.number(offset + 7, 2)), exif ?? jfif);
      const end = offset + 2 + this.number(offset + 2, 2);
      if (marker === ImageLengthReader.JPEG_JFIF && this.text(offset + 4, 5) === ImageLengthReader.JFIF_HEADER)
        jfif = this.jfifDensityOf(offset + 11);
      else if (marker === ImageLengthReader.JPEG_EXIF && this.text(offset + 4, 6) === ImageLengthReader.EXIF_HEADER)
        exif = this.exifDensityOf(offset + 10, end);
      offset = end;
    }
    return null;
  }

  private webp(): number | null {
    if (this.text(0, 4) !== ImageLengthReader.RIFF || this.text(8, 4) !== ImageLengthReader.WEBP || this.text(12, 4) !== ImageLengthReader.WEBP_EXTENDED)
      return null;
    const pixels = 1 + Math.max(this.number(24, 3, true), this.number(27, 3, true));
    let offset = 12;
    for (let i = 0; i < ImageLengthReader.SEGMENT_LIMIT; i++) {
      const length = this.number(offset + 4, 4, true);
      const start = offset + 8;
      if (this.text(offset, 4) === ImageLengthReader.WEBP_EXIF) {
        const header = this.text(start, 6) === ImageLengthReader.EXIF_HEADER ? ImageLengthReader.EXIF_HEADER.length : 0;
        return ImageLengthReader.lengthOf(pixels, this.exifDensityOf(start + header, start + length));
      }
      offset = start + length + length % 2;
    }
    return null;
  }

  private jfifDensityOf(offset: number): number | null {
    const unit = this.number(offset, 1);
    return ImageLengthReader.densityOf(this.number(offset + 1, 2), this.number(offset + 3, 2),
      unit === ImageLengthReader.JFIF_INCH ? 1 : unit === ImageLengthReader.JFIF_CENTIMETER ? ImageLengthReader.INCHES_PER_CENTIMETER : Number.NaN);
  }

  private exifDensityOf(start: number, end: number): number | null {
    const order = this.text(start, 4);
    const little = order === ImageLengthReader.TIFF_LITTLE_ENDIAN;
    if (!little && order !== ImageLengthReader.TIFF_BIG_ENDIAN)
      return null;
    const valueOf = (offset: number, length: number): number => offset + length <= end ? this.number(offset, length, little) : Number.NaN;
    const ratioAt = (offset: number): number => valueOf(offset, 4) / valueOf(offset + 4, 4);
    const directory = start + valueOf(start + 4, 4);
    const count = Math.min(valueOf(directory, 2), ImageLengthReader.ENTRY_LIMIT);
    let horizontal = Number.NaN;
    let vertical = Number.NaN;
    let unit = ImageLengthReader.EXIF_INCH;
    for (let i = 0; i < count; i++) {
      const entry = directory + 2 + i * 12;
      const tag = valueOf(entry, 2);
      if (tag === ImageLengthReader.HORIZONTAL_TAG)
        horizontal = ratioAt(start + valueOf(entry + 8, 4));
      else if (tag === ImageLengthReader.VERTICAL_TAG)
        vertical = ratioAt(start + valueOf(entry + 8, 4));
      else if (tag === ImageLengthReader.UNIT_TAG)
        unit = valueOf(entry + 8, 2);
    }
    return ImageLengthReader.densityOf(horizontal, vertical,
      unit === ImageLengthReader.EXIF_INCH ? 1 : unit === ImageLengthReader.EXIF_CENTIMETER ? ImageLengthReader.INCHES_PER_CENTIMETER : Number.NaN);
  }

  private number(offset: number, length: number, little: boolean = false): number {
    const bytes = this.at(offset, length);
    return bytes.length < length ? Number.NaN : (little ? [...bytes].reverse() : [...bytes]).reduce((t, u) => t * 256 + u, 0);
  }

  private text(offset: number, length: number): string {
    return String.fromCharCode(...this.at(offset, length));
  }

  private at(offset: number, length: number): Uint8Array {
    return offset <= ImageLengthReader.FARTHEST_OFFSET ? this.bytes(offset, length) : ImageLengthReader.EMPTY;
  }

  private static densityOf(horizontal: number, vertical: number, inches: number): number | null {
    const density = horizontal * inches;
    if (!(Math.abs(horizontal - vertical) <= horizontal * ImageLengthReader.AXIS_TOLERANCE) || !(density >= ImageLengthReader.LOWEST_DENSITY)
      || density > ImageLengthReader.HIGHEST_DENSITY)
      return null;
    return density <= ImageLengthReader.HIGHEST_SINGLE_DENSITY ? 1 : Math.round(density / ImageLengthReader.SINGLE_DENSITY * 100) / 100;
  }

  private static lengthOf(pixels: number, density: number | null): number | null {
    return Object.isNull(density) || !(pixels > 0) ? null : pixels / density;
  }
}
