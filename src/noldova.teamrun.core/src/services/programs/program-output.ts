/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable } from "node:stream";
import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ProgramOutput {
  public static pace(stream: Readable, readyAsync: () => Promise<void> = () => Promise.resolve()): void {
    stream.on(Resources.dataEvent, () => {
      stream.pause();
      void Promise.all([setImmediate(), readyAsync()]).then(() => stream.resume());
    });
  }

  public static async readRestAsync(stream: Readable): Promise<void> {
    let isRead = true;
    const note = (): void => {
      isRead = true;
    };
    stream.on(Resources.dataEvent, note);
    stream.resume();
    try {
      await setImmediate();
      for (let pass = 0; isRead && pass < Resources.programOutputPasses && !stream.readableEnded && !stream.destroyed; pass++) {
        isRead = false;
        await setImmediate();
        stream.pause();
        stream.read();
        stream.resume();
      }
    }
    finally {
      stream.off(Resources.dataEvent, note);
    }
  }
}
