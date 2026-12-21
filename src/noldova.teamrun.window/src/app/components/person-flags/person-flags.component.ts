/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { Component, computed, inject, input, type InputSignal, linkedSignal, output, type OutputEmitterRef, type Signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import type { PersonFlag } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { TeammateStatus } from "../../enums/teammate-status";
import { MessageFocus } from "../../models/message-focus";
import { ChatStoreService } from "../../services/chat-store.service";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { Resources } from "../../../resources";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";

@Component({
  selector: "nol-teamrun-person-flags",
  imports: [ButtonComponent, NgTemplateOutlet, TeammateStatusComponent, TooltipDirective],
  templateUrl: "./person-flags.component.html",
  styleUrls: ["../gutter-inset.css", "../edge-scroll.css", "./person-flags.component.css"]
})
export class PersonFlagsComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly kept: PersonFlagStoreService = PersonFlagStoreService.of(inject(WindowPartTokens.context));

  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly answer: OutputEmitterRef<PersonFlag> = output<PersonFlag>();
  public readonly ended: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly forYou: TeammateStatus = TeammateStatus.ForYou;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly title: string = Resources.teammateStatusLabels[TeammateStatus.ForYou];
  protected readonly flags: Signal<readonly PersonFlag[]> = computed(() => this.kept.ofChat(this.chatId()));
  protected readonly newest: Signal<PersonFlag | null> = computed(() => this.flags().at(-1) ?? null);
  protected readonly others: Signal<readonly PersonFlag[]> = computed(() => this.flags().slice(0, -1));
  protected readonly isOpen: WritableSignal<boolean> = linkedSignal({ source: () => this.chatId(), computation: (): boolean => false });

  protected show(flag: PersonFlag): void {
    this.store.focusMessage(new MessageFocus(flag.chatId, flag.messageId, flag.messageSequence));
  }

  protected async endAsync(flag: PersonFlag): Promise<void> {
    this.ended.emit();
    await this.kept.endAsync(flag).catch(() => this.store.reportFailure(ChatAction.EndFlag, flag.id, Resources.flagNotEnded, flag.chatId));
  }
}
