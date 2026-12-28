/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Directive, inject, type OutputRef } from "@angular/core";
import { outputFromObservable } from "@angular/core/rxjs-interop";

import { ContextMenuTriggerDirective } from "@noldova/ui.components.angular";

@Directive({ selector: "[nolTeamrunContextMenuOpened]" })
export class ContextMenuOpenedDirective {
  public readonly nolTeamrunContextMenuOpened: OutputRef<void> = outputFromObservable(inject(ContextMenuTriggerDirective).opened);
}
