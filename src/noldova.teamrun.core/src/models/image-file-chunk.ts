/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ImageFileChunk {
  public readonly start: number;
  public readonly length: number;
  public readonly bytes: Uint8Array;

  public constructor(start: number, length: number, bytes: Uint8Array) {
    this.start = start;
    this.length = length;
    this.bytes = bytes;
  }

  public holds(offset: number, length: number): boolean {
    return offset >= this.start && offset + length <= this.start + this.length;
  }

  public read(offset: number, length: number): Uint8Array {
    return this.bytes.subarray(offset - this.start, offset - this.start + length);
  }
}
