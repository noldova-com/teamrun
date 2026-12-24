/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpath } from "node:fs/promises";

import "@noldova/context.core";

import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";

export class RealPlaces {
  private readonly followAsync: (path: string) => Promise<string>;
  private readonly timer: ITimer;
  private last: Promise<void> = Promise.resolve();
  private isStuck: boolean = false;

  public constructor(followAsync: (path: string) => Promise<string> = realpath, timer: ITimer = new NodeTimer()) {
    this.followAsync = followAsync;
    this.timer = timer;
  }

  public async readAsync(path: string): Promise<string> {
    const { promise, resolve } = Promise.withResolvers<void>();
    const before = this.last;
    this.last = promise;
    await before;
    try {
      return this.isStuck ? path : await this.withinDeadlineAsync(path);
    }
    finally {
      resolve();
    }
  }

  private async withinDeadlineAsync(path: string): Promise<string> {
    const waited = new AbortController();
    const reading = this.followAsync(path).catch(() => path);
    const late = this.timer.delayAsync(Resources.folderCheckDeadline, waited.signal).then(() => null, () => null);
    try {
      const place = await Promise.race([reading, late]);
      if (!Object.isNull(place))
        return place;
      this.isStuck = true;
      void reading.then(() => {
        this.isStuck = false;
      });
      return path;
    }
    finally {
      waited.abort();
    }
  }
}
