/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class HandoverTurn {
  public readonly sequence: number;
  public readonly text: string;
  public readonly cut: boolean;
  public readonly tools: boolean;
  public readonly placed: readonly number[];
  public readonly short: string | null;

  public constructor(sequence: number, text: string, cut: boolean = false, tools: boolean = false, placed: readonly number[] = [],
    short: string | null = null) {
    this.sequence = sequence;
    this.text = text;
    this.cut = cut;
    this.tools = tools;
    this.placed = placed;
    this.short = short;
  }
}
