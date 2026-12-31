/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgComponentOutlet } from "@angular/common";
import { Component, computed, createEnvironmentInjector, DestroyRef, effect, EnvironmentInjector, inject, input, type InputSignal,
  linkedSignal, model, type ModelSignal, type Signal, signal, type Type, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import {
  type Message, MessageAuthor, MessageDelivery, MessageStatus, OrganizationTarget, OrganizationTargetKind, type WaitingMessage
} from "@noldova/teamrun.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent, ButtonSize, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { ComposerFanOut } from "../../models/composer-fan-out";
import type { FanOutMessage } from "../../models/fan-out-message";
import { GroupSend } from "../../models/group-send";
import type { GroupSends } from "../../models/group-sends";
import type { LeftDraft } from "../../models/left-draft";
import { OrganizationRecipientRow } from "../../models/organization-recipient-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { KeptComposerDraftService } from "../../services/kept-composer-draft.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { SendOrderService } from "../../services/send-order.service";
import { ComposerComponent } from "../composer/composer.component";
import { HistoryComponent } from "../history/history.component";

@Component({
  selector: "nol-teamrun-organization-chat",
  imports: [ButtonComponent, ComposerComponent, NgComponentOutlet, TooltipDirective],
  providers: [OrganizationStoreService.provider, KeptComposerDraftService.provider],
  templateUrl: "./organization-chat.component.html",
  styleUrl: "./organization-chat.component.css"
})
export class OrganizationChatComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationStoreService = inject(OrganizationStoreService);
  private readonly keptDrafts: KeptComposerDraftService = inject(KeptComposerDraftService);
  private readonly order: SendOrderService = SendOrderService.of(this.store);
  private readonly opened: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly ended: WritableSignal<ReadonlyMap<string, MessageStatus>> = signal(new Map());
  private readonly latest: WritableSignal<ReadonlyMap<string, MessageStatus>> = signal(new Map());
  private readonly opening: Map<string, Promise<string | null>> = new Map();
  private readonly reading: Set<string> = new Set();
  private readonly sends: Signal<GroupSends> = computed(() => this.keptDrafts.groupSendsOf(this.organizations.id()));
  private readonly running: Signal<boolean> = computed(() => {
    const sends = this.sends();
    return sends.pending() > 0 || this.repliesOf(sends).length > 0 || this.queuedOf(sends).length > 0;
  });
  private readonly errorSignal: WritableSignal<string | null> = linkedSignal({ source: () => this.target(), computation: (): string | null => null });

  public readonly target: ModelSignal<OrganizationTarget> = model.required<OrganizationTarget>();
  public readonly shown: InputSignal<boolean> = input(true);

  protected readonly resources: typeof Resources = Resources;
  protected readonly history: Type<HistoryComponent> = HistoryComponent;
  protected readonly queue: MessageDelivery = MessageDelivery.Queue;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly environment: EnvironmentInjector = createEnvironmentInjector([provideMarkdown(), provideCodeHighlighting({ preload: Resources.preloadedCodeLanguages })],
    inject(EnvironmentInjector));
  protected readonly teammateId: Signal<string | null> = computed(() => {
    const target = this.target();
    return target.kind === OrganizationTargetKind.Teammate ? target.id : null;
  });
  protected readonly chatId: Signal<string | null> = computed(() => {
    const teammateId = this.teammateId();
    return Object.isNull(teammateId) ? null : this.chatOf(teammateId);
  });
  protected readonly title: Signal<string> = computed(() => {
    const target = this.target();
    switch (target.kind) {
      case OrganizationTargetKind.Teammate:
        return Resources.formatOrganizationChat(this.store.teammate(target.id)?.name ?? Resources.organizationRemovedTeammate);
      case OrganizationTargetKind.Department:
        return Resources.formatOrganizationChat(this.organizations.organization().departments.find(t => t.id === target.id)?.name
          ?? Resources.organizationDeletedDepartment);
      case OrganizationTargetKind.Leaders:
        return Resources.organizationLeadersChat;
      case OrganizationTargetKind.Everyone:
        return Resources.formatOrganizationChat(Resources.organizationEveryoneTitle);
    }
  });
  private readonly listedChatId: Signal<string | null> = computed(() => {
    const chatId = this.chatId();
    return Object.isNull(chatId) || Object.isNull(this.store.conversation(chatId)) ? null : chatId;
  });
  protected readonly historyInputs: Signal<Record<string, unknown>> = computed(() => ({ chatId: this.chatId() }));
  protected readonly error: Signal<string | null> = this.errorSignal.asReadonly();
  protected readonly recipients: Signal<readonly string[]> = computed(() =>
    this.organizations.organization().recipientsOf(this.target(), this.store.teammates().map(t => t.id)));
  protected readonly draftKey: Signal<string> = computed(() => Resources.formatOrganizationDraftKey(this.organizations.id(), this.target()));
  protected readonly missed: Signal<string | null> = computed(() => {
    const missed = this.keptDrafts.missedOf(this.draftKey());
    const names = this.store.teammates().filter(t => missed?.teammateIds.includes(t.id)).map(t => t.name);
    return names.length === 0 ? null : Resources.formatOrganizationMissed(names, missed?.isInBox === true);
  });
  protected readonly left: Signal<readonly LeftDraft[]> = computed(() => this.keptDrafts.leftOf(this.organizations.id()));
  protected readonly fanOut: ComposerFanOut = new ComposerFanOut(t => this.sendToEach(t),
    computed(() => Resources.formatOrganizationReach(this.recipients().length)), this.running,
    computed(() => this.sends().stopAsked() && this.running()), () => this.stop());
  protected readonly rows: Signal<readonly OrganizationRecipientRow[]> = computed(() => this.recipients()
    .flatMap(id => this.store.teammates().filter(t => t.id === id)).map(teammate => {
    const chatId = this.chatOf(teammate.id);
    const status = this.sends().skipped().has(teammate.id) ? MessageStatus.Cancelled
      : Object.isNull(chatId) ? undefined : this.store.runningReplyOf(chatId)?.status ?? this.ended().get(chatId) ?? this.latest().get(chatId);
    return new OrganizationRecipientRow(teammate.id, teammate.name,
      Object.isUndefined(status) ? Resources.organizationRecipientNoReply : Resources.organizationRecipientStatusLabels[status]);
  }));

  public constructor() {
    const isPageShown = inject(WindowPartTokens.shown);
    const stopWatching = this.store.onReplyEnded(t => this.ended.update(u => new Map(u).set(t.chatId, t.status)));
    inject(DestroyRef).onDestroy(() => {
      stopWatching();
      this.environment.destroy();
    });
    effect(onCleanup => {
      const sends = this.sends();
      untracked(() => sends.enter());
      onCleanup(() => sends.leave());
    });
    effect(() => {
      const teammateId = this.teammateId();
      if (!Object.isNull(teammateId) && this.store.loaded() && Object.isNull(this.chatId()))
        untracked(() => void this.open(teammateId, this.organizations.id(), this.target()));
    });
    effect(() => {
      if (this.store.loaded() && this.organizations.loaded())
        untracked(() => this.takeOverDrafts());
    });
    effect(() => {
      const chatIds = this.recipients().flatMap(t => this.chatOf(t) ?? []);
      untracked(() => chatIds.filter(t => !this.reading.has(t)).forEach(t => void this.read(t)));
    });
    effect(onCleanup => {
      const chatId = this.listedChatId();
      if (Object.isNull(chatId))
        return;
      const release = this.store.keepMembers(chatId);
      untracked(() => void this.store.conversationInView(chatId));
      onCleanup(() => {
        release();
        this.store.conversationOutOfView(chatId);
      });
    });
    effect(onCleanup => {
      const chatId = isPageShown() && this.shown() ? this.listedChatId() : null;
      if (!Object.isNull(chatId))
        onCleanup(this.store.viewConversation(chatId));
    }, { injector: this.environment });
  }

  protected choose(teammateId: string): void {
    this.target.set(OrganizationTarget.teammate(teammateId));
  }

  protected leftTo(draft: LeftDraft): string {
    const names = draft.teammateIds.flatMap(t => this.store.teammate(t)?.name ?? []);
    return Resources.formatOrganizationLeftDraft([...names, ...draft.teammateIds.slice(names.length).map(() => Resources.organizationLeftDraftGone)]);
  }

  protected putInBox(draft: LeftDraft): void {
    const isPut = this.keptDrafts.putInBox(this.organizations.id(), draft, this.draftKey());
    this.errorSignal.set(isPut ? null : Resources.organizationLeftDraftNotPut);
  }

  private takeOverDrafts(): void {
    const organizationId = this.organizations.id();
    const organization = this.organizations.organization();
    const teammateIds = this.store.teammates().map(t => t.id);
    const targets: readonly OrganizationTarget[] = [this.target(), OrganizationTarget.everyone, OrganizationTarget.leaders,
      ...organization.departments.map(t => OrganizationTarget.department(t.id))];
    const keys = new Map<string, string>();
    for (const target of targets) {
      const key = Resources.formatOrganizationRecipientsKey(organizationId, organization.recipientsOf(target, teammateIds));
      if (target.kind !== OrganizationTargetKind.Teammate && !keys.has(key))
        keys.set(key, Resources.formatOrganizationDraftKey(organizationId, target));
    }
    this.keptDrafts.takeOver(organizationId, keys);
  }

  private chatOf(teammateId: string, organizationId: string = this.organizations.id()): string | null {
    return this.store.organizationChatOf(organizationId, teammateId)?.id ?? this.opened().get(Resources.formatOrganizationChatKey(organizationId, teammateId)) ?? null;
  }

  private open(teammateId: string, organizationId: string, target: OrganizationTarget): Promise<string | null> {
    const key = Resources.formatOrganizationChatKey(organizationId, teammateId);
    const pending = this.opening.get(key);
    if (!Object.isUndefined(pending))
      return pending;
    const opening = this.organizations.requestOrganizationChat(teammateId, organizationId).then(chat => {
      this.opening.delete(key);
      this.order.noteOpened(chat.id, organizationId, teammateId);
      this.opened.update(t => new Map(t).set(key, chat.id));
      return chat.id;
    }, (error: unknown) => {
      this.opening.delete(key);
      this.showError(target, OrganizationStoreService.messageOf(error));
      return null;
    });
    this.opening.set(key, opening);
    return opening;
  }

  private showError(target: OrganizationTarget, message: string | null): void {
    if (this.target().equals(target))
      this.errorSignal.set(message);
  }

  private async read(chatId: string): Promise<void> {
    this.reading.add(chatId);
    try {
      const message = await this.store.latestMessageOf(chatId);
      if (!Object.isNull(message) && message.author !== MessageAuthor.User)
        this.latest.update(t => new Map(t).set(chatId, message.status));
    }
    catch {
      this.reading.delete(chatId);
    }
  }

  private sendToEach(message: Promise<FanOutMessage | null>): Promise<boolean> {
    const organizationId = this.organizations.id();
    const send = new GroupSend(this.sends(), organizationId, this.target(), this.draftKey(),
      new Map(this.recipients().map(t => [t, this.order.reserveOf(organizationId, t)])));
    return send.sends.next(async () => {
      const ready = await message;
      return !Object.isNull(ready) && this.sendNext(send, ready);
    }, message).finally(() => send.leave());
  }

  private async sendNext(send: GroupSend, message: FanOutMessage): Promise<boolean> {
    const { sends, organizationId, target, draftKey: key } = send;
    const { text, sources } = message;
    const reached = this.keptDrafts.reachedBy(key, text, sources);
    this.keptDrafts.miss(key, text, sources, []);
    this.showError(target, null);
    sends.clear();
    sends.sending.set(true);
    try {
      let isTakenBack = false;
      const places = [...send.places].filter(([t]) => !reached.has(t));
      const unreached = places.map(([t]) => t);
      for (const [teammateId, place] of places) {
        if (!Object.isNull(place.earlier) && !sends.stopAsked())
          await Promise.race([place.earlier, sends.stopped]);
        const chatId = sends.stopAsked() ? null
          : this.chatOf(teammateId, organizationId) ?? await Promise.race([this.open(teammateId, organizationId, target), sends.stopped]);
        if (!Object.isNull(chatId) && !sends.stopAsked() && await this.deliver(sends, message, chatId, teammateId))
          reached.add(teammateId);
        else if (sends.stopAsked()) {
          sends.skipped.set(new Set(unreached.slice(unreached.indexOf(teammateId))));
          isTakenBack = reached.size === 0;
          break;
        }
        place.leave();
      }
      if (isTakenBack) {
        sends.stopAsked.set(false);
        return false;
      }
      const isStopped = sends.stopAsked();
      if (isStopped)
        await this.stopReplies(sends);
      const missed = isStopped ? [] : unreached.filter(t => !reached.has(t));
      this.keptDrafts.miss(key, text, sources, missed);
      if (missed.length === 0)
        reached.clear();
      return missed.length === 0;
    }
    finally {
      sends.sending.set(false);
    }
  }

  private async stop(): Promise<void> {
    const sends = this.sends();
    sends.askStop();
    const delivering = sends.delivering();
    if (!sends.sending())
      await this.stopReplies(sends);
    else if (!Object.isNull(delivering))
      await this.store.takeBack(delivering);
  }

  private async stopReplies(sends: GroupSends): Promise<void> {
    const stop = sends.lastStop;
    await this.endReplies(sends);
    sends.endStop(stop);
  }

  private async endReplies(sends: GroupSends): Promise<void> {
    if (!sends.isPreparing)
      await Promise.all([...this.queuedOf(sends).map(t => this.withdraw(sends, t)), ...this.repliesOf(sends).map(t => this.store.cancel(t.id, t.chatId))]);
  }

  private async withdraw(sends: GroupSends, waiting: WaitingMessage): Promise<void> {
    if (!await this.store.withdrawWaiting(waiting))
      return;
    const started = new Set(this.store.startedBy(waiting));
    sends.replies.update(t => new Set([...t, ...started]));
    sends.queued.update(t => t.filter(u => u.id !== waiting.id));
    await Promise.all(this.store.workingReplies().filter(t => started.has(t.id)).map(t => this.store.cancel(t.id, t.chatId)));
  }

  private repliesOf(sends: GroupSends): readonly Message[] {
    const started = new Set([...sends.replies(), ...sends.queued().flatMap(t => this.store.startedBy(t))]);
    return this.store.workingReplies().filter(t => started.has(t.id));
  }

  private queuedOf(sends: GroupSends): readonly WaitingMessage[] {
    return sends.queued().filter(t => this.store.mayWait(t));
  }

  private async deliver(sends: GroupSends, message: FanOutMessage, chatId: string, teammateId: string): Promise<boolean> {
    sends.delivering.set(chatId);
    try {
      const sending = this.sendTo(sends, message, chatId, teammateId);
      await Promise.race([sending, sends.stopped]);
      if (sends.stopAsked())
        await this.endReplies(sends);
      return await sending;
    }
    finally {
      sends.delivering.set(null);
    }
  }

  private async sendTo(sends: GroupSends, { text, attachments }: FanOutMessage, chatId: string, teammateId: string): Promise<boolean> {
    if (Object.isNull(this.store.runningReplyOf(chatId))) {
      const outcome = await this.store.sendMessage(text, chatId, attachments, [], teammateId);
      this.keepQueued(sends, outcome?.waiting ?? null);
      sends.replies.update(t => new Set([...t, ...outcome?.result?.replies.map(u => u.id) ?? []]));
      return !Object.isNull(outcome);
    }
    const waiting = await this.store.addWaitingMessage(text, chatId, MessageDelivery.Queue, attachments, [], teammateId);
    this.keepQueued(sends, waiting);
    return !Object.isNull(waiting);
  }

  private keepQueued(sends: GroupSends, waiting: WaitingMessage | null): void {
    if (Object.isNull(waiting))
      return;
    this.store.followWaiting(waiting);
    sends.queued.update(t => [...t, waiting]);
  }
}
