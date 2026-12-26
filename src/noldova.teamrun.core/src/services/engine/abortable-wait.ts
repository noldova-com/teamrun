/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { addAbortListener } from "node:events";

export class AbortableWait {
  public static async untilAsync(work: Promise<unknown>, signal: AbortSignal): Promise<void> {
    const stopped = Promise.withResolvers<void>();
    const listener = addAbortListener(signal, () => stopped.resolve());
    try {
      await Promise.race([work, stopped.promise]);
    }
    finally {
      listener[Symbol.dispose]();
    }
  }
}
