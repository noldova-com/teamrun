/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";

export class ReplyRows {
  public readonly records: readonly DataRecord[];
  public readonly hasUnreadable: boolean;

  public constructor(records: readonly DataRecord[], hasUnreadable: boolean) {
    this.records = records;
    this.hasUnreadable = hasUnreadable;
  }
}
