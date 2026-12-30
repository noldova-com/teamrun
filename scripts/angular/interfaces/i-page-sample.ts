/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IPageSample {
  readonly gapMs: number;
  readonly frames: number;
  readonly frameMs: number;
  readonly commands: readonly string[];
}
