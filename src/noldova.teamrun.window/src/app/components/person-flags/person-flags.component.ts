/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { Component, computed, inject, input, type InputSignal, type Signal, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { TeammateStatus } from "../../enums/teammate-status";
import type { PersonFlag } from "../../models/person-flag";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { Resources } from "../../../resources";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";

@Component({
  selector: "nol-teamrun-person-flags",
  imports: [ButtonComponent, NgTemplateOutlet, TeammateStatusComponent, TooltipDirective],
  templateUrl: "./person-flags.component.html",
  styleUrls: ["../gutter-inset.css", "./person-flags.component.css"]
})
export class PersonFlagsComponent {
  private readonly store: PersonFlagStoreService = PersonFlagStoreService.of(inject(WindowPartTokens.context));

  public readonly chatId: InputSignal<string | null> = input.required<string | null>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly forYou: TeammateStatus = TeammateStatus.ForYou;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly title: string = Resources.teammateStatusLabels[TeammateStatus.ForYou];
  protected readonly flags: Signal<readonly PersonFlag[]> = computed(() => this.store.ofChat(this.chatId() ?? String.empty));

  protected readonly newest: Signal<PersonFlag | null> = computed(() => this.flags().at(-1) ?? null);
  protected readonly others: Signal<readonly PersonFlag[]> = computed(() => this.flags().slice(0, -1));
  protected readonly isOpen: WritableSignal<boolean> = signal(false);

  protected settle(flag: PersonFlag): void {
    this.store.settle(flag);
  }
}
