/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector,
  input, type InputSignal, linkedSignal, type Signal, signal,
  untracked, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, type QuestionAnswer } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, type LinkOpenEvent, type MentionCandidate, PermissionCardComponent, PermissionDetailsDirective, type PermissionRequest,
  PermissionStatus } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { AnswerLineGroup } from "../../models/answer-line-group";
import { AnswerLineRow } from "../../models/answer-line-row";
import { ApprovalAnswer } from "../../models/approval-answer";
import { ApprovalPermission } from "../../models/approval-permission";
import { ApprovalPlan } from "../../models/approval-plan";
import type { MessageControlState } from "../../models/message-control-state";
import type { SourceChoices } from "../../models/source-choices";
import { UnseenCharacters } from "../../models/unseen-characters";
import type { WaitingNote } from "../../models/waiting-note";
import { ApprovalContentService } from "../../services/approval-content.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ConversationActions } from "../../services/conversation-actions";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { PlanApprovalComponent } from "../plan-approval/plan-approval.component";
import { QuestionCardComponent } from "../question-card/question-card.component";

@Component({
  selector: "nol-teamrun-waiting-line",
  imports: [ButtonComponent, KeepsTabDirective, PermissionCardComponent, PermissionDetailsDirective, PlanApprovalComponent, QuestionCardComponent],
  providers: [ApprovalContentService.provider, ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./waiting-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "./waiting-line.component.css"],
  host: { class: "nol-teamrun-column", "(keydown)": "ignoreHeldKey($event)" }
})
export class WaitingLineComponent {
  private static count: number = 0;

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly contents: ApprovalContentService = inject(ApprovalContentService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly injector: Injector = inject(Injector);
  private readonly clock: ClockService = inject(ClockService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly width: WritableSignal<number> = signal(0);
  private readonly cutWidths: WritableSignal<ReadonlyMap<string, number>> = signal(new Map());
  private readonly measuredId: WritableSignal<string | null> = signal(null);
  private readonly sentIds: Set<string> = new Set();
  private offeredAt: number = Number.NEGATIVE_INFINITY;

  public readonly note: InputSignal<WaitingNote> = input.required<WaitingNote>();
  public readonly noteId: InputSignal<string> = input.required<string>();
  public readonly historyChatId: InputSignal<string> = input.required<string>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly id: string = `${Resources.answerLineIdPrefix}${WaitingLineComponent.count++}`;
  protected readonly controls: MessageControlState = this.store.waitingControls;
  protected readonly lineId: Signal<string> = computed(() => this.labelId() ?? `${this.id}${Resources.answerLineLabelSuffix}`);
  protected readonly openId: WritableSignal<string | null> = linkedSignal(() => {
    const id = this.noteId();
    return this.choices().requestOf(id);
  });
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
  protected readonly time: Signal<string> = computed(() => this.times.time(this.note().createdAt));
  protected readonly rows: Signal<readonly AnswerLineRow[]> = computed(() => {
    const { chatId, messageId } = this.note();
    return Object.isNull(messageId) ? [] : AnswerLineRow.of(this.store.approvalsOf(messageId), this.store.folderOf(chatId),
      t => this.store.terminalNameOf(chatId, t));
  });
  protected readonly groups: Signal<readonly AnswerLineGroup[]> = computed(() => AnswerLineGroup.of(this.rows(), t => this.wasAnsweredFirst(t)));
  protected readonly first: Signal<AnswerLineRow | null> = computed(() => this.rows().find(t => t.isPending) ?? null);
  protected readonly request: Signal<PermissionRequest | null> = computed(() => {
    const row = this.openRow();
    return Object.isNull(row) || row.isQuestion ? null
      : ApprovalPermission.toRequest(this.contents.withRead(row.approval), this.name(), this.answerOf(row), this.providerName(), this.chat()?.title ?? null,
        row.hiddenKeys);
  });
  protected readonly plan: Signal<ApprovalPlan | null> = computed(() =>
    this.rows().filter(t => this.isOpen(t)).map(t => ApprovalPlan.of(this.contents.withRead(t.approval))).find(t => !Object.isNull(t)) ?? null);
  protected readonly providerName: Signal<string | null> = computed(() => {
    const teammateId = this.chat()?.organizationChat?.teammateId;
    const providerId = this.store.teammates().find(t => t.id === teammateId)?.providerId;
    const kind = this.store.providers().find(t => t.id === providerId)?.kind;
    return this.store.kinds().find(t => t.id === kind)?.displayName ?? null;
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;

  private readonly choices: Signal<SourceChoices> = computed(() => this.store.sourceChoicesOf(this.historyChatId()));
  private readonly openRow: Signal<AnswerLineRow | null> = computed(() => this.rows().find(t => t.approval.id === this.openId()) ?? null);
  private readonly offer: Signal<string | null> = computed(() => {
    const id = this.first()?.approval.id;
    return Object.isUndefined(id) ? null : JSON.stringify([id, this.cutWidths().has(id)]);
  });

  public constructor() {
    effect(() => {
      const { chatId, messageId } = this.note();
      this.store.resyncs();
      if (!Object.isNull(messageId))
        untracked(() => void this.store.readReplyApprovals(chatId, messageId));
    });
    effect(() => {
      const { chatId, messageId } = this.note();
      const isUnnamed = this.rows().some(({ terminalId }) => !Object.isNull(terminalId) && Object.isNull(this.store.terminalNameOf(chatId, terminalId)));
      if (isUnnamed && !Object.isNull(messageId))
        untracked(() => void this.store.readTerminalNames(chatId, messageId));
    });
    effect(() => {
      const row = this.openRow();
      this.store.resyncs();
      if (!Object.isNull(row))
        untracked(() => void this.contents.readAsync(row.approval));
    });
    this.host.addEventListener("click", t => this.ignoreEarlyAnswer(t), { capture: true });
    const sizes = new ResizeObserver(() => this.width.set(this.host.clientWidth));
    sizes.observe(this.host);
    inject(DestroyRef).onDestroy(() => sizes.disconnect());
    effect(() => {
      this.offer();
      this.offeredAt = this.clock.now();
    });
    effect(() => {
      this.cutWidths();
      this.measuredId();
      this.keepFocus(this.openId(), this.rows());
    });
    afterRenderEffect(() => {
      this.openId();
      this.measuredId();
      this.measure(this.width(), this.first(), this.cutWidths());
    });
  }

  protected isOpen(row: AnswerLineRow): boolean {
    return this.openId() === row.approval.id;
  }

  protected isNext(row: AnswerLineRow): boolean {
    return row.isPending && row !== this.first();
  }

  protected headingOf(row: AnswerLineRow): string | null {
    return this.isNext(row) ? Resources.formatAnswerLineNext(row.heading) : row.heading;
  }

  protected hasOwnLines(row: AnswerLineRow): boolean {
    return row === this.first() && !row.isQuestion && !Object.isNull(row.heading) && !this.isOpen(row);
  }

  protected allowsOnLine(row: AnswerLineRow): boolean {
    return row.canAllow && this.measuredId() === row.approval.id && !this.cutWidths().has(row.approval.id);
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

  protected wasAnsweredFirst(row: AnswerLineRow): boolean {
    return this.isRefused(row) && (row.isAllowed || row.isDenied);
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

  protected toggleId(row: AnswerLineRow): string {
    return `${this.id}-${row.approval.id}`;
  }

  protected wordsId(row: AnswerLineRow): string {
    return `${this.toggleId(row)}${Resources.answerLineWordsSuffix}`;
  }

  protected shownFolderOf(row: AnswerLineRow): string | null {
    return this.isOpen(row) ? null : row.folder;
  }

  protected folderId(row: AnswerLineRow): string {
    return `${this.toggleId(row)}${Resources.answerLineFolderSuffix}`;
  }

  protected cardId(row: AnswerLineRow): string {
    return `${this.toggleId(row)}${Resources.answerLineCardSuffix}`;
  }

  protected contextIds(row: AnswerLineRow): string {
    return `${this.toggleId(row)} ${this.lineId()}`;
  }

  protected toggle(row: AnswerLineRow): void {
    const opened = this.openId();
    const left = this.groups().find(t => t.isFolded && t.holds(opened));
    if (!Object.isUndefined(left))
      this.choices().answered.update(t => new Set([...t, left.key]));
    this.openId.update(t => t === row.approval.id ? null : row.approval.id);
    this.choices().chooseRequest(this.noteId(), this.openId());
  }

  protected runId(group: AnswerLineGroup): string {
    return `${this.id}-${group.key}${Resources.answerLineRunSuffix}`;
  }

  protected isRunOpen(group: AnswerLineGroup): boolean {
    const opened = this.choices().answered();
    return !group.isFolded || group.holds(this.openId()) || group.rows.some(t => opened.has(t.approval.id));
  }

  protected toggleRun(group: AnswerLineGroup): void {
    const isOpen = this.isRunOpen(group);
    this.choices().answered.update(t => new Set(isOpen ? [...t].filter(id => !group.holds(id)) : [...t, group.key]));
    if (isOpen && group.holds(this.openId())) {
      this.openId.set(null);
      this.choices().chooseRequest(this.noteId(), null);
    }
  }

  protected review(row: AnswerLineRow): void {
    if (!Object.isNull(this.current(row)))
      this.toggle(row);
  }

  protected ignoreHeldKey(event: KeyboardEvent): void {
    if (event.repeat && Resources.heldKeys.includes(event.key) && event.target instanceof HTMLButtonElement)
      event.preventDefault();
  }

  protected allow(row: AnswerLineRow): void {
    const held = this.current(row);
    if (Object.isNull(held) || !this.allowsOnLine(held) || Object.isNull(held.allow))
      return;
    const words = this.wordsOf(held);
    if (Object.isNull(words) || this.isCut(held, words))
      this.cutWidths.update(t => new Map(t).set(held.approval.id, this.host.clientWidth));
    else
      this.send(held, held.allow.id, null);
  }

  protected deny(row: AnswerLineRow): void {
    const held = this.current(row);
    if (!Object.isNull(held) && !Object.isNull(held.deny))
      this.send(held, held.deny.id, null);
  }

  protected decide(row: AnswerLineRow, optionId: string): void {
    const held = this.current(row);
    if (!Object.isNull(held) && held.approval.options.some(t => t.id === optionId))
      this.send(held, optionId, null);
  }

  protected answer(row: AnswerLineRow, answers: readonly QuestionAnswer[]): void {
    const held = this.current(row);
    if (!Object.isNull(held))
      this.send(held, Resources.answerOptionId, answers);
  }

  protected skip(row: AnswerLineRow): void {
    const held = this.current(row);
    if (!Object.isNull(held))
      this.send(held, Resources.skipOptionId, null);
  }

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.store.folderOf(this.note().chatId));
  }

  protected openFile(target: string): void {
    const { chatId } = this.note();
    this.links.openChatFile(target, chatId, this.store.folderOf(chatId));
  }

  private current(row: AnswerLineRow): AnswerLineRow | null {
    const first = this.first();
    return !this.isNew() && first?.approval.id === row.approval.id ? first : null;
  }

  private isNew(): boolean {
    const elapsed = this.clock.now() - this.offeredAt;
    return elapsed >= 0 && elapsed < Resources.answerLineGuardMilliseconds;
  }

  private ignoreEarlyAnswer(event: Event): void {
    if (this.isNew() && event.target instanceof Element && !Object.isNull(event.target.closest(Resources.answerLineCardAnswerSelector)))
      event.stopPropagation();
  }

  private send(row: AnswerLineRow, optionId: string, answers: readonly QuestionAnswer[] | null): void {
    this.sentIds.add(row.approval.id);
    void this.store.decide(row.approval.id, optionId, answers);
  }

  private keepFocus(openId: string | null, rows: readonly AnswerLineRow[]): void {
    const answered = rows.filter(t => !t.isPending && this.sentIds.delete(t.approval.id)).map(t => t.approval.id);
    if (rows.some(t => t.approval.id === openId && !t.isQuestion && answered.includes(t.approval.id)))
      this.openId.set(null);
    const owner = this.host.ownerDocument;
    const focused = owner.activeElement;
    const requestId = this.requestAt(focused);
    const id = requestId ?? this.requestAt(focused, Resources.answeredRunAttribute);
    if (Object.isNull(focused) || Object.isNull(id))
      return;
    const isPending = rows.some(t => t.isPending && t.approval.id === id);
    afterNextRender({
      read: () => {
        if (focused.isConnected || owner.activeElement !== owner.body)
          return;
        const inCard = isPending && openId === id ? this.host.querySelector<HTMLElement>(Resources.answerLineCardFocusSelector) : null;
        if (!Object.isNull(inCard))
          inCard.focus();
        else if (isPending || !answered.includes(id) || !this.focusNext())
          this.toggleOf(id, Object.isNull(requestId))?.focus();
      }
    }, { injector: this.injector });
  }

  private toggleOf(approvalId: string, isRun: boolean): HTMLElement | null {
    const group = this.groups().find(t => t.holds(approvalId));
    const id = Object.isUndefined(group) || !isRun && this.isRunOpen(group) ? `${this.id}-${approvalId}` : this.runId(group);
    return this.host.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  }

  private focusNext(): boolean {
    const next = this.host.querySelector<HTMLElement>(Resources.answerLineNextSelector)
      ?? this.host.closest(Resources.answerLineHistorySelector)?.querySelector<HTMLElement>(Resources.answerLineNextSelector);
    if (!Object.isNullOrUndefined(next)) {
      next.focus();
      return true;
    }
    const chatId = this.historyChatId();
    const targets = CommandTargetsService.of(this.context);
    if (!targets.canFocusComposer(chatId))
      return false;
    targets.focusComposer(chatId);
    return true;
  }

  private requestAt(element: Element | null, attribute: string = Resources.approvalIdAttribute): string | null {
    const holder = element?.closest(`[${attribute}]`);
    return Object.isNullOrUndefined(holder) || !this.host.contains(holder) ? null : holder.getAttribute(attribute);
  }

  private wordsOf(row: AnswerLineRow): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`#${CSS.escape(this.wordsId(row))}`);
  }

  private isCut(row: AnswerLineRow, words: HTMLElement): boolean {
    const folder = this.host.querySelector<HTMLElement>(`#${CSS.escape(this.folderId(row))}`);
    return [words, folder].some(t => !Object.isNull(t) && (t.scrollWidth > t.clientWidth || t.scrollHeight > t.clientHeight));
  }

  private measure(width: number, first: AnswerLineRow | null, cut: ReadonlyMap<string, number>): void {
    const next = new Map([...cut].filter(([, at]) => width <= at));
    const words = Object.isNull(first) ? null : this.wordsOf(first);
    if (!Object.isNull(first) && !Object.isNull(words) && !next.has(first.approval.id) && this.isCut(first, words))
      next.set(first.approval.id, width);
    this.measuredId.set(Object.isNull(first) || Object.isNull(words) ? null : first.approval.id);
    if (next.size !== cut.size || [...next].some(([id, at]) => cut.get(id) !== at))
      this.cutWidths.set(next);
  }
}
