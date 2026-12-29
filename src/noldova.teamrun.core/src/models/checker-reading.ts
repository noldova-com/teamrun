/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { CheckerFault } from "./checker-fault.js";

export class CheckerReading {
  public readonly what: string;
  public readonly why: string;
  public readonly faults: readonly CheckerFault[];
  public readonly unsure: readonly string[];

  public constructor(what: string, why: string, faults: readonly CheckerFault[], unsure: readonly string[]) {
    this.what = what;
    this.why = why;
    this.faults = [...faults];
    this.unsure = [...unsure];
  }
}
