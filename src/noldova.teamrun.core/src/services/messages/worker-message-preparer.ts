/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { Worker } from "node:worker_threads";

import type { IMessagePreparer } from "../../interfaces/i-message-preparer.js";
import type { PreparedMessage } from "../../models/prepared-message.js";
import { Resources } from "../../resources.js";

export class WorkerMessagePreparer implements IMessagePreparer {
  private readonly threshold: number;

  public constructor(threshold: number) {
    this.threshold = threshold;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    const module = new URL(Resources.storedValuesModule, import.meta.url).href;
    const worker = new Worker(Resources.storedValuesWorkerScript, { eval: true, workerData: { module, json, threshold: this.threshold } });
    try {
      const [prepared] = await once(worker, Resources.messageEvent, { signal });
      return prepared;
    }
    catch (error) {
      void worker.terminate();
      throw error;
    }
  }
}
