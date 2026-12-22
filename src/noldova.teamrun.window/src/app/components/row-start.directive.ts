/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunRowStart]" })
export class RowStartDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private shift: number = 0;

  public constructor() {
    afterNextRender(() => this.watch());
  }

  private watch(): void {
    const row = this.host.closest<HTMLElement>(Resources.rowStartRowSelector);
    const message = this.host.closest(Resources.cutNamesRowSelector);
    if (Object.isNull(row) || Object.isNull(message))
      return;
    const sizes = new ResizeObserver(() => this.place(row));
    sizes.observe(message);
    sizes.observe(this.host);
    const parts = new MutationObserver(() => this.place(row));
    parts.observe(this.host, { childList: true });
    this.destroyRef.onDestroy(() => {
      sizes.disconnect();
      parts.disconnect();
    });
  }

  private place(row: HTMLElement): void {
    const rowBox = row.getBoundingClientRect();
    if (rowBox.width === 0)
      return;
    const scale = row.offsetWidth / rowBox.width;
    const box = this.host.getBoundingClientRect();
    const middle = (box.top + box.bottom) / 2;
    const starts = ![...row.children].some(t => t !== this.host && RowStartDirective.standsBefore(t.getBoundingClientRect(), middle, box.left));
    this.host.classList.toggle(Resources.rowStartClass, starts);
    const first = [...this.host.children].find(t => t.checkVisibility({ visibilityProperty: true }));
    const edge = rowBox.left + (row.clientLeft + Number.parseFloat(getComputedStyle(row).paddingLeft)) / scale;
    this.shift = starts && !Object.isUndefined(first) ? (edge - first.getBoundingClientRect().left) * scale + this.shift : 0;
    this.host.style.setProperty(Resources.rowStartShiftProperty, `${this.shift}px`);
  }

  private static standsBefore(box: DOMRect, middle: number, left: number): boolean {
    return box.width > 0 && box.top <= middle && box.bottom >= middle && box.right <= left;
  }
}
