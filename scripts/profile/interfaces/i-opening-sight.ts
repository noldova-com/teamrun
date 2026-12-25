/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IOpeningSight {
  readonly shown: number | null;
  readonly last: number | null;
  readonly changes: number;
}
