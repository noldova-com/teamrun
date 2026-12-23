/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, afterRenderEffect, DestroyRef, Directive, ElementRef, inject, input, type InputSignal, signal, type Signal, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunCutPath]", exportAs: "nolTeamrunCutPath" })
export class CutPathDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly resizes: WritableSignal<number> = signal(0);
  private readonly cut: WritableSignal<boolean> = signal(false);

  public readonly path: InputSignal<string> = input.required<string>({ alias: "nolTeamrunCutPath" });
  public readonly isCut: Signal<boolean> = this.cut.asReadonly();

  public constructor() {
    afterRenderEffect({
      read: () => {
        this.path();
        this.resizes();
        this.cut.set([...this.host.querySelectorAll(Resources.menuItemPathSelector)].some(t => t.scrollWidth > t.clientWidth));
      }
    });
    afterNextRender(() => {
      const sizes = new ResizeObserver(() => this.resizes.update(t => t + 1));
      sizes.observe(this.host);
      this.destroyRef.onDestroy(() => sizes.disconnect());
    });
  }
}
