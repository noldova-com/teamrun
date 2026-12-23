/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Directive, output, type OutputEmitterRef } from "@angular/core";

import { KeepShortcut } from "../models/keep-shortcut";

@Directive({
  selector: "[nolTeamrunKeepsTab]",
  host: { "[attr.aria-keyshortcuts]": "shortcut", "(keydown.control.enter)": "keep($event)", "(keydown.meta.enter)": "keep($event)" }
})
export class KeepsTabDirective {
  public readonly kept: OutputEmitterRef<void> = output<void>({ alias: "nolTeamrunKeepsTab" });

  protected readonly shortcut: string = KeepShortcut.current();

  protected keep(event: Event): void {
    event.preventDefault();
    this.kept.emit();
  }
}
