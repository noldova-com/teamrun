/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  type InputSignal,
  output,
  type OutputEmitterRef,
  type Signal,
  viewChild,
  viewChildren
} from "@angular/core";
import "@noldova/context.core";
import { MessageDelivery, ProviderAbility, type WaitingMessage, type WaitingNotice } from "@noldova/teamrun.protocol";
import {
  IconButtonComponent,
  MenuComponent,
  MenuItemComponent,
  MenuSeparatorComponent,
  MenuTriggerDirective,
  type MentionCandidate,
  MessageAuthor,
  MessageAuthorKind,
  type MessageBlock,
  MessageComponent,
  MessageLayout,
  MessageText,
  MessageTimeFormat,
  OverlayAlignment,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { AbilityRefusal } from "../../models/ability-refusal";
import { ChatStoreService } from "../../services/chat-store.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { Resources } from "../../../resources";

@Component({
  selector: "nol-teamrun-waiting-messages",
  imports: [IconButtonComponent, MenuComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, MessageComponent, TooltipDirective],
  templateUrl: "./waiting-messages.component.html",
  styleUrls: ["../gutter-inset.css", "../note-line.css", "./waiting-messages.component.css"]
})
export class WaitingMessagesComponent {
  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly editable: InputSignal<boolean> = input(true);
  public readonly edit: OutputEmitterRef<WaitingMessage> = output<WaitingMessage>();

  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly resources: typeof Resources = Resources;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly messages: Signal<readonly WaitingMessage[]> = computed(() => this.store.waitingOf(this.chatId()));
  protected readonly notices: Signal<readonly WaitingNotice[]> = computed(() => this.store.noticesOf(this.chatId()));
  protected readonly steerRefusal: Signal<string | null> = computed(() => {
    const reply = this.store.runningReplyOf(this.chatId());
    return Object.isNull(reply) ? null : AbilityRefusal.of(this.store.kinds().find(t => t.id === reply.provenance?.requested.kind), ProviderAbility.SteerTurn,
      Resources.steerTurnAction);
  });

  protected readonly steerer: Signal<string> = computed(() => {
    const kind = this.store.runningReplyOf(this.chatId())?.provenance?.requested.kind;
    return this.store.kinds().find(t => t.id === kind)?.displayName ?? Resources.steererName;
  });
  protected readonly author: MessageAuthor = new MessageAuthor(Resources.personAuthorId, Resources.youLabel, MessageAuthorKind.Person);
  protected readonly layout: MessageLayout = MessageLayout.Column;
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly clockTime: MessageTimeFormat = MessageTimeFormat.Clock;
  private readonly section: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("section");
  private readonly feet: Signal<readonly ElementRef<HTMLElement>[]> = viewChildren<ElementRef<HTMLElement>>("foot");

  public constructor() {
    effect(onCleanup => {
      const section = this.section()?.nativeElement;
      const foot = this.feet().at(-1)?.nativeElement;
      if (Object.isUndefined(section) || Object.isUndefined(foot))
        return;
      const sizes = new ResizeObserver(entries => {
        for (const { blockSize } of entries.flatMap(t => t.borderBoxSize))
          section.style.setProperty(Resources.waitingFootProperty, `${blockSize}px`);
      });
      sizes.observe(foot, { box: "border-box" });
      onCleanup(() => sizes.disconnect());
    });
  }

  protected timeOf(waiting: WaitingMessage): Date {
    return new Date(waiting.createdAt);
  }

  protected blocksOf(waiting: WaitingMessage): readonly MessageBlock[] {
    const text = waiting.message.text;
    return [new MessageText(String.isNullOrWhitespace(text) ? Resources.formatFileCount(waiting.message.attachments.length) : text)];
  }

  protected countsFilesBelow(waiting: WaitingMessage): boolean {
    return waiting.message.attachments.length > 0 && !String.isNullOrWhitespace(waiting.message.text);
  }

  protected firstLineOf(waiting: WaitingMessage): string {
    return waiting.message.text.split(Resources.lineSeparator).find(t => !String.isNullOrWhitespace(t))?.trim()
      ?? Resources.formatFileCount(waiting.message.attachments.length);
  }

  protected noteOf(waiting: WaitingMessage): string {
    if (waiting.isGoing)
      return Resources.waitingGoingNote;
    if (!Object.isNull(waiting.hold))
      return Resources.formatSteerHeld(waiting.hold, this.steerer());
    const refusal = this.steerRefusal();
    return waiting.delivery === MessageDelivery.Steer && !Object.isNull(refusal)
      ? Resources.formatSteerWaits(refusal) : Resources.deliveryLabels[waiting.delivery];
  }

  protected sendNow(waiting: WaitingMessage): void {
    void this.store.sendWaitingNow(waiting);
  }

  protected remove(waiting: WaitingMessage): void {
    void this.store.removeWaiting(waiting);
  }
}
