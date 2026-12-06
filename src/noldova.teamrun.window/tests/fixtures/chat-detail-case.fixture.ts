/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

export class ChatDetailCase {
  public readonly line: string;
  public readonly setting: string;
  public readonly selector: string;
  public readonly status: MessageStatus;
  public readonly note: MessageDetail;

  public constructor(line: string, setting: string, selector: string, status: MessageStatus, note: MessageDetail) {
    this.line = line;
    this.setting = setting;
    this.selector = selector;
    this.status = status;
    this.note = note;
  }
}
