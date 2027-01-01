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
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { PersonFlag } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { TeammateStatus } from "../../enums/teammate-status";
import { MessageFocus } from "../../models/message-focus";
import { OtherChatFlag } from "../../models/other-chat-flag";
import { SecondClick } from "../../models/second-click";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { Resources } from "../../../resources";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";

@Component({
  selector: "nol-teamrun-person-flags",
  imports: [ButtonComponent, KeepsTabDirective, NgTemplateOutlet, TeammateStatusComponent, TooltipDirective],
  templateUrl: "./person-flags.component.html",
  styleUrls: ["../gutter-inset.css", "./person-flags.component.css"]
})
export class PersonFlagsComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly kept: PersonFlagStoreService = PersonFlagStoreService.of(this.context);

  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly followed: InputSignal<boolean> = input<boolean>(false);
  public readonly answer: OutputEmitterRef<PersonFlag> = output<PersonFlag>();
  public readonly ended: OutputEmitterRef<void> = output<void>();

  private readonly teammateIds: Signal<readonly string[]> = computed(() => {
    const chatId = this.chatId();
    const placed = Object.isNull(chatId) ? null : this.store.conversation(chatId)?.organizationChat ?? null;
    return [...this.store.membersOf(chatId).map(t => t.teammateId), ...Object.isNull(placed) ? [] : [placed.teammateId]];
  });

  protected readonly resources: typeof Resources = Resources;
  protected readonly forYou: TeammateStatus = TeammateStatus.ForYou;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly title: string = Resources.teammateStatusLabels[TeammateStatus.ForYou];
  protected readonly flags: Signal<readonly PersonFlag[]> = computed(() => this.kept.ofChat(this.chatId()));
  protected readonly newest: Signal<PersonFlag | null> = computed(() => this.flags().at(-1) ?? null);
  protected readonly others: Signal<readonly PersonFlag[]> = computed(() => this.flags().slice(0, -1));
  protected readonly isOpen: WritableSignal<boolean> = linkedSignal({ source: () => this.chatId(), computation: (): boolean => false });
  protected readonly elsewhere: Signal<readonly OtherChatFlag[]> = computed(() => this.kept.elsewhereOf(this.chatId(), this.teammateIds())
    .map(t => OtherChatFlag.of(t, this.store.conversation(t.chatId))).filter(t => !Object.isNull(t)).toReversed());
  protected readonly isElsewhereOpen: WritableSignal<boolean> = linkedSignal({ source: () => this.chatId(), computation: (): boolean => false });
  protected readonly hidden: Signal<number> = computed(() => Math.max(0, this.elsewhere().length - ChatDetails.otherChatFlags()));
  protected readonly shownElsewhere: Signal<readonly OtherChatFlag[]> = computed(() =>
    this.isElsewhereOpen() ? this.elsewhere() : this.elsewhere().slice(0, ChatDetails.otherChatFlags()));

  protected show(flag: PersonFlag): Promise<void> {
    return this.store.showKeptAsync(new MessageFocus(flag.chatId, flag.messageId, flag.messageSequence));
  }

  protected showElsewhere(flag: PersonFlag): Promise<void> {
    SecondClick.watch(document, () => void this.keepElsewhere(flag));
    return ConversationActions.showNewestFlagAsync(this.context, this.store, [flag]);
  }

  protected keepElsewhere(flag: PersonFlag): Promise<void> {
    return ConversationActions.showNewestFlagAsync(this.context, this.store, [flag], false);
  }

  protected async endAsync(flag: PersonFlag): Promise<void> {
    this.ended.emit();
    await this.kept.endAsync(flag).catch(() => this.store.reportFailure(ChatAction.EndFlag, flag.id, Resources.flagNotEnded, flag.chatId));
  }
}
