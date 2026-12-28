/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GapCase {
  public static readonly sizes: readonly GapCase[] = [new GapCase("900px", 13), new GapCase("360px", 13), new GapCase("900px", 18)];
  public readonly width: string;
  public readonly size: number;

  public constructor(width: string, size: number) {
    this.width = width;
    this.size = size;
  }

  public get name(): string {
    return `${this.width} and ${this.size} px`;
  }
}
