/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { linkedSignal, type Signal } from "@angular/core";

import "@noldova/context.core";

import type { IIdentified } from "../interfaces/i-identified";
import { HeldRow } from "./held-row";

export class HeldRows<T extends IIdentified> {
  public readonly rows: Signal<readonly HeldRow<T>[]>;

  public constructor(live: Signal<readonly T[]>, isHeld: Signal<boolean>, isFrozen: boolean = false) {
    this.rows = linkedSignal<readonly T[], readonly HeldRow<T>[]>({
      source: live,
      computation: (rows, before) => isHeld() && !Object.isUndefined(before) ? before.value.map(t => HeldRows.keep(t, rows, isFrozen))
        : rows.map(t => new HeldRow(t, false))
    });
  }

  private static keep<T extends IIdentified>(shown: HeldRow<T>, rows: readonly T[], isFrozen: boolean): HeldRow<T> {
    const row = rows.find(t => t.id === shown.row.id);
    return new HeldRow(isFrozen ? shown.row : row ?? shown.row, Object.isUndefined(row));
  }
}
