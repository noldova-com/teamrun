/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LineClaim {
  public constructor(public readonly originId: string | null, public readonly isStartHeld: boolean) {
  }
}
