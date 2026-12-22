/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";

export class PullRequestTimer implements IPullRequestTimer {
  public now(): number {
    return Date.now();
  }

  public isFocused(): boolean {
    return globalThis.document.hasFocus();
  }

  public isHidden(): boolean {
    return globalThis.document.hidden;
  }

  public onShown(listener: () => void): () => void {
    return this.onVisibility(false, listener);
  }

  public onHidden(listener: () => void): () => void {
    return this.onVisibility(true, listener);
  }

  public onBack(listener: () => void): () => void {
    let checkedAt = this.now();
    const check = setInterval(() => {
      const isWoken = this.now() - checkedAt >= Resources.pullRequestWakeGap;
      checkedAt = this.now();
      if (isWoken)
        listener();
    }, Resources.pullRequestWakeCheckInterval);
    globalThis.addEventListener(Resources.onlineEvent, listener);
    return () => {
      clearInterval(check);
      globalThis.removeEventListener(Resources.onlineEvent, listener);
    };
  }

  public after(milliseconds: number, tick: () => void): () => void {
    const timer = setTimeout(tick, milliseconds);
    return () => clearTimeout(timer);
  }

  private onVisibility(isHidden: boolean, listener: () => void): () => void {
    const onChange = (): void => {
      if (this.isHidden() === isHidden)
        listener();
    };
    globalThis.document.addEventListener(Resources.visibilityChangeEvent, onChange);
    return () => globalThis.document.removeEventListener(Resources.visibilityChangeEvent, onChange);
  }
}
