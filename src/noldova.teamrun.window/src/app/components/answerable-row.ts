/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, afterRenderEffect, computed, effect, ElementRef, inject, Injector, linkedSignal, type OutputEmitterRef, type Signal, untracked,
  type WritableSignal
} from "@angular/core";

import "@noldova/context.core";
import type { Approval, QuestionAnswer } from "@noldova/teamrun.protocol";
import { ButtonVariant, OverlaySide } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { AnswerLineRow } from "../models/answer-line-row";
import type { RequestOutOfSight } from "../models/request-out-of-sight";
import { RequestSource } from "../models/request-source";
import { UnseenCharacters } from "../models/unseen-characters";
import { ChatStoreService } from "../services/chat-store.service";
import { ClockService } from "../services/clock.service";

export abstract class AnswerableRow {
  private static count: number = 0;

  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly clock: ClockService = inject(ClockService);
  protected readonly injector: Injector = inject(Injector);
  protected readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private offeredAt: number = Number.NEGATIVE_INFINITY;

  public abstract readonly request: Signal<RequestOutOfSight>;
  public abstract readonly isOpen: Signal<boolean>;
  public abstract readonly place: Signal<string>;
  public abstract readonly rows: Signal<HTMLElement>;
  public abstract readonly toggled: OutputEmitterRef<void>;
  protected abstract readonly what: Signal<ElementRef<HTMLElement>>;

  private readonly isWhole: WritableSignal<boolean> = linkedSignal<string, boolean>({ source: () => this.place(), computation: () => false });
  private readonly cutAt: WritableSignal<number> = linkedSignal<string, number>({ source: () => this.place(), computation: () => 0 });
  private readonly approval: Signal<Approval> = computed(() => this.request().approval);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly id: string = `${Resources.waitingRowIdPrefix}${AnswerableRow.count++}`;
  protected readonly cardId: string = `${this.id}${Resources.answerLineCardSuffix}`;
  protected readonly source: Signal<RequestSource> = computed(() => new RequestSource(this.request().note, this.store));
  protected readonly row: Signal<AnswerLineRow> = computed(() => {
    const { approval, note } = this.request();
    return new AnswerLineRow(approval, this.store.folderOf(note.chatId));
  });
  protected readonly isNamed: Signal<boolean> = computed(() => !this.isOpen() && Resources.namedAnswerKinds.includes(this.row().approval.kind));
  protected readonly label: Signal<string | null> = computed(() => this.isNamed() || this.row().isQuestion ? null : this.row().heading);
  protected readonly hasWords: Signal<boolean> = computed(() => !this.isOpen() || this.row().isQuestion || Object.isNull(this.label()));
  protected readonly allows: Signal<boolean> = computed(() => this.row().canAllow && !this.row().isCut && this.isWhole());
  protected readonly isSending: Signal<boolean> = computed(() => this.store.answerOf(this.request().id)?.isSending === true);

  protected constructor() {
    this.host.addEventListener("click", t => this.ignoreEarlyAnswer(t), { capture: true });
    effect(() => {
      this.place();
      this.approval();
      this.allows();
      this.readOffer();
      this.offeredAt = this.clock.now();
    });
    afterRenderEffect(onCleanup => {
      const [what, others] = [this.what().nativeElement, this.sizedParts()];
      this.row();
      this.place();
      const sizes = new ResizeObserver(() => this.measure(what));
      for (const part of [what, ...others])
        sizes.observe(part);
      untracked(() => this.measure(what));
      onCleanup(() => sizes.disconnect());
    });
  }

  protected labelOf(label: string): string {
    return UnseenCharacters.escape(label);
  }

  protected isSendingOf(optionId: string): boolean {
    return this.isSending() && this.store.answerOf(this.request().id)?.optionId === optionId;
  }

  protected review(): void {
    if (!this.isOffered())
      return;
    this.toggled.emit();
    afterNextRender(() => this.host.querySelector<HTMLElement>(Resources.answerLineCardFocusSelector)?.focus({ preventScroll: true }),
      { injector: this.injector });
  }

  protected allow(): void {
    const { allow } = this.row();
    if (!this.isOffered() || !this.allows() || Object.isNull(allow))
      return;
    this.measure(this.what().nativeElement);
    if (this.allows())
      this.send(allow.id, null);
  }

  protected decide(optionId: string): void {
    this.send(optionId, null);
  }

  protected answer(answers: readonly QuestionAnswer[]): void {
    this.send(Resources.answerOptionId, answers);
  }

  protected skip(): void {
    this.send(Resources.skipOptionId, null);
  }

  protected ignoreHeldKey(event: KeyboardEvent): void {
    if (event.repeat && Resources.heldKeys.includes(event.key) && event.target instanceof HTMLButtonElement)
      event.preventDefault();
  }

  protected abstract readOffer(): void;

  protected abstract sizedParts(): readonly HTMLElement[];

  protected abstract measureParts(): void;

  private send(optionId: string, answers: readonly QuestionAnswer[] | null): void {
    if (this.isOffered() && this.approval().options.some(t => t.id === optionId))
      void this.store.decide(this.request().id, optionId, answers);
  }

  private isOffered(): boolean {
    return !this.isNew() && this.store.pendingApprovals().includes(this.approval());
  }

  private isNew(): boolean {
    const elapsed = this.clock.now() - this.offeredAt;
    return elapsed >= 0 && elapsed < Resources.answerLineGuardMilliseconds;
  }

  private ignoreEarlyAnswer(event: Event): void {
    if (this.isNew() && event.target instanceof Element && !Object.isNull(event.target.closest(Resources.answerLineCardAnswerSelector)))
      event.stopPropagation();
  }

  private measure(what: HTMLElement): void {
    const width = this.rows().clientWidth;
    if (what.scrollWidth > what.clientWidth)
      this.cutAt.set(Math.max(this.cutAt(), width));
    this.isWhole.set(width > this.cutAt());
    this.measureParts();
  }
}
