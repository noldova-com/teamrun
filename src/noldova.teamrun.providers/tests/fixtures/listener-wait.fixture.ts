/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ListenerWait {
  public readonly condition: () => boolean;
  public readonly resolve: () => void;

  public constructor(condition: () => boolean, resolve: () => void) {
    this.condition = condition;
    this.resolve = resolve;
  }
}
