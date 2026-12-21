/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ReplyStats } from "./reply-stats";

export class LineStats {
  private readonly isOpen: boolean;

  public readonly stats: ReplyStats | null;

  public constructor(stats: ReplyStats | null, isOpen: boolean) {
    this.stats = stats;
    this.isOpen = isOpen;
  }

  public shownAfter(previous: ReplyStats | null): ReplyStats | null {
    return Object.isNull(this.stats) && this.isOpen ? previous : this.stats;
  }
}
