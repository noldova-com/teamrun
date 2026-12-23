/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WrittenImagePlaces {
  public readonly main: string;
  public readonly extras: readonly string[];
  public readonly others: readonly string[];

  public constructor(main: string, extras: readonly string[], others: readonly string[]) {
    this.main = main;
    this.extras = extras;
    this.others = others;
  }
}
