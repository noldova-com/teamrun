/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class DrawnRow {
  public readonly element: Element | null;
  public readonly top: number;
  public readonly height: number;

  public constructor(slot: Element) {
    const { top, height } = slot.getBoundingClientRect();
    this.element = slot.querySelector("nol-teamrun-history-message");
    this.top = top;
    this.height = height;
  }
}
