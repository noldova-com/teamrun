/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

export class ReplyEnd {
  public readonly name: string;
  public readonly edge: string;
  public readonly details: readonly MessageDetail[];
  public readonly isText: boolean;
  public readonly status: MessageStatus;

  public constructor(name: string, edge: string, details: readonly MessageDetail[], isText: boolean = false, status: MessageStatus = MessageStatus.Completed) {
    this.name = name;
    this.edge = edge;
    this.details = details;
    this.isText = isText;
    this.status = status;
  }

  public before(steps: readonly MessageDetail[], status: MessageStatus): ReplyEnd {
    return new ReplyEnd(this.name, this.edge, [...this.details, ...steps], this.isText, status);
  }
}
