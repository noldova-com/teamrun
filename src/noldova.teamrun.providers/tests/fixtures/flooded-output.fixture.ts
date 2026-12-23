/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Readable } from "node:stream";

export class FloodedOutput extends Readable {
  public static readonly MOST: number = 200_000;

  private readonly length: number;
  private isEnded: boolean = false;

  public pieces: number = 0;

  public constructor(length: number = 0) {
    super({ highWaterMark: 1 });

    this.length = length;
  }

  public textOf(piece: number): string {
    return `${piece} `.padEnd(this.length);
  }

  public end(): void {
    this.isEnded = true;
  }

  public override _read(): void {
    this.push(this.isEnded || this.pieces === FloodedOutput.MOST ? null : this.textOf(this.pieces++));
  }
}
