/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ImageSection {
  private static readonly EMPTY: Uint8Array = new Uint8Array(0);

  private readonly bytes: (offset: number, length: number) => Uint8Array;
  private readonly start: number;
  private readonly little: boolean;

  public readonly length: number;

  public constructor(bytes: (offset: number, length: number) => Uint8Array, start: number, length: number, little: boolean = false) {
    this.bytes = bytes;
    this.start = start;
    this.length = length;
    this.little = little;
  }

  public section(offset: number, length: number, little: boolean = this.little): ImageSection | null {
    return length > 0 && this.at(offset + length - 1, 1).length === 1 ? new ImageSection(this.bytes, this.start + offset, length, little) : null;
  }

  public ordered(little: boolean): ImageSection {
    return new ImageSection(this.bytes, this.start, this.length, little);
  }

  public number(offset: number, length: number): number {
    const bytes = this.at(offset, length);
    return bytes.length < length ? Number.NaN : (this.little ? [...bytes].reverse() : [...bytes]).reduce((t, u) => t * 256 + u, 0);
  }

  public text(offset: number, length: number): string {
    return String.fromCharCode(...this.at(offset, length));
  }

  private at(offset: number, length: number): Uint8Array {
    return offset + length <= this.length ? this.bytes(this.start + offset, length) : ImageSection.EMPTY;
  }
}
