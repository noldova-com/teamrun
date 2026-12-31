/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Directive, inject, type WritableSignal, signal } from "@angular/core";

import { ContextMenuTriggerDirective } from "@noldova/ui.components.angular";

@Directive({ selector: ".nol-teamrun-row[nolContextMenuTriggerFor]", host: { "[class.nol-teamrun-menu-open]": "isOpen()" } })
export class RowMenuOpenDirective {
  protected readonly isOpen: WritableSignal<boolean> = signal(false);

  public constructor() {
    const trigger = inject(ContextMenuTriggerDirective);
    trigger.opened.subscribe(() => this.isOpen.set(true));
    trigger.closed.subscribe(() => this.isOpen.set(false));
  }
}
