/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class WidthRange {
  private readonly place: number;
  private readonly count: number;

  public readonly widest: number;
  public readonly narrowest: number;

  public constructor(widest: number, narrowest: number, place: number, count: number) {
    this.widest = widest;
    this.narrowest = narrowest;
    this.place = place;
    this.count = count;
  }

  public get isFirst(): boolean {
    return this.place === 0;
  }

  public get isLast(): boolean {
    return this.place === this.count - 1;
  }

  public static between(...edges: readonly number[]): readonly WidthRange[] {
    return edges.slice(1).map((narrowest, place) => new WidthRange(Required.of(edges[place]), narrowest, place, edges.length - 1));
  }
}
