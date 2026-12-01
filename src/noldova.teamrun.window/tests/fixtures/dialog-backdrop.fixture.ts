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
    const backdrops = [...document.querySelectorAll(selector)];
    await Wait.settled(Promise.all(backdrops.map(t => DialogBackdrop.removedAsync(t))), "The dialog's backdrop fading out");
  }

  private static removedAsync(backdrop: Element): Promise<void> {
    return new Promise<void>(resolve => {
      const observer = new MutationObserver(() => {
        if (backdrop.isConnected)
          return;
        observer.disconnect();
        resolve();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      if (!backdrop.isConnected) {
        observer.disconnect();
        resolve();
      }
    });
  }
}
