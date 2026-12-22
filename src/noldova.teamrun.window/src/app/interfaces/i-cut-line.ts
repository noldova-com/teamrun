/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ICutLine {
  isCutFor(rowSize: DOMRect): boolean;
  writeWhole(): void;
  cut(): void;
}
