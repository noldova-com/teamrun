/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BackgroundCase {
  public readonly name: string;
  public readonly ends: readonly (number | null)[];
  public readonly shown: string | null;
  public readonly lasts: readonly [number, number];

  public constructor(name: string, ends: readonly (number | null)[], shown: string | null, lasts: readonly [number, number] = [1, 1]) {
    this.name = name;
    this.ends = ends;
    this.shown = shown;
    this.lasts = lasts;
  }
}
