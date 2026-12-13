/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class SpawnCancel implements EventListenerObject {
  private readonly source: AbortSignal;
  private readonly launch: AbortController = new AbortController();

  public constructor(source: AbortSignal) {
    this.source = source;
    if (source.aborted)
      this.launch.abort(source.reason);
    else
      source.addEventListener(Resources.abortEvent, this, { once: true });
  }

  public get signal(): AbortSignal {
    return this.launch.signal;
  }

  public handleEvent(): void {
    this.launch.abort(this.source.reason);
  }

  public release(): void {
    this.source.removeEventListener(Resources.abortEvent, this);
  }
}
