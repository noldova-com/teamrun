/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LightMessageRow } from "./light-message-row";

export class DrawnCheck {
  private readonly row: LightMessageRow;
  private readonly element: HTMLElement;
  private readonly card: string;

  public constructor(row: LightMessageRow, element: HTMLElement) {
    this.row = row;
    this.element = element;
    this.card = row.card();
  }

  public get isOutdated(): boolean {
    return this.row.card() !== this.card;
  }

  public get isShown(): boolean {
    return this.element.isConnected;
  }
}
