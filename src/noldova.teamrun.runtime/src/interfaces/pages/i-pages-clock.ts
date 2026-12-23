/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IPagesClock {
  now(): number;

  delayAsync(milliseconds: number, signal: AbortSignal): Promise<void>;
}
