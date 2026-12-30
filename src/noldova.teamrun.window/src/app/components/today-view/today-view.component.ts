/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, EnvironmentInjector, inject, Injector, linkedSignal, type Signal, signal,
  untracked, viewChild, type WritableSignal
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { PersonFlag } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatAction } from "../../enums/chat-action";
import type { IIdentified } from "../../interfaces/i-identified";
import type { FinishedRow } from "../../models/finished-row";
import type { HeldRow } from "../../models/held-row";
import { HeldRows } from "../../models/held-rows";
import type { RequestOutOfSight } from "../../models/request-out-of-sight";
import { SecondClick } from "../../models/second-click";
import type { SignedOutAccount } from "../../models/signed-out-account";
import type { WorkingRow } from "../../models/working-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { NeedsYouService } from "../../services/needs-you.service";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { WorkStoreService } from "../../services/work-store.service";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { TodayFinishedComponent } from "../today-finished/today-finished.component";
import { TodayRequestComponent } from "../today-request/today-request.component";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-view",
  imports: [ButtonComponent, KeepsTabDirective, TodayFinishedComponent, TodayRequestComponent, TodayRowComponent, TooltipDirective],
  providers: [ChatStoreService.provider, NeedsYouService.provider, WorkStoreService],
  templateUrl: "./today-view.component.html",
  styleUrls: ["../today-words.css", "../today-list.css", "./today-view.component.css"]
})
export class TodayViewComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly kept: PersonFlagStoreService = PersonFlagStoreService.of(this.context);
  private readonly clock: ClockService = inject(ClockService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly page: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("page");
  private readonly isHeld: WritableSignal<boolean> = signal(false);
  private stopHolding: (() => void) | null = null;

  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly needs: NeedsYouService = inject(NeedsYouService);
  protected readonly work: WorkStoreService = inject(WorkStoreService);
  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly needsHeadingId: string = Resources.todayNeedsHeadingId;
  protected readonly workingHeadingId: string = Resources.todayWorkingHeadingId;
  protected readonly now: WritableSignal<number> = signal(this.clock.now());
  protected readonly requests: HeldRows<RequestOutOfSight> = new HeldRows(this.needs.requests, this.isHeld);
  protected readonly accounts: HeldRows<SignedOutAccount> = new HeldRows(this.needs.accounts, this.isHeld);
  protected readonly flags: HeldRows<PersonFlag> = new HeldRows(this.needs.flags, this.isHeld);
  protected readonly working: HeldRows<WorkingRow> = new HeldRows(this.work.working, this.isHeld, true);
  protected readonly finished: HeldRows<FinishedRow> = new HeldRows(this.work.finished, this.isHeld, true);
  private readonly lists: readonly HeldRows<IIdentified>[] = [this.requests, this.accounts, this.flags, this.working, this.finished];
  private readonly hasRows: Signal<boolean> = computed(() => this.lists.some(t => t.rows().length > 0));
  protected readonly hasNeeds: Signal<boolean> = computed(() => this.requests.rows().length + this.accounts.rows().length + this.flags.rows().length > 0);
  protected readonly isEmpty: Signal<boolean> = computed(() => this.work.isRead() && !this.hasRows());
  protected readonly isFailed: Signal<boolean> = linkedSignal<boolean, boolean>({
    source: this.work.isFailed,
    computation: (isFailed, before) => this.isHeld() && !Object.isUndefined(before) ? before.value : isFailed
  });
  protected readonly openId: WritableSignal<string | null> = linkedSignal<readonly HeldRow<RequestOutOfSight>[], string | null>({
    source: this.requests.rows,
    computation: (requests, before) => requests.find(t => t.row.id === before?.value)?.row.id ?? null
  });
  protected readonly place: Signal<string> = computed(() => JSON.stringify([this.openId(), ...this.requests.rows().map(t => t.row.id)]));

  public constructor() {
    const isShown = inject(WindowPartTokens.shown);
    const isActive = inject(WindowPartTokens.activeDocument);
    const environment = inject(EnvironmentInjector);
    const follows = [
      effect(() => {
        const active = isActive();
        untracked(() => this.store.showToday(active));
      }, { injector: environment }),
      effect(onCleanup => {
        if (!isShown())
          return;
        untracked(() => this.now.set(this.clock.now()));
        onCleanup(this.clock.every(Resources.minuteMilliseconds, () => this.now.set(this.clock.now())));
      }, { injector: environment })
    ];
    effect(() => {
      for (const rows of this.lists)
        rows.rows();
      this.isFailed();
      untracked(() => {
        this.now.set(this.clock.now());
        this.keepFocus();
      });
    });
    this.host.addEventListener("pointermove", () => this.hold(), { passive: true });
    this.host.addEventListener("pointerleave", () => this.release());
    inject(DestroyRef).onDestroy(() => {
      this.stopHolding?.();
      follows.forEach(t => t.destroy());
      this.store.showToday(false);
    });
  }

  protected toggle(id: string): void {
    this.openId.update(t => t === id ? null : id);
  }

  protected readAgain(): void {
    this.release();
    void this.work.read();
  }

  protected chatOf(chatId: string): string {
    return ConversationActions.titleOf(this.context, this.store, chatId);
  }

  protected tooltipOf(chatId: string): string | null {
    return ConversationActions.tooltipOf(this.context, this.store, chatId);
  }

  protected chatsOf(row: WorkingRow): string {
    return row.chatCount === 1 ? this.chatOf(row.chatId) : Resources.formatChatCount(row.chatCount);
  }

  protected chatsTooltipOf(row: WorkingRow): string | null {
    return row.chatCount === 1 ? this.tooltipOf(row.chatId) : null;
  }

  protected flagIdOf(flag: PersonFlag): string {
    return Resources.formatTodayFlagId(flag.id);
  }

  protected flagNameIdOf(flag: PersonFlag): string {
    return `${this.flagIdOf(flag)}${Resources.waitingRowNameSuffix}`;
  }

  protected flagChatIdOf(flag: PersonFlag): string {
    return `${this.flagIdOf(flag)}${Resources.todayChatSuffix}`;
  }

  protected flagContextOf(flag: PersonFlag): string {
    return `${this.flagNameIdOf(flag)} ${this.flagIdOf(flag)} ${this.flagChatIdOf(flag)}`;
  }

  protected showReply(chatId: string, messageId: string): void {
    ConversationActions.showReplyClicked(this.context, this.store, chatId, messageId);
  }

  protected keepReply(chatId: string, messageId: string): Promise<void> {
    return ConversationActions.showReplyAsync(this.context, this.store, chatId, messageId, false);
  }

  protected showFlag(flag: PersonFlag): Promise<void> {
    SecondClick.watch(document, () => void this.keepFlag(flag));
    return ConversationActions.showNewestFlagAsync(this.context, this.store, [flag]);
  }

  protected keepFlag(flag: PersonFlag): Promise<void> {
    return ConversationActions.showNewestFlagAsync(this.context, this.store, [flag], false);
  }

  protected answerAsync(flag: PersonFlag): Promise<void> {
    this.kept.ask(flag);
    return ConversationActions.showNewestFlagAsync(this.context, this.store, [flag]);
  }

  protected async endAsync(flag: PersonFlag): Promise<void> {
    await this.kept.endAsync(flag).catch(() => this.store.reportFailure(ChatAction.EndFlag, flag.id, Resources.flagNotEnded, flag.chatId));
  }

  protected signIn(providerId: string): void {
    void this.store.signInProvider(providerId);
  }

  protected async clearAsync(): Promise<void> {
    try {
      await this.work.clearAsync(this.finished.rows().flatMap(t => t.row.works.map(u => u.replyId)));
    }
    catch {
      this.store.reportFailure(ChatAction.ClearFinished, Resources.todayFinishedHeadingId, Resources.todayNotCleared, null);
      return;
    }
    this.release();
    const { activeElement, body } = this.host.ownerDocument;
    if (activeElement === body || this.host.contains(activeElement))
      this.page().nativeElement.focus();
  }

  private hold(): void {
    if (!this.hasRows())
      return;
    this.stopHolding?.();
    this.stopHolding = this.clock.after(Resources.todayHoldMilliseconds, () => this.release());
    this.isHeld.set(true);
  }

  private release(): void {
    this.stopHolding?.();
    this.stopHolding = null;
    if (!this.isHeld())
      return;
    const focused = this.focused();
    const wasInView = !Object.isNull(focused) && this.isInView(focused);
    this.isHeld.set(false);
    if (wasInView)
      afterNextRender(() => {
        if (this.focused() === focused)
          focused.scrollIntoView({ block: "nearest" });
      }, { injector: this.injector });
  }

  private keepFocus(): void {
    const row = this.host.ownerDocument.activeElement?.closest<HTMLElement>(Resources.todayRowSelector);
    if (Object.isNullOrUndefined(row) || !this.host.contains(row))
      return;
    const isHeld = this.isHeld();
    const index = this.openers().findIndex(t => row.contains(t));
    afterNextRender(() => {
      if (row.isConnected && !row.inert)
        return;
      const openers = this.openers();
      const next = isHeld ? this.nearestInView(row, openers) : openers[Math.min(index, openers.length - 1)];
      (next ?? this.page().nativeElement).focus();
    }, { injector: this.injector });
  }

  private nearestInView(row: HTMLElement, openers: readonly HTMLElement[]): HTMLElement | undefined {
    const { top } = row.getBoundingClientRect();
    return openers.filter(t => this.isInView(t))
      .toSorted((a, b) => Math.abs(a.getBoundingClientRect().top - top) - Math.abs(b.getBoundingClientRect().top - top))[0];
  }

  private focused(): Element | null {
    const { activeElement } = this.host.ownerDocument;
    return this.host.contains(activeElement) ? activeElement : null;
  }

  private isInView(element: Element): boolean {
    const [shown, view] = [element.getBoundingClientRect(), this.host.getBoundingClientRect()];
    return shown.top >= view.top && shown.bottom <= view.bottom;
  }

  private openers(): readonly HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>(Resources.todayOpenerSelector)];
  }
}
