/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Signal } from "@angular/core";

import type { IRowReveal } from "../../src/app/interfaces/i-row-reveal";

export class FakeRowReveal implements IRowReveal {
  public readonly isReaderAtEnd: Signal<boolean> = signal(false);
  public readonly moves: Signal<number> = signal(0);
  public readonly placed: number[] = [];

  public revealPart(): void {}

  public revealAt(): void {}

  public placeAt(index: number, top: number): void {
    this.placed.push(index, top);
  }

  public holdPart(): void {}
}
