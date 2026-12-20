/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, DestroyRef, Directive, ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";
import { ClockService } from "../services/clock.service";

@Directive({
  selector: "[nolTeamrunTextClick]",
  host: { "[class.opens]": "opens()", "[attr.data-nol-resizes-row]": "resizesRow()", "(mousedown)": "stopWaiting()", "(click)": "click($event)" }
})
export class TextClickDirective {
  private readonly clock: ClockService = inject(ClockService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private waiting: () => void = () => undefined;

  public readonly opens: InputSignal<boolean> = input.required<boolean>({ alias: "nolTeamrunTextClick" });
  public readonly selectable: InputSignal<boolean> = input<boolean>(false);
  public readonly textClick: OutputEmitterRef<void> = output<void>();

  protected readonly resizesRow: Signal<string | null> = computed(() => this.opens() && !this.selectable() ? String.empty : null);

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWaiting());
  }

  protected stopWaiting(): void {
    this.waiting();
  }

  protected click(event: MouseEvent): void {
    if (!this.opens() || this.isOnOwnControl(event) || event.detail !== 2 && this.isSelected())
      return;
    if (!this.selectable())
      this.textClick.emit();
    else if (event.detail === 1)
      this.waiting = this.clock.after(Resources.secondClickMilliseconds, () => this.textClick.emit());
  }

  private isOnOwnControl(event: MouseEvent): boolean {
    return event.target instanceof Element && !Object.isNull(event.target.closest(Resources.textControlSelector));
  }

  private isSelected(): boolean {
    const selection = getSelection();
    return !Object.isNull(selection) && !selection.isCollapsed && selection.containsNode(this.host, true);
  }
}
