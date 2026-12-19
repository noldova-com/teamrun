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

@Directive({ selector: "[nolTeamrunStatsWidth]" })
export class StatsWidthDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  public constructor() {
    afterNextRender(() => this.watch());
  }

  private watch(): void {
    const message = this.host.closest<HTMLElement>(Resources.messageSelector);
    if (Object.isNull(message))
      return;
    const sizes = new ResizeObserver(entries => {
      for (const { inlineSize } of entries.flatMap(t => t.borderBoxSize))
        message.style.setProperty(Resources.statsWidthProperty, `${inlineSize}px`);
    });
    sizes.observe(this.host);
    this.destroyRef.onDestroy(() => {
      sizes.disconnect();
      message.style.removeProperty(Resources.statsWidthProperty);
    });
  }
}
