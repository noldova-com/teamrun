/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Directive, ElementRef, type WritableSignal, afterNextRender, inject, signal } from "@angular/core";

@Directive({
  selector: "[nolDocsScrollContain]",
  host: {
    "[style.overscroll-behavior]": "isOverflowing() ? contain : null"
  }
})
export class DocsScrollContainDirective {
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly contain: string = "contain";
  protected readonly isOverflowing: WritableSignal<boolean> = signal(false);

  public constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const sizes = new ResizeObserver(() => this.isOverflowing.set(this.element.scrollHeight > this.element.clientHeight));
      sizes.observe(this.element);
      destroyRef.onDestroy(() => sizes.disconnect());
    });
  }
}
