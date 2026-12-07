/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DebugElement } from "@angular/core";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { TooltipDirective } from "@noldova/ui.components.angular";

export class RowTooltip {
  public static of(root: DebugElement, row: HTMLElement): string {
    const found = root.queryAll(By.css(".nol-teamrun-row")).find(t => t.nativeElement === row);
    if (Object.isUndefined(found))
      throw new Error("The element is not a row of the list.");

    return found.injector.get(TooltipDirective).text();
  }
}
