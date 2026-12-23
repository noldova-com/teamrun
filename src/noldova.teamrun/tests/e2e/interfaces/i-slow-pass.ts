/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ISlowPass {
  start: number;
  end: number;
  steps: number;
  unfilled: number;
  jumps: string[];
  missed: readonly number[];
}
