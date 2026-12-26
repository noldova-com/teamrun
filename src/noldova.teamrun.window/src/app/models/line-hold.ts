/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LineHold {
  private readonly id: string;
  private readonly key: number | null;
  private readonly canStay: boolean;

  public readonly isShown: boolean;

  public constructor(id: string, key: number | null, isShown: boolean, canStay: boolean) {
    this.id = id;
    this.key = key;
    this.isShown = isShown;
    this.canStay = canStay;
  }

  public follows(previous: LineHold): boolean {
    return this.canStay && this.id === previous.id && this.key === previous.key;
  }
}
