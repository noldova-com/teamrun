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
  private readonly shorten: () => string | null;
  private shortText: string | null | undefined = undefined;

  public constructor(sequence: number, text: string, cut: boolean = false, tools: boolean = false, placed: readonly number[] = [],
    shorten: () => string | null = () => null) {
    this.sequence = sequence;
    this.text = text;
    this.cut = cut;
    this.tools = tools;
    this.placed = placed;
    this.shorten = shorten;
  }

  public get short(): string | null {
    if (Object.isUndefined(this.shortText))
      this.shortText = this.shorten();
    return this.shortText;
  }
}
