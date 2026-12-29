/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, afterRenderEffect, ChangeDetectorRef, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, linkedSignal,
  type Signal, signal, untracked, viewChildren, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Approval, Chat, Message, Organization } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import { RequestFocus } from "../../models/request-focus";
import { RequestOutOfSight } from "../../models/request-out-of-sight";
import { RequestRoom } from "../../models/request-room";
import { RequestsBelow } from "../../models/requests-below";
import type { SourceChoices } from "../../models/source-choices";
import { WaitingNote } from "../../models/waiting-note";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { RequestSightService } from "../../services/request-sight.service";
import { WaitingRowComponent } from "../waiting-row/waiting-row.component";

@Component({
  selector: "nol-teamrun-request-out-of-sight",
  imports: [WaitingRowComponent],
  templateUrl: "./request-out-of-sight.component.html",
  styleUrls: ["../column.css", "./request-out-of-sight.component.css"]
})
export class RequestOutOfSightComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly formatter: FormatterService = inject(FormatterService);
  protected readonly sight: RequestSightService = inject(RequestSightService);
  private readonly injector: Injector = inject(Injector);
  private readonly changeDetector: ChangeDetectorRef = inject(ChangeDetectorRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly cards: Signal<readonly ElementRef<HTMLElement>[]> = viewChildren<ElementRef<HTMLElement>>("card");
  private askedIds: ReadonlySet<string> = new Set<string>();
  private isRoomDue: boolean = false;
  private height: number = 0;

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly history: InputSignal<HTMLElement> = input.required<HTMLElement>();
  public readonly isOpening: InputSignal<boolean> = input.required<boolean>();
  public readonly isReaderAtEnd: InputSignal<boolean> = input.required<boolean>();

  private readonly open: Signal<readonly Approval[]> = computed(() => this.store.pendingApprovalsIn(this.chatId()));
  private readonly checkedIds: WritableSignal<ReadonlySet<string>> = linkedSignal<string | null, ReadonlySet<string>>({
    source: () => this.isOpening() ? null : this.chatId(),
    computation: () => new Set<string>()
  });
  private readonly awayIds: WritableSignal<ReadonlySet<string>> = signal<ReadonlySet<string>>(new Set<string>());
  private readonly openingKey: Signal<string | null> = computed(() => this.isOpening() ? [this.chatId(), ...this.open().map(t => t.id)].join(Resources.classSeparator) : null);
  protected readonly isUnplaced: WritableSignal<boolean> = linkedSignal<string | null, boolean>({
    source: this.openingKey,
    computation: (key, before) => Object.isNull(key) ? before?.value === true : untracked(this.open).length > 0
  });

  private readonly below: Signal<readonly RequestOutOfSight[]> = computed(() => {
    const [top, organizations] = [this.store.conversation(this.chatId()), this.organizations.organizations()];
    return this.store.pendingApprovals().flatMap(t => this.belowOf(t, top, organizations));
  });
  private readonly choices: Signal<SourceChoices> = computed(() => this.store.sourceChoicesOf(this.chatId()));

  protected readonly resources: typeof Resources = Resources;
  protected readonly hidden: Signal<readonly RequestOutOfSight[]> = computed(() => {
    const [inView, checked, away, isUnplaced] = [this.sight.inView(), this.checkedIds(), this.awayIds(), this.isUnplaced()];
    const own = this.open().filter(t => isUnplaced || (checked.has(t.id) ? !inView.has(t.id) : away.has(t.id)))
      .map(t => new RequestOutOfSight(t, new WaitingNote(this.chatId(), t.messageId, this.nameOf(t), t.createdAt)));
    return [...own, ...this.below()].toSorted((a, b) => Date.parse(a.approval.createdAt) - Date.parse(b.approval.createdAt));
  });
  private readonly listChatId: Signal<string | null> = computed(() => this.hidden().length > 1 ? this.chatId() : null);
  protected readonly isListOpen: WritableSignal<boolean> = linkedSignal<string | null, boolean>({
    source: this.listChatId,
    computation: () => false
  });
  protected readonly openId: WritableSignal<string | null> = linkedSignal(() => this.hidden().map(t => t.id).find(t => this.choices().requestOf(t) === t) ?? null);
  protected readonly shown: Signal<readonly RequestOutOfSight[]> = computed(() => {
    const [hidden, openId] = [this.hidden(), this.openId()];
    if (!Object.isNull(openId))
      return hidden.filter(t => t.id === openId);
    return this.isListOpen() ? hidden.toReversed() : hidden.slice(0, 1);
  });
  protected readonly place: Signal<string> = computed(() => JSON.stringify([this.openId(), ...this.shown().map(t => t.id)]));

  public constructor() {
    const destroy = inject(DestroyRef);
    const room: WritableSignal<RequestRoom | null> = signal(null);
    const take = (): void => {
      if (!this.isRoomDue)
        this.takeRoom(room());
    };
    const changes = new MutationObserver(take);
    let frame = 0;
    const widths = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(take);
    });
    changes.observe(this.host, { attributes: true, characterData: true, childList: true, subtree: true });
    widths.observe(this.host);
    destroy.onDestroy(() => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      widths.disconnect();
      room()?.stop();
    });
    afterNextRender(() => {
      const viewport = this.viewport();
      if (!Object.isNull(viewport)) {
        widths.observe(viewport);
        room.set(new RequestRoom(this.history(), viewport, () => untracked(this.isReaderAtEnd)));
      }
    });
    afterRenderEffect(onCleanup => {
      const target = room();
      this.openingKey();
      if (Object.isNull(target) || !this.isUnplaced())
        return;
      const places = new ResizeObserver(() => this.settle(target));
      target.viewport.querySelectorAll(Resources.listRowsSelector).forEach(t => places.observe(t));
      onCleanup(() => places.disconnect());
    });
    afterRenderEffect(() => {
      this.cards();
      this.place();
      this.isOpening();
      this.isReaderAtEnd();
      this.isUnplaced();
      this.takeRoom(room());
      this.isRoomDue = false;
    });
    effect(() => {
      const ids = new Set(this.open().map(t => t.id));
      if (this.isOpening())
        this.askedIds = new Set<string>();
      else
        untracked(() => this.look(ids));
    });
    effect(() => {
      if (this.sight.looks() > 0)
        this.checkedIds.set(this.askedIds);
    });
    effect(() => this.keepFocus(this.hidden().map(t => t.id)));
  }

  protected toggle(id: string): void {
    this.openId.update(t => t === id ? null : id);
    this.choices().chooseRequest(id, this.openId());
  }

  protected toggleList(): void {
    const openId = this.openId();
    this.isRoomDue = true;
    if (Object.isNull(openId))
      this.isListOpen.update(t => !t);
    else {
      this.toggle(openId);
      this.isListOpen.set(true);
    }
    afterNextRender(() => this.host.querySelector<HTMLElement>(Resources.moreRequestsSelector)?.focus(), { injector: this.injector });
  }

  private belowOf(approval: Approval, top: Chat | null, organizations: readonly Organization[]): readonly RequestOutOfSight[] {
    const chat = this.store.chatOfReply(approval.messageId);
    return Object.isNull(chat) || !RequestsBelow.isBelow(chat, top, organizations) ? []
      : [new RequestOutOfSight(approval, new WaitingNote(chat.id, approval.messageId, null, approval.createdAt))];
  }

  private settle(room: RequestRoom): void {
    const { viewport } = room;
    if (!this.isUnplaced() || viewport.clientHeight === 0 || Object.isNull(viewport.querySelector(Resources.listRowSelector)))
      return;
    const away = this.open().map(t => t.id).filter(t => !RequestOutOfSightComponent.isInView(viewport, t));
    this.awayIds.set(new Set(away));
    this.isUnplaced.set(false);
    if (this.hidden().length === 0)
      return;
    this.isRoomDue = true;
    this.changeDetector.detectChanges();
    room.lift(this.host.offsetHeight);
  }

  private static isInView(viewport: HTMLElement, id: string): boolean {
    const { top, bottom } = viewport.getBoundingClientRect();
    return [...viewport.querySelectorAll(Resources.formatRequestCardSelector(id))].map(t => t.getBoundingClientRect())
      .some(t => t.bottom > top + Resources.requestSightInset && t.top < bottom - Resources.requestSightInset);
  }

  private look(ids: ReadonlySet<string>): void {
    if (ids.size === 0)
      this.askedIds = ids;
    else
      afterNextRender(() => {
        this.askedIds = ids;
        this.sight.look(this.viewport());
      }, { injector: this.injector });
  }

  private takeRoom(room: RequestRoom | null): void {
    const isUnplaced = untracked(this.isUnplaced);
    const height = this.cards().length === 0 || isUnplaced ? 0 : this.host.offsetHeight;
    const isLifting = height > this.height && Object.isNull(untracked(this.openId));
    this.height = height;
    if (!Object.isNull(room))
      this.sight.aboveCard(room.viewport, isUnplaced ? null : this.cards()[0]?.nativeElement ?? null, this.shown().map(t => t.approval.messageId));
    room?.want(height, isUnplaced || this.isRoomDue || isLifting || untracked(this.isOpening));
  }

  private keepFocus(ids: readonly string[]): void {
    const focused = this.host.ownerDocument.activeElement;
    const id = this.host.contains(focused) ? focused?.closest(`[${Resources.approvalIdAttribute}]`)?.getAttribute(Resources.approvalIdAttribute) : null;
    if (Object.isNullOrUndefined(id) || ids.includes(id))
      return;
    afterNextRender(() => {
      const next = [...this.host.querySelectorAll<HTMLElement>(Resources.answerLineNextSelector)].at(-1);
      if (Object.isUndefined(next))
        RequestFocus.moveOn(this.context, this.chatId(), []);
      else
        next.focus();
    }, { injector: this.injector });
  }

  private viewport(): HTMLElement | null {
    return this.history().querySelector<HTMLElement>(Resources.listViewportSelector);
  }

  private nameOf(approval: Approval): string {
    const reply = this.replyOf(approval);
    return Object.isNull(reply) ? Resources.wakeTeammateName : this.formatter.authorLabel(reply, this.store.kinds(), this.store.providers());
  }

  private replyOf(approval: Approval): Message | null {
    return this.store.workingReplies().find(t => t.id === approval.messageId) ?? this.store.historyOf(this.chatId())?.find(approval.messageId) ?? null;
  }
}
