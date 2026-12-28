/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Worker } from "node:worker_threads";

import { JsonReader } from "@noldova/context.json";

import { MessageWorkerException } from "../../exceptions/message-worker.exception.js";
import type { IMessagePreparer } from "../../interfaces/i-message-preparer.js";
import { PreparedContent } from "../../models/prepared-content.js";
import { PreparedMessage } from "../../models/prepared-message.js";
import { Resources } from "../../resources.js";

export class WorkerMessagePreparer implements IMessagePreparer {
  private readonly threshold: number;
  private readonly endLimit: number;

  public constructor(threshold: number, endLimit: number = Resources.workerEndLimit) {
    this.threshold = threshold;
    this.endLimit = endLimit;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    signal.throwIfAborted();
    const module = new URL(Resources.storedValuesModule, import.meta.url).href;
    const answer = Promise.withResolvers<unknown>();
    const stop = (): void => answer.reject(signal.reason);
    const state = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
    const worker = new Worker(Resources.storedValuesWorkerScript, {
      eval: true,
      workerData: { module, json, threshold: this.threshold, state, waiting: Resources.workerWaiting, preparing: Resources.workerPreparing }
    });
    const ended = new Promise<void>(resolve => worker.once(Resources.exitEvent, () => resolve()));
    signal.addEventListener(Resources.abortEvent, stop);
    worker.on(Resources.messageEvent, answer.resolve);
    worker.on(Resources.errorEvent, answer.reject);
    worker.on(Resources.exitEvent, () => answer.reject(new MessageWorkerException(Resources.workerEndedUnanswered)));
    let prepared: PreparedMessage;
    try {
      prepared = WorkerMessagePreparer.read(await answer.promise);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
      if (Atomics.compareExchange(state, 0, Resources.workerWaiting, Resources.workerStopped) === Resources.workerWaiting)
        void worker.terminate();
      else
        await this.leaveAsync(worker, ended);
    }
    signal.throwIfAborted();
    return prepared;
  }

  private async leaveAsync(worker: Worker, ended: Promise<void>): Promise<void> {
    const late = Promise.withResolvers<void>();
    const timer = setTimeout(late.resolve, this.endLimit);
    await Promise.race([ended, late.promise]);
    clearTimeout(timer);
    worker.unref();
  }

  private static read(answer: unknown): PreparedMessage {
    const reader = JsonReader.fromValue(answer);
    return new PreparedMessage(reader.readString(Resources.jsonColumn), reader.readNullableInteger(Resources.storedLengthField),
      reader.readObjectArray(Resources.contentsField).map(t =>
        new PreparedContent(t.readString(Resources.hashColumn), t.readInteger(Resources.lengthColumn), t.readString(Resources.dataColumn))));
  }
}
