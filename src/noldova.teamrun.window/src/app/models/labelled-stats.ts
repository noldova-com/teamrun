/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReplyStats } from "./reply-stats";

export class LabelledStats {
  public readonly label: string;
  public readonly stats: ReplyStats;

  public constructor(label: string, stats: ReplyStats) {
    this.label = label;
    this.stats = stats;
  }
}
