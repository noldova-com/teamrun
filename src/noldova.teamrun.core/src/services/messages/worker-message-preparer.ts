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

  public constructor(threshold: number) {
    this.threshold = threshold;
  }

  public async prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage> {
    signal.throwIfAborted();
    const module = new URL(Resources.storedValuesModule, import.meta.url).href;
    const answer = Promise.withResolvers<unknown>();
    const stop = (): void => answer.reject(signal.reason);
    signal.addEventListener(Resources.abortEvent, stop);
    const worker = new Worker(Resources.storedValuesWorkerScript, { eval: true, workerData: { module, json, threshold: this.threshold } });
    worker.on(Resources.messageEvent, answer.resolve);
    worker.on(Resources.errorEvent, answer.reject);
    worker.on(Resources.exitEvent, () => answer.reject(new MessageWorkerException(Resources.workerEndedUnanswered)));
    try {
      return WorkerMessagePreparer.read(await answer.promise);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
      void worker.terminate();
    }
  }

  private static read(answer: unknown): PreparedMessage {
    const reader = JsonReader.fromValue(answer);
    return new PreparedMessage(reader.readString(Resources.jsonColumn), reader.readNullableInteger(Resources.storedLengthField),
      reader.readObjectArray(Resources.contentsField).map(t =>
        new PreparedContent(t.readString(Resources.hashColumn), t.readInteger(Resources.lengthColumn), t.readString(Resources.dataColumn))));
  }
}
