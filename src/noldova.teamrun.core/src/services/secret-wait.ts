/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SecretWaitStoppedException } from "../exceptions/secret-wait-stopped.exception.js";
import type { ISecretWait } from "../interfaces/i-secret-wait.js";
import { Resources } from "../resources.js";
import type { SecretWaitNotice } from "./secret-wait-notice.js";

export class SecretWait implements ISecretWait {
  private readonly signal: AbortSignal;
  private readonly notice: SecretWaitNotice | null;

  public constructor(signal: AbortSignal, notice: SecretWaitNotice | null = null) {
    this.signal = signal;
    this.notice = notice;
  }

  public watch(read: Promise<unknown>): void {
    if (Object.isNull(this.notice))
      return;
    const answered = new AbortController();
    const end = (): void => answered.abort();
    void read.then(end, end);
    void this.notice.tellAfterDelayAsync(AbortSignal.any([this.signal, answered.signal]));
  }

  public awaitAsync<T>(read: Promise<T>): Promise<T> {
    this.watch(read);
    return this.untilStoppedAsync(read);
  }

  public async untilStoppedAsync<T>(work: Promise<T>): Promise<T> {
    const stopped = Promise.withResolvers<never>();
    const stop = (): void => stopped.reject(new SecretWaitStoppedException());
    this.signal.addEventListener(Resources.abortEvent, stop, { once: true });
    if (this.signal.aborted)
      stop();
    try {
      return await Promise.race([stopped.promise, work]);
    }
    finally {
      this.signal.removeEventListener(Resources.abortEvent, stop);
    }
  }
}
