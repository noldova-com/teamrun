/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IMessagePreparer, type PreparedMessage, StoredValues } from "@noldova/teamrun.core";

export class ControlledPreparer implements IMessagePreparer {
  private readonly stored: StoredValues = new StoredValues();
  private readonly act: (count: number, signal: AbortSignal) => Promise<void>;
  private open: number = 0;
  public count: number = 0;
  public most: number = 0;
  public isDisposed: boolean = false;

  public constructor(act: (count: number, signal: AbortSignal) => Promise<void> = async () => { }) {
    this.act = act;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    this.count++;
    this.most = Math.max(this.most, ++this.open);
    try {
      await this.act(this.count, signal);
      return this.stored.prepare(json);
    }
    finally {
      this.open--;
    }
  }

  public [Symbol.dispose](): void {
    this.isDisposed = true;
  }
}
