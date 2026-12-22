/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMessagePreparer } from "../../interfaces/i-message-preparer.js";
import type { PreparedMessage } from "../../models/prepared-message.js";
import { Resources } from "../../resources.js";
import type { StoredValues } from "./stored-values.js";

export class MessagePreparer implements IMessagePreparer {
  private readonly stored: StoredValues;
  private readonly worker: IMessagePreparer;

  public constructor(stored: StoredValues, worker: IMessagePreparer) {
    this.stored = stored;
    this.worker = worker;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    signal.throwIfAborted();
    return Buffer.byteLength(json) > Resources.directPreparationLength ? await this.worker.prepareAsync(json, signal) : this.stored.prepare(json);
  }
}
