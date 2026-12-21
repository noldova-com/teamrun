/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, afterRenderEffect, DestroyRef, Directive, ElementRef, inject, input, type InputSignal, untracked } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunCutNames]" })
export class CutNamesDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  public readonly texts: InputSignal<readonly string[]> = input.required<readonly string[]>({ alias: "nolTeamrunCutNames" });
  public readonly beside: InputSignal<string> = input<string>(String.empty);

  public constructor() {
    afterRenderEffect(() => {
      this.texts();
      this.beside();
      untracked(() => this.fit());
    });
    afterNextRender(() => this.watch());
  }

  private watch(): void {
    const row = this.host.closest(Resources.cutNamesRowSelector);
    if (Object.isNull(row))
      return;
    const sizes = new ResizeObserver(() => this.fit());
    sizes.observe(row);
    this.destroyRef.onDestroy(() => sizes.disconnect());
  }

  private fit(): void {
    const heading = this.host.closest(Resources.headingSelector);
    heading?.removeAttribute(Resources.namesLeftOutAttribute);
    for (const text of this.texts()) {
      this.host.textContent = text;
      if (this.host.scrollWidth <= this.host.clientWidth)
        break;
    }
    heading?.toggleAttribute(Resources.namesLeftOutAttribute,
      [...heading.querySelectorAll(Resources.headingWordsSelector)].some(t => t.scrollWidth > t.clientWidth));
  }
}
