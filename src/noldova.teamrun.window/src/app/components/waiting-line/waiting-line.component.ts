/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector,
  input, type InputSignal, LOCALE_ID, type Signal, signal,
  untracked, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, type QuestionAnswer } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, type LinkOpenEvent, type MentionCandidate, PermissionCardComponent, type PermissionRequest, PermissionStatus }
  from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { AnswerLineRow } from "../../models/answer-line-row";
import { ApprovalAnswer } from "../../models/approval-answer";
import { ApprovalPermission } from "../../models/approval-permission";
import { MessageControlState } from "../../models/message-control-state";
import { UnseenCharacters } from "../../models/unseen-characters";
import type { WaitingNote } from "../../models/waiting-note";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";
import { QuestionCardComponent } from "../question-card/question-card.component";

@Component({
  selector: "nol-teamrun-waiting-line",
  imports: [ButtonComponent, PermissionCardComponent, QuestionCardComponent],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./waiting-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "./waiting-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class WaitingLineComponent {
  private static count: number = 0;

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly locale: string = inject(LOCALE_ID);
  private readonly injector: Injector = inject(Injector);
  private readonly clock: ClockService = inject(ClockService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly width: WritableSignal<number> = signal(0);
  private readonly cutWidths: WritableSignal<ReadonlyMap<string, number>> = signal(new Map());

  public readonly note: InputSignal<WaitingNote> = input.required<WaitingNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly id: string = `${Resources.answerLineIdPrefix}${WaitingLineComponent.count++}`;
  protected readonly controls: MessageControlState = new MessageControlState();
  protected readonly openId: WritableSignal<string | null> = signal(null);
  protected readonly chat: Signal<Chat | null> = computed(() => this.store.conversation(this.note().chatId));
  protected readonly isWaiting: Signal<boolean> = computed(() => {
    const { messageId } = this.note();
    return !Object.isNull(messageId) && this.store.pendingApprovalsOf(messageId).length > 0;
  });
  protected readonly glyph: Signal<string> = computed(() => this.isWaiting() ? Resources.waitingGlyph : Resources.usageStoppedGlyph);
  protected readonly name: Signal<string> = computed(() => {
    const teammateId = this.chat()?.organizationChat?.teammateId;
    return this.note().teammateName ?? this.store.teammates().find(t => t.id === teammateId)?.name ?? Resources.wakeTeammateName;
  });
  protected readonly text: Signal<string> = computed(() => Resources.formatWaitingLine(this.name(), this.isWaiting()));
  protected readonly time: Signal<string> = computed(() => Resources.formatNoteLineTime(formatDate(this.note().createdAt, Resources.noteLineTimeFormat, this.locale)));
  protected readonly rows: Signal<readonly AnswerLineRow[]> = computed(() => {
    const { messageId } = this.note();
    return Object.isNull(messageId) ? [] : AnswerLineRow.of(this.store.approvalsOf(messageId));
  });
  protected readonly first: Signal<AnswerLineRow | null> = computed(() => this.rows().find(t => t.isPending) ?? null);
  protected readonly providerName: Signal<string | null> = computed(() => {
    const teammateId = this.chat()?.organizationChat?.teammateId;
    const providerId = this.store.teammates().find(t => t.id === teammateId)?.providerId;
    const kind = this.store.providers().find(t => t.id === providerId)?.kind;
    return this.store.kinds().find(t => t.id === kind)?.displayName ?? null;
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;

  public constructor() {
    effect(() => {
      const { chatId, messageId } = this.note();
      if (!Object.isNull(messageId))
        untracked(() => void this.store.readReplyApprovals(chatId, messageId));
    });
    const sizes = new ResizeObserver(() => this.width.set(this.host.clientWidth));
    sizes.observe(this.host);
    inject(DestroyRef).onDestroy(() => sizes.disconnect());
    afterRenderEffect(() => this.measure(this.width(), this.first(), this.cutWidths()));
  }

  protected isOpen(row: AnswerLineRow): boolean {
    return this.openId() === row.approval.id;
  }

  protected isNext(row: AnswerLineRow): boolean {
    return row.isPending && row !== this.first();
  }

  protected headingOf(row: AnswerLineRow): string | null {
    return Object.isNull(row.heading) || !this.isNext(row) ? row.heading : Resources.formatAnswerLineNext(row.heading);
  }

  protected allowsOnLine(row: AnswerLineRow): boolean {
    return row.canAllow && !this.cutWidths().has(row.approval.id);
  }

  protected labelOf(label: string): string {
    return UnseenCharacters.escape(label);
  }

  protected isSending(row: AnswerLineRow): boolean {
    return this.store.answerOf(row.approval.id)?.isSending === true;
  }

  protected isSendingOf(row: AnswerLineRow, optionId: string): boolean {
    return this.store.answerOf(row.approval.id)?.optionId === optionId && this.isSending(row);
  }

  protected isRefused(row: AnswerLineRow): boolean {
    return this.store.isAnswerRefused(row.approval.id);
  }

  protected decidedText(row: AnswerLineRow): string | null {
    const { decidedAt } = row.approval;
    return Object.isNull(decidedAt) || row.isQuestion || !(row.isAllowed || row.isDenied) ? null
      : Resources.formatAnswerLineDecidedBy(this.isToday(decidedAt) ? this.times.time(decidedAt) : this.times.dateTime(decidedAt));
  }

  protected answerOf(row: AnswerLineRow): ApprovalAnswer | null {
    const answer = this.store.answerOf(row.approval.id);
    const { decidedAt } = row.approval;
    if (!Object.isNull(answer) || Object.isNull(decidedAt) || row.isQuestion)
      return answer;
    const chosen = row.chosen;
    return Object.isNull(chosen) ? new ApprovalAnswer(String.empty, PermissionStatus.Withdrawn, new Date(decidedAt))
      : new ApprovalAnswer(chosen.id, PermissionStatus.Decided, new Date(decidedAt));
  }

  protected requestOf(row: AnswerLineRow): PermissionRequest | null {
    return row.isQuestion ? null : ApprovalPermission.toRequest(row.approval, this.name(), this.answerOf(row), this.providerName(), this.chat()?.title ?? null);
  }

  protected toggleId(row: AnswerLineRow): string {
    return `${this.id}-${row.approval.id}`;
  }

  protected wordsId(row: AnswerLineRow): string {
    return `${this.toggleId(row)}${Resources.answerLineWordsSuffix}`;
  }

  protected cardId(row: AnswerLineRow): string {
    return `${this.toggleId(row)}${Resources.answerLineCardSuffix}`;
  }

  protected toggle(row: AnswerLineRow): void {
    this.openId.update(t => t === row.approval.id ? null : row.approval.id);
  }

  protected allow(row: AnswerLineRow, event: Event): void {
    const held = this.current(row);
    if (!Object.isNull(held) && this.allowsOnLine(held) && !Object.isNull(held.allow))
      this.send(held, held.allow.id, null, event);
  }

  protected deny(row: AnswerLineRow, event: Event): void {
    const held = this.current(row);
    if (!Object.isNull(held) && !Object.isNull(held.deny))
      this.send(held, held.deny.id, null, event);
  }

  protected decide(row: AnswerLineRow, optionId: string): void {
    const held = this.current(row);
    if (!Object.isNull(held) && held.approval.options.some(t => t.id === optionId))
      this.send(held, optionId, null, null);
  }

  protected answer(row: AnswerLineRow, answers: readonly QuestionAnswer[]): void {
    const held = this.current(row);
    if (!Object.isNull(held))
      this.send(held, Resources.answerOptionId, answers, null);
  }

  protected skip(row: AnswerLineRow): void {
    const held = this.current(row);
    if (!Object.isNull(held))
      this.send(held, Resources.skipOptionId, null, null);
  }

  protected open(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.store.folderOf(this.note().chatId));
  }

  protected openFile(target: string): void {
    const { chatId } = this.note();
    this.links.openChatFile(target, chatId, this.store.folderOf(chatId));
  }

  private current(row: AnswerLineRow): AnswerLineRow | null {
    return this.rows().find(t => t.approval.id === row.approval.id && t.isPending) ?? null;
  }

  private send(row: AnswerLineRow, optionId: string, answers: readonly QuestionAnswer[] | null, event: Event | null): void {
    const isKeyboard = event instanceof MouseEvent && event.detail === 0;
    void this.store.decide(row.approval.id, optionId, answers).then(isSettled => {
      if (isSettled && isKeyboard)
        afterNextRender(() => this.host.querySelector<HTMLElement>(`#${CSS.escape(this.toggleId(row))}`)?.focus(), { injector: this.injector });
    });
  }

  private isToday(at: string): boolean {
    return new Date(at).toDateString() === new Date(this.clock.now()).toDateString();
  }

  private measure(width: number, first: AnswerLineRow | null, cut: ReadonlyMap<string, number>): void {
    const next = new Map([...cut].filter(([, at]) => width <= at));
    const words = Object.isNull(first) || next.has(first.approval.id) ? null : this.host.querySelector<HTMLElement>(`#${CSS.escape(this.wordsId(first))}`);
    if (!Object.isNull(first) && !Object.isNull(words) && words.scrollWidth > words.clientWidth)
      next.set(first.approval.id, width);
    if (next.size !== cut.size || [...next].some(([id, at]) => cut.get(id) !== at))
      this.cutWidths.set(next);
  }
}
