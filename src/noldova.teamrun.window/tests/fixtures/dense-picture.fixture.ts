/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class DensePicture {
  public static png(drawn: HTMLCanvasElement, perInch: number): string {
    const bytes = DensePicture.bytesOf(drawn, "image/png");
    const perMeter = DensePicture.bigEndian(Math.round(perInch / 0.0254), 4);
    const chunk = [...DensePicture.ascii("pHYs"), ...perMeter, ...perMeter, 1];
    return DensePicture.base64([...bytes.slice(0, 33), ...DensePicture.bigEndian(9, 4), ...chunk, ...DensePicture.bigEndian(DensePicture.checksumOf(chunk), 4), ...bytes.slice(33)]);
  }

  public static jpeg(drawn: HTMLCanvasElement, perInch: number): string {
    const bytes = DensePicture.bytesOf(drawn, "image/jpeg");
    bytes.splice(13, 5, 1, ...DensePicture.bigEndian(perInch, 2), ...DensePicture.bigEndian(perInch, 2));
    return DensePicture.base64(bytes);
  }

  public static exifJpeg(drawn: HTMLCanvasElement, perInch: number, orientation: number = 1): string {
    const bytes = DensePicture.bytesOf(drawn, "image/jpeg");
    const exif = [...DensePicture.ascii("Exif"), 0, 0, ...DensePicture.exifOf(perInch, drawn.width * 72 / perInch, drawn.height * 72 / perInch, orientation)];
    bytes.splice(2, 0, 0xff, 0xe1, ...DensePicture.bigEndian(exif.length + 2, 2), ...exif);
    return DensePicture.base64(bytes);
  }

  public static markedJpeg(drawn: HTMLCanvasElement, marker: number): string {
    const bytes = DensePicture.bytesOf(drawn, "image/jpeg");
    bytes.splice(2, 0, 0xff, marker);
    return DensePicture.base64(bytes);
  }

  public static emptyFrameJpeg(drawn: HTMLCanvasElement): string {
    const bytes = DensePicture.bytesOf(drawn, "image/jpeg");
    const frame = bytes.findIndex((t, i) => t === 0xff && bytes[i + 1] === 0xc0);
    bytes.splice(frame + 9, 1 + 3 * (bytes[frame + 9] ?? 0), 0);
    bytes.splice(frame + 2, 2, 0, 8);
    return DensePicture.base64(bytes);
  }

  public static withXmp(exifJpeg: string): string {
    const bytes = [...atob(exifJpeg)].map(t => t.charCodeAt(0));
    const xmp = [...DensePicture.ascii("http://ns.adobe.com/xap/1.0/"), 0, ...DensePicture.ascii("<x:xmpmeta xmlns:x=\"adobe:ns:meta/\"/>")];
    const end = 4 + ((bytes[4] ?? 0) << 8 | (bytes[5] ?? 0));
    bytes.splice(end, 0, 0xff, 0xe1, ...DensePicture.bigEndian(xmp.length + 2, 2), ...xmp);
    return DensePicture.base64(bytes);
  }

  public static turnedPng(drawn: HTMLCanvasElement, orientation: number): string {
    const bytes = DensePicture.bytesOf(drawn, "image/png");
    const exif = DensePicture.exifOf(72, drawn.width, drawn.height, orientation);
    const chunk = [...DensePicture.ascii("eXIf"), ...exif];
    return DensePicture.base64([...bytes.slice(0, 33), ...DensePicture.bigEndian(exif.length, 4), ...chunk, ...DensePicture.bigEndian(DensePicture.checksumOf(chunk), 4),
      ...bytes.slice(33)]);
  }

  public static webp(drawn: HTMLCanvasElement, perInch: number, orientation: number = 1): string {
    const bytes = DensePicture.bytesOf(drawn, "image/webp");
    const exif = DensePicture.exifOf(perInch, drawn.width * 72 / perInch, drawn.height * 72 / perInch, orientation);
    const isExtended = String.fromCharCode(...bytes.slice(12, 16)) === "VP8X";
    const flags = 0x08 | (isExtended ? bytes[20] ?? 0 : 0);
    const chunks = [...DensePicture.ascii("WEBPVP8X"), ...DensePicture.littleEndian(10, 4), flags, 0, 0, 0, ...DensePicture.littleEndian(drawn.width - 1, 3),
      ...DensePicture.littleEndian(drawn.height - 1, 3), ...bytes.slice(isExtended ? 30 : 12), ...DensePicture.ascii("EXIF"),
      ...DensePicture.littleEndian(exif.length, 4), ...exif];
    return DensePicture.base64([...DensePicture.ascii("RIFF"), ...DensePicture.littleEndian(chunks.length, 4), ...chunks]);
  }

  public static canvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = Required.of(canvas.getContext("2d"));
    pen.fillStyle = "#3b6fd4";
    pen.fillRect(0, 0, width, height);
    return canvas;
  }

  private static exifOf(perInch: number, width: number, height: number, orientation: number): number[] {
    const entry = (tag: number, kind: number, value: number): number[] =>
      [...DensePicture.littleEndian(tag, 2), ...DensePicture.littleEndian(kind, 2), ...DensePicture.littleEndian(1, 4), ...DensePicture.littleEndian(value, 4)];
    const ratio = [...DensePicture.littleEndian(perInch, 4), ...DensePicture.littleEndian(1, 4)];
    return [...DensePicture.ascii("II*"), 0, ...DensePicture.littleEndian(8, 4), 5, 0, ...entry(0x0112, 3, orientation), ...entry(0x011a, 5, 74), ...entry(0x011b, 5, 82),
      ...entry(0x0128, 3, 2), ...entry(0x8769, 4, 90), 0, 0, 0, 0, ...ratio, ...ratio, 2, 0, ...entry(0xa002, 4, width), ...entry(0xa003, 4, height), 0, 0, 0, 0];
  }

  private static bytesOf(drawn: HTMLCanvasElement, mediaType: string): number[] {
    const url = drawn.toDataURL(mediaType);
    if (!url.startsWith(`data:${mediaType};`))
      throw new Error(`The browser drew no ${mediaType}.`);
    return [...atob(url.slice(url.indexOf(",") + 1))].map(t => t.charCodeAt(0));
  }

  private static checksumOf(bytes: readonly number[]): number {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit++)
        value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
    }
    return (value ^ 0xffffffff) >>> 0;
  }

  private static base64(bytes: readonly number[]): string {
    return btoa(bytes.map(t => String.fromCharCode(t)).join(""));
  }

  private static ascii(text: string): number[] {
    return [...text].map(t => t.charCodeAt(0));
  }

  private static bigEndian(value: number, length: number): number[] {
    return DensePicture.littleEndian(value, length).reverse();
  }

  private static littleEndian(value: number, length: number): number[] {
    return Array.from({ length }, (_, i) => Math.floor(value / 256 ** i) % 256);
  }
}
