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
import type { Approval, Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import { RequestFocus } from "../../models/request-focus";
import { RequestOutOfSight } from "../../models/request-out-of-sight";
import { RequestRoom } from "../../models/request-room";
import { WaitingNote } from "../../models/waiting-note";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { RequestSightService } from "../../services/request-sight.service";
import { WaitingLineComponent } from "../waiting-line/waiting-line.component";

@Component({
  selector: "nol-teamrun-request-out-of-sight",
  imports: [WaitingLineComponent],
  templateUrl: "./request-out-of-sight.component.html",
  styleUrls: ["../column.css", "./request-out-of-sight.component.css"]
})
export class RequestOutOfSightComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly sight: RequestSightService = inject(RequestSightService);
  private readonly injector: Injector = inject(Injector);
  private readonly changeDetector: ChangeDetectorRef = inject(ChangeDetectorRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly cards: Signal<readonly ElementRef<HTMLElement>[]> = viewChildren<ElementRef<HTMLElement>>("card");
  private askedIds: ReadonlySet<string> = new Set<string>();
  private shownId: string | null = null;
  private isRoomDue: boolean = false;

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

  protected readonly resources: typeof Resources = Resources;
  protected readonly shown: Signal<readonly RequestOutOfSight[]> = computed(() => {
    const [inView, checked, away, isUnplaced] = [this.sight.inView(), this.checkedIds(), this.awayIds(), this.isUnplaced()];
    const hidden = this.open().filter(t => isUnplaced || (checked.has(t.id) ? !inView.has(t.id) : away.has(t.id)));
    return hidden.slice(0, 1).map(t => new RequestOutOfSight(t.id, new WaitingNote(this.chatId(), t.messageId, this.nameOf(t), t.createdAt), hidden.length - 1));
  });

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
      if (!Object.isNull(viewport))
        room.set(new RequestRoom(this.history(), viewport, () => untracked(this.isReaderAtEnd)));
    });
    afterRenderEffect(onCleanup => {
      const target = room();
      this.openingKey();
      if (Object.isNull(target) || !this.isUnplaced())
        return;
      const places = new ResizeObserver(() => this.place(target));
      target.viewport.querySelectorAll(Resources.listRowsSelector).forEach(t => places.observe(t));
      onCleanup(() => places.disconnect());
    });
    afterRenderEffect(() => {
      this.cards();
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
    effect(() => this.keepFocus(this.shown()[0]?.approvalId ?? null));
  }

  private place(room: RequestRoom): void {
    const { viewport } = room;
    if (!this.isUnplaced() || viewport.clientHeight === 0 || Object.isNull(viewport.querySelector(Resources.listRowSelector)))
      return;
    const away = this.open().map(t => t.id).filter(t => !RequestOutOfSightComponent.isInView(viewport, t));
    this.awayIds.set(new Set(away));
    this.isUnplaced.set(false);
    if (away.length === 0)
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
    room?.want(this.cards().length === 0 || isUnplaced ? 0 : this.host.offsetHeight, isUnplaced || this.isRoomDue || untracked(this.isOpening));
  }

  private keepFocus(id: string | null): void {
    const isLeft = !Object.isNull(this.shownId) && this.shownId !== id && this.host.contains(this.host.ownerDocument.activeElement);
    this.shownId = id;
    if (isLeft)
      afterNextRender(() => RequestFocus.moveOn(this.context, this.chatId(), [this.host]), { injector: this.injector });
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
