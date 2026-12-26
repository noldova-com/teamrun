/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input, type InputSignal } from "@angular/core";
import "@noldova/context.core";

import { RequestSightService } from "../services/request-sight.service";

@Directive({ selector: "[nolTeamrunRequestSight]" })
export class RequestSightDirective {
  public readonly approvalId: InputSignal<string> = input.required<string>({ alias: "nolTeamrunRequestSight" });

  public constructor() {
    const sight = inject(RequestSightService, { optional: true });
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    if (!Object.isNull(sight))
      afterNextRender(() => destroy.onDestroy(sight.watch(element, this.approvalId())));
  }
}
