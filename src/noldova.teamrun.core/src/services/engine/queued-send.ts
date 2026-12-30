/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";

import type { IQueuedSend } from "../../interfaces/i-queued-send.js";

export class QueuedSend implements IQueuedSend {
  private readonly giveBackAsync: (transaction: SqlTransaction) => Promise<void>;
  private readonly end: (replyIds: readonly string[]) => void;

  public readonly waitingId: string;

  public constructor(waitingId: string, giveBackAsync: (transaction: SqlTransaction) => Promise<void>, end: (replyIds: readonly string[]) => void) {
    this.waitingId = waitingId;
    this.giveBackAsync = giveBackAsync;
    this.end = end;
  }

  public returnAsync(transaction: SqlTransaction): Promise<void> {
    return this.giveBackAsync(transaction);
  }

  public endReturn(): void {
    this.end([]);
  }

  public endSend(replyIds: readonly string[]): void {
    this.end(replyIds);
  }
}
