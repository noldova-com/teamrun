/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ISettleTarget {
  readonly scrollTop: number;
  readonly scrollHeight: number;

  querySelectorAll(selectors: string): ArrayLike<unknown>;
}
