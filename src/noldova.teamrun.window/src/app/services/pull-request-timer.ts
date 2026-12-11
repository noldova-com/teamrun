/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";

export class PullRequestTimer implements IPullRequestTimer {
  public now(): number {
    return Date.now();
  }

  public isFocused(): boolean {
    return globalThis.document.hasFocus();
  }

  public after(milliseconds: number, tick: () => void): () => void {
    const timer = setTimeout(tick, milliseconds);
    return () => clearTimeout(timer);
  }
}
