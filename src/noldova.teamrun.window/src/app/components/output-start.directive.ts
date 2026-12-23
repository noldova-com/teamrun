/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Directive, ElementRef, inject, input, type InputSignal, type OnInit } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunOutputStart]" })
export class OutputStartDirective implements OnInit {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  public readonly atEnd: InputSignal<boolean> = input.required<boolean>({ alias: "nolTeamrunOutputStart" });

  public ngOnInit(): void {
    if (!this.atEnd())
      return;
    const moved = new AbortController();
    const show = (): void => {
      const area = this.host.querySelector(Resources.rawOutputSelector);
      if (!Object.isNull(area))
        area.scrollTop = area.scrollHeight;
    };
    const changes = new MutationObserver(show);
    const stop = (): void => {
      changes.disconnect();
      moved.abort();
    };
    changes.observe(this.host, { childList: true, subtree: true, characterData: true });
    for (const type of Resources.viewMoveEvents)
      this.host.addEventListener(type, stop, { passive: true, signal: moved.signal });
    this.destroyRef.onDestroy(stop);
  }
}
