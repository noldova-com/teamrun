/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message, MessageDetail } from "@noldova/teamrun.protocol";

import type { MovedMessages } from "../../models/moved-messages.js";
import { ReplyChange } from "../../models/reply-change.js";

export class ShownReply {
  private readonly changes: ReplyChange[] = [];
  private message: Message;

  public constructor(message: Message) {
    this.message = message;
  }

  public note(apply: (message: Message) => Message): ReplyChange {
    const change = new ReplyChange(apply);
    this.changes.push(change);
    return change;
  }

  public show(change: ReplyChange, isOnDisk: boolean): Message {
    change.isShown = true;
    if (isOnDisk)
      for (const earlier of this.changes.slice(0, this.changes.indexOf(change) + 1))
        earlier.isShown = true;
    const hidden = this.changes.findIndex(t => !t.isShown);
    this.message = this.changes.splice(0, hidden < 0 ? this.changes.length : hidden).reduce((message, t) => t.apply(message), this.message);
    return this.changes.filter(t => t.isShown).reduce((message, t) => t.apply(message), this.message);
  }

  public renumber(moved: MovedMessages): void {
    this.message = moved.placed(this.message);
  }

  public renew(message: Message): void {
    if (this.changes.length === 0)
      this.message = message;
  }

  public static withReplaced(message: Message, step: MessageDetail): Message {
    return message.withDetails(message.details.map(t => t.sequence === step.sequence ? step : t));
  }
}
