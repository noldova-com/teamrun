/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Wait } from "./wait.fixture";

export class DialogBackdrop {
  public static async goneAsync(selector: string = ".cdk-overlay-backdrop"): Promise<void> {
    const observers: MutationObserver[] = [];
    const backdrops = [...document.querySelectorAll(selector)];
    try {
      await Wait.settled(Promise.all(backdrops.map(t => DialogBackdrop.removedAsync(t, observers))), "The dialog's backdrop fading out");
    }
    finally {
      for (const observer of observers)
        observer.disconnect();
    }
  }

  private static removedAsync(backdrop: Element, observers: MutationObserver[]): Promise<void> {
    return new Promise<void>(resolve => {
      if (!backdrop.isConnected) {
        resolve();
        return;
      }
      const observer = new MutationObserver(() => {
        if (backdrop.isConnected)
          return;
        observer.disconnect();
        resolve();
      });
      observers.push(observer);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
  }
}
