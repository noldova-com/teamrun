/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RestoreBlock {
  public readonly refusal: string;
  public readonly reason: string;

  public constructor(refusal: string, reason: string) {
    this.refusal = refusal;
    this.reason = reason;
  }
}
