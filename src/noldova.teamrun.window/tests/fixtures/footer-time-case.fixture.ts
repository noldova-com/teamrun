/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FooterTimeCase {
  public readonly size: number;
  public readonly format: string;
  public readonly shown: string;

  public constructor(size: number, format: string, shown: string) {
    this.size = size;
    this.format = format;
    this.shown = shown;
  }
}
