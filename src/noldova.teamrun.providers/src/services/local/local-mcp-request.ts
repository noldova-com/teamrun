/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LocalResources } from "./local-resources.js";

export class LocalMcpRequest {
  public static async runAsync<T>(signal: AbortSignal, send: (signal: AbortSignal) => Promise<T>): Promise<T> {
    signal.throwIfAborted();
    const own = new AbortController();
    const stop = (): void => own.abort(signal.reason);
    signal.addEventListener(LocalResources.abortEvent, stop, { once: true });
    try {
      return await send(own.signal);
    }
    finally {
      signal.removeEventListener(LocalResources.abortEvent, stop);
    }
  }
}
