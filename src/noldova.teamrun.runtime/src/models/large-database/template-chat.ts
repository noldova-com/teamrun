/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RowRange } from "./row-range.js";

export class TemplateChat {
  public readonly interval: number;
  public readonly chatMark: string;
  public readonly pageMark: string;
  public readonly ranges: ReadonlyMap<string, RowRange>;

  public constructor(interval: number, chatMark: string, pageMark: string, ranges: ReadonlyMap<string, RowRange>) {
    this.interval = interval;
    this.chatMark = chatMark;
    this.pageMark = pageMark;
    this.ranges = ranges;
  }
}
