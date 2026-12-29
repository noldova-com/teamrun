/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AnsweredFlag } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AnsweredText } from "./answered-text";

export class AnsweredHistory {
  private readonly earlier: readonly AnsweredText[];
  private readonly later: readonly AnsweredText[];

  public readonly current: AnsweredText;

  public constructor(current: AnsweredText, earlier: readonly AnsweredText[] = [], later: readonly AnsweredText[] = []) {
    this.current = current;
    this.earlier = earlier;
    this.later = later;
  }

  public answering(flags: readonly AnsweredFlag[]): AnsweredHistory {
    return new AnsweredHistory(new AnsweredText(this.current.text, flags), this.earlier, this.later);
  }

  public edited(text: string, flags: readonly AnsweredFlag[]): AnsweredHistory {
    const earlier = [...this.earlier, this.current];
    let length = 0;
    const cut = earlier.findLastIndex(t => {
      length += t.text.length;
      return length > Resources.answeredHistoryLength;
    });
    return new AnsweredHistory(new AnsweredText(text, flags), earlier.slice(cut + 1));
  }

  public undone(text: string): AnsweredHistory | null {
    const index = this.earlier.findLastIndex(t => t.text === text);
    const found = this.earlier[index];
    return Object.isUndefined(found) ? null
      : new AnsweredHistory(found, this.earlier.slice(0, index), [...this.earlier.slice(index + 1), this.current, ...this.later]);
  }

  public redone(text: string): AnsweredHistory | null {
    const index = this.later.findIndex(t => t.text === text);
    const found = this.later[index];
    return Object.isUndefined(found) ? null
      : new AnsweredHistory(found, [...this.earlier, this.current, ...this.later.slice(0, index)], this.later.slice(index + 1));
  }
}
