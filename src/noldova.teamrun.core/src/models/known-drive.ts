/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KnownDrive {
  public readonly target: string | null;

  public constructor(target: string | null) {
    this.target = target;
  }
}
