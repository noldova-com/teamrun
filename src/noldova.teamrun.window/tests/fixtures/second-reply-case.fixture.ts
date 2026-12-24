/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageStatus } from "@noldova/teamrun.protocol";

export class SecondReplyCase {
  public readonly name: string;
  public readonly status: MessageStatus;
  public readonly lastTextOnly: boolean;

  public constructor(name: string, status: MessageStatus, lastTextOnly: boolean) {
    this.name = name;
    this.status = status;
    this.lastTextOnly = lastTextOnly;
  }
}
