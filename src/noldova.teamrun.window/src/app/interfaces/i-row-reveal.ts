/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IRowReveal {
  revealPart(index: number, part: Element): void;
  revealAt(index: number, top: number): void;
  placeAt(index: number, top: number): void;
  holdPart(index: number, part: Element): void;
}
