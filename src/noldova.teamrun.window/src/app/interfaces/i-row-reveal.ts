/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

export interface IRowReveal {
  readonly isReaderAtEnd: Signal<boolean>;
  readonly moves: Signal<number>;
  revealPart(index: number, part: Element): void;
  revealAt(index: number, top: number): void;
  placeAt(index: number, top: number): void;
  holdPart(index: number, part: Element): void;
}
