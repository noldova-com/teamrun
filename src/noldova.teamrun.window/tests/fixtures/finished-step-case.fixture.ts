/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

export class FinishedStepCase {
  public readonly name: string;
  public readonly isFolded: boolean;
  public readonly opens: boolean;
  public readonly status: MessageStatus;
  public readonly later: readonly MessageDetail[];

  public constructor(name: string, isFolded: boolean, opens: boolean, status: MessageStatus, later: readonly MessageDetail[] = []) {
    this.name = name;
    this.isFolded = isFolded;
    this.opens = opens;
    this.status = status;
    this.later = later;
  }
}
