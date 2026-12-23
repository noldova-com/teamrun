/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IFastPass {
  start: number;
  end: number;
  top: number;
  steps: number;
  back: number;
  rises: number;
  halfEmpty: number;
  endEmpty: number;
  parts: number;
  writes: string[];
}
