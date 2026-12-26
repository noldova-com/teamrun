/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, afterRenderEffect, DestroyRef, type ElementRef, inject, type Signal, signal, type WritableSignal } from "@angular/core";

export class TitleCut {
  private readonly text: Signal<ElementRef<HTMLElement>>;
  private readonly cut: WritableSignal<boolean> = signal(false);

  public readonly isCut: Signal<boolean> = this.cut.asReadonly();

  public constructor(text: Signal<ElementRef<HTMLElement>>, item: Signal<unknown>) {
    this.text = text;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.text().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      item();
      this.measure();
    });
  }

  private measure(): void {
    const { scrollHeight, clientHeight } = this.text().nativeElement;
    this.cut.set(scrollHeight > clientHeight);
  }
}
