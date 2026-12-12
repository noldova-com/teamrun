/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ModeGateVerdict {
  public readonly refusal: string | null;
  public readonly stops: boolean;

  public constructor(refusal: string | null, stops: boolean) {
    this.refusal = refusal;
    this.stops = stops;
  }
}
