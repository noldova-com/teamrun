/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal, type WritableSignal } from "@angular/core";

import { type MergeMethod, PullRequestAction } from "@noldova/git.hosting.protocol";
import { IconButtonComponent, MenuComponent, MenuItemComponent, MenuTriggerDirective, OverlayAlignment, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { PullRequestOffer } from "../../models/pull-request-offer";
import type { PullRequestActing } from "../../services/pull-request-acting";

@Component({
  selector: "nol-teamrun-pull-request-actions",
  imports: [IconButtonComponent, MenuComponent, MenuItemComponent, MenuTriggerDirective, TooltipDirective],
  templateUrl: "./pull-request-actions.component.html",
  styleUrl: "./pull-request-actions.component.css",
  host: { "[class.is-open]": "isOpen()" }
})
export class PullRequestActionsComponent {
  public readonly acting: InputSignal<PullRequestActing> = input.required<PullRequestActing>();
  public readonly number: InputSignal<number> = input.required<number>();
  public readonly asked: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly actions: typeof PullRequestAction = PullRequestAction;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly isOpen: WritableSignal<boolean> = signal(false);
  protected readonly offer: Signal<PullRequestOffer | null> = computed(() => PullRequestOffer.of(this.acting().actions()));

  protected ask(action: PullRequestAction, method: MergeMethod | null = null): void {
    this.acting().ask(action, method);
    this.asked.emit();
  }
}
