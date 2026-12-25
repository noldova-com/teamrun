/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningChat {
  public static readonly MANY: OpeningChat = new OpeningChat("many", 13_250);
  public static readonly HEAVY: OpeningChat = new OpeningChat("heavy", 1350);
  public static readonly SMALL: OpeningChat = new OpeningChat("small", 25);
  public static readonly FOLDED: OpeningChat = new OpeningChat("folded", 300);
  public static readonly ALL: readonly OpeningChat[] = [OpeningChat.MANY, OpeningChat.HEAVY, OpeningChat.SMALL, OpeningChat.FOLDED];

  public readonly name: string;
  public readonly pairs: number;

  private constructor(name: string, pairs: number) {
    this.name = name;
    this.pairs = pairs;
  }

  public get title(): string {
    return `Opening of ${this.pairs * 2} messages`;
  }

  public get first(): string {
    return `FIRST-${this.name}`;
  }

  public get newest(): string {
    return `NEWEST-${this.name}`;
  }

  public get kept(): string {
    return `KEPT-${this.name}`;
  }
}
