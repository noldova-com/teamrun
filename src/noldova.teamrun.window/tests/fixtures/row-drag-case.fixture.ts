/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RowDropPlace } from "../../src/app/enums/row-drop-place";

export class RowDragCase {
  public readonly name: string;
  public readonly handle: () => HTMLElement;
  public readonly target: () => HTMLElement;
  public readonly share: number;
  public readonly place: RowDropPlace | null;
  public readonly marked: string;
  public readonly sent: readonly unknown[];

  public constructor(name: string, handle: () => HTMLElement, target: () => HTMLElement, share: number, place: RowDropPlace | null, marked: string, sent: readonly unknown[]) {
    this.name = name;
    this.handle = handle;
    this.target = target;
    this.share = share;
    this.place = place;
    this.marked = marked;
    this.sent = sent;
  }
}
