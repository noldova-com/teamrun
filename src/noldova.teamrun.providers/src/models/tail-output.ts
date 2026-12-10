/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class TailOutput {
  private readonly byteLimit: number;
  private chunks: string[] = [];
  private sizes: number[] = [];
  private bytes: number = 0;
  private cut: boolean = false;

  public constructor(byteLimit: number) {
    ArgumentOutOfRangeException.throwIfNegative(byteLimit, Resources.byteLimitParameterName);

    this.byteLimit = byteLimit;
  }

  public get truncated(): boolean {
    return this.cut || this.bytes > this.byteLimit;
  }

  public append(text: string): void {
    if (text.length === 0)
      return;
    const size = Buffer.byteLength(text, Resources.utf8Encoding);
    this.chunks.push(text);
    this.sizes.push(size);
    this.bytes += size;
    let dropped = 0;
    for (const first of this.sizes) {
      if (dropped === this.sizes.length - 1 || this.bytes - first < this.byteLimit)
        break;
      this.bytes -= first;
      dropped++;
    }
    if (dropped === 0)
      return;
    this.chunks.splice(0, dropped);
    this.sizes.splice(0, dropped);
    this.cut = true;
  }

  public toString(): string {
    const text = this.chunks.join(String.empty);
    if (this.bytes <= this.byteLimit)
      return text;
    const kept = TailOutput.lastBytesOf(text, this.byteLimit);
    const size = Buffer.byteLength(kept, Resources.utf8Encoding);
    this.chunks = [kept];
    this.sizes = [size];
    this.bytes = size;
    this.cut = true;
    return kept;
  }

  private static lastBytesOf(text: string, limit: number): string {
    const bytes = Buffer.from(text, Resources.utf8Encoding);
    let start = bytes.length - limit;
    while (start < bytes.length && (bytes.readUInt8(start) & Resources.utf8ContinuationMask) === Resources.utf8ContinuationBits)
      start++;
    return bytes.subarray(start).toString(Resources.utf8Encoding);
  }
}
