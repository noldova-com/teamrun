/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DebugElement } from "@angular/core";
import { By } from "@angular/platform-browser";
import { TooltipDirective } from "@noldova/ui.components.angular";

export class ExtraFoldersButton {
  private static readonly BUTTON: string = ".nol-teamrun-extra-folders";
  private static readonly MISSING: string = "nol-teamrun-extra-folders-missing";

  public readonly label: string | null;
  public readonly isMissing: boolean;
  public readonly tooltip: string;

  public constructor(label: string | null, isMissing: boolean, tooltip: string) {
    this.label = label;
    this.isMissing = isMissing;
    this.tooltip = tooltip;
  }

  public static of(root: DebugElement): ExtraFoldersButton {
    const button = root.query(By.css(ExtraFoldersButton.BUTTON));
    const element: unknown = button.nativeElement;
    if (!(element instanceof HTMLElement))
      throw new Error("No folder button is shown.");
    return new ExtraFoldersButton(element.getAttribute("aria-label"), element.classList.contains(ExtraFoldersButton.MISSING), button.injector.get(TooltipDirective).text());
  }
}
