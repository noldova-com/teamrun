/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageStatus } from "@noldova/teamrun.protocol";

import type { TaskReplyPlace } from "./task-reply-place.fixture";

export class EarlierPageCase {
  public readonly name: string;
  public readonly isOther: boolean;
  public readonly cut: number;
  public readonly text: string;
  public readonly status: MessageStatus;
  public readonly before: TaskReplyPlace;
  public readonly after: TaskReplyPlace;

  public constructor(name: string, isOther: boolean, cut: number, text: string, status: MessageStatus, before: TaskReplyPlace, after: TaskReplyPlace) {
    this.name = name;
    this.isOther = isOther;
    this.cut = cut;
    this.text = text;
    this.status = status;
    this.before = before;
    this.after = after;
  }
}
