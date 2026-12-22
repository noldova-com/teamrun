/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeldCall {
  private finish: (() => void) | null = null;

  public readonly promise: Promise<void> = new Promise(resolve => {
    this.finish = resolve;
  });

  public release(): void {
    this.finish?.();
  }
}
