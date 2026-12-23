/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PopoverTriggerDirective } from "@noldova/ui.components.angular";

import type { ReplyStats } from "./reply-stats";

export class OpenStats {
  public readonly messageId: string;
  public readonly openedId: string;
  public readonly trigger: PopoverTriggerDirective;
  public readonly stats: ReplyStats;

  public constructor(messageId: string, openedId: string, trigger: PopoverTriggerDirective, stats: ReplyStats) {
    this.messageId = messageId;
    this.openedId = openedId;
    this.trigger = trigger;
    this.stats = stats;
  }
}
