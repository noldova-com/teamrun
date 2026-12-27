/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgComponentOutlet } from "@angular/common";
import { Component, computed, createEnvironmentInjector, DestroyRef, effect, EnvironmentInjector, inject, linkedSignal, model, type ModelSignal, type Signal, signal,
  type Type, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import { type AttachmentInput, MessageAuthor, MessageDelivery, MessageStatus, OrganizationTarget, OrganizationTargetKind, type WaitingMessage } from "@noldova/teamrun.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { ComposerFanOut } from "../../models/composer-fan-out";
import { OrganizationRecipientRow } from "../../models/organization-recipient-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { KeptComposerDraftService } from "../../services/kept-composer-draft.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ComposerComponent } from "../composer/composer.component";
import { HistoryComponent } from "../history/history.component";

@Component({
  selector: "nol-teamrun-organization-chat",
  imports: [ComposerComponent, NgComponentOutlet, TooltipDirective],
  providers: [OrganizationStoreService.provider, KeptComposerDraftService.provider],
  templateUrl: "./organization-chat.component.html",
  styleUrl: "./organization-chat.component.css"
})
export class OrganizationChatComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationStoreService = inject(OrganizationStoreService);
  private readonly keptDrafts: KeptComposerDraftService = inject(KeptComposerDraftService);
  private readonly opened: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly ended: WritableSignal<ReadonlyMap<string, MessageStatus>> = signal(new Map());
  private readonly latest: WritableSignal<ReadonlyMap<string, MessageStatus>> = signal(new Map());
  private readonly opening: Map<string, Promise<string | null>> = new Map();
  private readonly reading: Set<string> = new Set();
  private readonly sending: WritableSignal<boolean> = signal(false);
  private readonly delivering: WritableSignal<string | null> = signal(null);
  private readonly stopAsked: WritableSignal<boolean> = signal(false);
  private readonly sentTo: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly skipped: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly queued: Map<string, WaitingMessage> = new Map();
  private readonly replying: Signal<readonly string[]> = computed(() => [...this.sentTo()].filter(t => !Object.isNull(this.store.runningReplyOf(t))));
  private readonly running: Signal<boolean> = computed(() => this.sending() || this.replying().length > 0);
  private readonly errorSignal: WritableSignal<string | null> = linkedSignal({ source: () => this.target(), computation: (): string | null => null });
  private earlier: Promise<unknown> = Promise.resolve();
  private stops: number = 0;

  public readonly target: ModelSignal<OrganizationTarget> = model.required<OrganizationTarget>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly history: Type<HistoryComponent> = HistoryComponent;
  protected readonly queue: MessageDelivery = MessageDelivery.Queue;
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
    const names = this.store.teammates().filter(t => missed.includes(t.id)).map(t => t.name);
    return names.length === 0 ? null : Resources.formatOrganizationMissed(names);
  });
  protected readonly fanOut: ComposerFanOut = new ComposerFanOut((text, attachments, sources) => this.sendToEach(text, attachments, sources),
    computed(() => Resources.formatOrganizationReach(this.recipients().length)), this.running, computed(() => this.stopAsked() && this.running()), () => this.stop());
  protected readonly rows: Signal<readonly OrganizationRecipientRow[]> = computed(() => this.recipients()
    .flatMap(id => this.store.teammates().filter(t => t.id === id)).map(teammate => {
    const chatId = this.chatOf(teammate.id);
    const status = this.skipped().has(teammate.id) ? MessageStatus.Cancelled
      : Object.isNull(chatId) ? undefined : this.store.runningReplyOf(chatId)?.status ?? this.ended().get(chatId) ?? this.latest().get(chatId);
    return new OrganizationRecipientRow(teammate.id, teammate.name,
      Object.isUndefined(status) ? Resources.organizationRecipientNoReply : Resources.organizationRecipientStatusLabels[status]);
  }));

  public constructor() {
    const stopWatching = this.store.onReplyEnded(t => this.ended.update(u => new Map(u).set(t.chatId, t.status)));
    inject(DestroyRef).onDestroy(() => {
      stopWatching();
      this.environment.destroy();
    });
    effect(() => {
      const teammateId = this.teammateId();
      if (!Object.isNull(teammateId) && this.store.loaded() && Object.isNull(this.chatId()))
        untracked(() => void this.open(teammateId));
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
  }

  protected choose(teammateId: string): void {
    this.target.set(OrganizationTarget.teammate(teammateId));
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

  private chatOf(teammateId: string): string | null {
    const organizationId = this.organizations.id();
    return this.store.organizationChatOf(organizationId, teammateId)?.id ?? this.opened().get(Resources.formatOrganizationChatKey(organizationId, teammateId)) ?? null;
  }

  private open(teammateId: string): Promise<string | null> {
    const key = Resources.formatOrganizationChatKey(this.organizations.id(), teammateId);
    const pending = this.opening.get(key);
    if (!Object.isUndefined(pending))
      return pending;
    const target = this.target();
    const opening = this.organizations.requestOrganizationChat(teammateId).then(chat => {
      this.opening.delete(key);
      this.opened.update(t => new Map(t).set(key, chat.id));
      return chat.id;
    }, (error: unknown) => {
      this.opening.delete(key);
      if (this.target().equals(target))
        this.errorSignal.set(OrganizationStoreService.messageOf(error));
      return null;
    });
    this.opening.set(key, opening);
    return opening;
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

  private sendToEach(text: string, attachments: readonly AttachmentInput[], sources: readonly string[]): Promise<boolean> {
    const key = this.draftKey();
    const recipients = this.recipients();
    const stops = this.stops;
    const sending = this.earlier.then(() => this.stops === stops && this.sendNext(key, recipients, text, attachments, sources));
    this.earlier = Promise.allSettled([sending]);
    return sending;
  }

  private async sendNext(key: string, recipients: readonly string[], text: string, attachments: readonly AttachmentInput[],
    sources: readonly string[]): Promise<boolean> {
    const reached = this.keptDrafts.reachedBy(key, text, sources);
    this.keptDrafts.miss(key, []);
    this.errorSignal.set(null);
    this.stopAsked.set(false);
    this.sentTo.set(new Set());
    this.skipped.set(new Set());
    this.queued.clear();
    this.sending.set(true);
    try {
      let isTakenBack = false;
      const unreached = recipients.filter(t => !reached.has(t));
      for (const teammateId of unreached) {
        const chatId = this.stopAsked() ? null : this.chatOf(teammateId) ?? await this.open(teammateId);
        if (this.stopAsked()) {
          this.skipped.set(new Set(unreached.slice(unreached.indexOf(teammateId))));
          break;
        }
        if (!Object.isNull(chatId) && await this.deliver(text, chatId, attachments, teammateId)) {
          reached.add(teammateId);
          this.sentTo.update(t => new Set(t).add(chatId));
        }
        else if (this.stopAsked()) {
          this.skipped.set(new Set(unreached.slice(unreached.indexOf(teammateId))));
          isTakenBack = reached.size === 0;
          break;
        }
      }
      if (isTakenBack) {
        this.stopAsked.set(false);
        return false;
      }
      const isStopped = this.stopAsked();
      if (isStopped)
        await this.stopReplies();
      const missed = isStopped ? [] : unreached.filter(t => !reached.has(t));
      this.keptDrafts.miss(key, missed);
      if (missed.length === 0)
        reached.clear();
      return missed.length === 0;
    }
    finally {
      this.sending.set(false);
    }
  }

  private async stop(): Promise<void> {
    this.stops++;
    this.stopAsked.set(true);
    const delivering = this.delivering();
    if (!this.sending())
      await this.stopReplies();
    else if (!Object.isNull(delivering))
      await this.store.takeBack(delivering);
  }

  private async stopReplies(): Promise<void> {
    const queued = [...this.queued.values()].filter(t => this.store.waitingOf(t.chatId).some(u => u.id === t.id));
    this.queued.clear();
    await Promise.all([...queued.map(t => this.store.removeWaiting(t)), ...this.replying().map(t => this.store.stop(t))]);
    this.stopAsked.set(false);
  }

  private async deliver(text: string, chatId: string, attachments: readonly AttachmentInput[], teammateId: string): Promise<boolean> {
    this.delivering.set(chatId);
    try {
      return await this.sendTo(text, chatId, attachments, teammateId);
    }
    finally {
      this.delivering.set(null);
    }
  }

  private async sendTo(text: string, chatId: string, attachments: readonly AttachmentInput[], teammateId: string): Promise<boolean> {
    if (Object.isNull(this.store.runningReplyOf(chatId))) {
      const outcome = await this.store.sendMessage(text, chatId, attachments, [], teammateId);
      this.keepQueued(chatId, outcome?.waiting ?? null);
      return !Object.isNull(outcome);
    }
    const waiting = await this.store.addWaitingMessage(text, chatId, MessageDelivery.Queue, attachments, [], teammateId);
    this.keepQueued(chatId, waiting);
    return !Object.isNull(waiting);
  }

  private keepQueued(chatId: string, waiting: WaitingMessage | null): void {
    if (!Object.isNull(waiting))
      this.queued.set(chatId, waiting);
  }
}
