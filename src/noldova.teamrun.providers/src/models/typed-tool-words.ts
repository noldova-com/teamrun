/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class TypedToolWords {
  public readonly done: string;
  public readonly failed: string;
  public readonly refused: string;
  public readonly denied: string;
  public readonly reasons: ReadonlyMap<string, RegExp>;

  public constructor(done: string, failed: string, refused: string, denied: string, reasons: ReadonlyMap<string, RegExp>) {
    this.done = done;
    this.failed = failed;
    this.refused = refused;
    this.denied = denied;
    this.reasons = reasons;
  }

  public failureOf(text: string, isDenied: boolean): string {
    const reason = isDenied ? this.denied : [...this.reasons].find(([, pattern]) => pattern.test(text.trim()))?.[0];
    return Object.isUndefined(reason) ? this.failed : `${this.refused}${reason}`;
  }
}
