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
import { LineFitService } from "../services/line-fit.service";

@Directive({ selector: "[nolTeamrunStatsWidth]" })
export class StatsWidthDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly fits: LineFitService = inject(LineFitService);

  public constructor() {
    afterNextRender(() => this.watch());
  }

  private watch(): void {
    const row = this.host.closest<HTMLElement>(Resources.statsRowSelector);
    if (Object.isNull(row))
      return;
    this.fits.watchStats(this.host);
    this.destroyRef.onDestroy(() => this.fits.leaveStats(this.host, row));
  }
}
