/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class WriterAnswer {
  public readonly number: number;
  public readonly isFixed: boolean;
  public readonly text: string;

  public constructor(number: number, isFixed: boolean, text: string) {
    this.number = number;
    this.isFixed = isFixed;
    this.text = text;
  }
}
