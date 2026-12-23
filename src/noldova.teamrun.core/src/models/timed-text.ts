/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { WrittenTime } from "@noldova/teamrun.protocol";

export class TimedText {
  public readonly text: string;
  public readonly times: readonly WrittenTime[];

  public constructor(text: string, times: readonly WrittenTime[] = []) {
    this.text = text;
    this.times = times;
  }

  public static endingWith(text: string, words: string, at: string): TimedText {
    return new TimedText(text, Number.isNaN(Date.parse(at)) ? [] : [new WrittenTime(text.lastIndexOf(words), words, at)]);
  }

  public within(text: string): TimedText {
    const start = text.lastIndexOf(this.text);
    return new TimedText(text, this.times.map(t => t.movedBy(start)));
  }

  public followedBy(text: string): TimedText {
    return new TimedText(text, this.times);
  }
}
