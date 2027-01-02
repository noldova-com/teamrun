/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { VoiceResources } from "./voice-resources.js";

export class VoiceLines {
  private readonly onLine: (line: string) => void;
  private readonly onTooLong: () => void;
  private pieces: Buffer[] = [];
  private length: number = 0;
  private isTooLong: boolean = false;

  public constructor(onLine: (line: string) => void, onTooLong: () => void) {
    this.onLine = onLine;
    this.onTooLong = onTooLong;
  }

  public add(chunk: Buffer): void {
    for (let start = 0; start < chunk.length && !this.isTooLong;) {
      const end = chunk.indexOf(VoiceResources.lineEnd, start);
      const piece = chunk.subarray(start, end < 0 ? chunk.length : end);
      this.length += piece.length;
      this.isTooLong = this.length > VoiceResources.answerMost;
      this.pieces = this.isTooLong ? [] : [...this.pieces, piece];
      start += piece.length + 1;
      if (this.isTooLong)
        this.onTooLong();
      else if (end >= 0)
        this.pass();
    }
  }

  private pass(): void {
    const line = Buffer.concat(this.pieces).toString();
    this.pieces = [];
    this.length = 0;
    this.onLine(line);
  }
}
