/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, input, type InputSignal } from "@angular/core";

@Component({
  selector: "nol-teamrun-line-totals",
  templateUrl: "./line-totals.component.html",
  styleUrl: "./line-totals.component.css"
})
export class LineTotalsComponent {
  public readonly added: InputSignal<number> = input.required<number>();
  public readonly removed: InputSignal<number> = input.required<number>();
}
