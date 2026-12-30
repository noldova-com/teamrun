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

  public constructor(live: Signal<readonly T[]>, isHeld: Signal<boolean>) {
    this.rows = linkedSignal<readonly T[], readonly HeldRow<T>[]>({
      source: live,
      computation: (rows, before) => {
        const shown = before?.value ?? [];
        return isHeld() && shown.length > 0 ? shown.map(t => HeldRows.keep(t, rows)) : rows.map(t => new HeldRow(t, false));
      }
    });
  }

  private static keep<T extends IIdentified>(shown: HeldRow<T>, rows: readonly T[]): HeldRow<T> {
    const row = rows.find(t => t.id === shown.row.id);
    return new HeldRow(row ?? shown.row, Object.isUndefined(row));
  }
}
