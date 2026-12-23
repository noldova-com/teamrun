/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import type { ITimer } from "@noldova/teamrun.core";

import type { FakePushRemotes } from "./fake-push-remotes.fixture.js";

export class StoppingTimer implements ITimer {
  private readonly remotes: FakePushRemotes;
  private readonly stop: AbortController;

  public constructor(remotes: FakePushRemotes, stop: AbortController) {
    this.remotes = remotes;
    this.stop = stop;
  }

  public now(): number {
    return 0;
  }

  public delayAsync(): Promise<void> {
    if (this.remotes.isReady)
      this.stop.abort();
    this.remotes.isReady = true;
    return Promise.resolve();
  }
}
