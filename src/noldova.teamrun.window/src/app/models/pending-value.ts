/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PendingValue<T> {
  private settle: ((value: T) => void) | null = null;

  public readonly promise: Promise<T> = new Promise(resolve => {
    this.settle = resolve;
  });

  public resolve(value: T): void {
    this.settle?.(value);
  }
}
