/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { StartedFlush } from "./started-flush.js";

export class PendingSave<T> {
  public readonly result: T;
  public readonly findFlush: () => StartedFlush | undefined;

  public constructor(result: T, findFlush: () => StartedFlush | undefined) {
    this.result = result;
    this.findFlush = findFlush;
  }
}
