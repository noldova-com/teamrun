/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, DestroyRef, Directive, ElementRef, inject, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunAloneImage]", host: { "[class.markdown-image-alone]": "isAlone()", "[class.markdown-image-cell]": "isCell()" } })
export class AloneImageDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  protected readonly isAlone: WritableSignal<boolean> = signal(false);
  protected readonly isCell: WritableSignal<boolean> = signal(false);

  public constructor() {
    afterNextRender({ read: () => this.watch() });
  }

  private watch(): void {
    const holder = this.host.closest(Resources.markdownImageHolderSelector);
    if (Object.isNull(holder))
      return;
    const isCell = holder.matches(Resources.markdownCellSelector);
    const mark = (): void => {
      const isOnly = holder.querySelectorAll(Resources.markdownImageSelector).length === 1 && holder.textContent === this.host.textContent;
      this.isAlone.set(isOnly && !isCell);
      this.isCell.set(isOnly && isCell);
    };
    mark();
    const changes = new MutationObserver(mark);
    changes.observe(holder, { childList: true, characterData: true, subtree: true });
    this.destroyRef.onDestroy(() => changes.disconnect());
  }
}
