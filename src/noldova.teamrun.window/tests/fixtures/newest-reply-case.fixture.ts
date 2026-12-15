/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageStatus } from "@noldova/teamrun.protocol";

export class NewestReplyCase {
  public readonly name: string;
  public readonly status: MessageStatus;

  public constructor(name: string, status: MessageStatus) {
    this.name = name;
    this.status = status;
  }
}
