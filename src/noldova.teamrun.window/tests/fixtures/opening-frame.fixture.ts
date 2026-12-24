/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningFrame {
  public readonly paragraphs: number;
  public readonly end: number;

  public constructor(paragraphs: number, end: number) {
    this.paragraphs = paragraphs;
    this.end = end;
  }
}
