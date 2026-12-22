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
  private readonly file: URL;
  private worker: Worker | null = null;

  public constructor(threshold: number, file: URL = new URL(Resources.storedValuesWorkerFile, import.meta.url)) {
    this.threshold = threshold;
    this.file = file;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    this.worker ??= new Worker(this.file, { workerData: this.threshold });
    try {
      const answered = once(this.worker, Resources.messageEvent, { signal });
      this.worker.postMessage(json);
      const [prepared] = await answered;
      return prepared;
    }
    catch (error) {
      this[Symbol.dispose]();
      throw error;
    }
  }

  public [Symbol.dispose](): void {
    void this.worker?.terminate();
    this.worker = null;
  }
}
