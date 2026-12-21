/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, type InputSignal, type OutputEmitterRef, type Signal, type WritableSignal, afterEveryRender, computed, effect, inject, input,
  output, signal, untracked } from "@angular/core";

import "@noldova/context.core";
import { type Approval, type ApprovalQuestion, ApprovalStatus, QuestionAnswer } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ChipComponent, ChipKind, ChoiceRowComponent, ChoiceRowType, type LinkOpenEvent, MarkdownLinkSchemes,
  type MentionCandidate, PermissionStatus, RadioGroupComponent, TextFieldComponent, ToolbarDirective, ToolbarItemDirective } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import type { ApprovalAnswer } from "../../models/approval-answer";
import { ApprovalPermission } from "../../models/approval-permission";
import { ChatLinks } from "../../models/chat-links";
import { MessageControlState } from "../../models/message-control-state";
import type { QuestionDraft } from "../../models/question-draft";
import { QuestionSummary } from "../../models/question-summary";
import { UnseenCharacters } from "../../models/unseen-characters";
import { Resources } from "../../../resources";

@Component({
  selector: "nol-teamrun-question-card",
  imports: [ButtonComponent, ChipComponent, ChoiceRowComponent, MarkdownViewComponent, RadioGroupComponent, TextFieldComponent, ToolbarDirective, ToolbarItemDirective],
  templateUrl: "./question-card.component.html",
  styleUrl: "./question-card.component.css",
  host: {
    "class": "nol-teamrun-question-card",
    "role": "group",
    "[attr.aria-labelledby]": "id + '-heading'",
    "[attr.aria-describedby]": "asker() ? id + '-asker' : null"
  }
})
export class QuestionCardComponent {
  private static count: number = 0;

  private readonly announcer: Announcer = inject(Announcer);
  private readonly host: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly hasActions: WritableSignal<boolean> = signal(false);
  private readonly picks: Signal<ReadonlyMap<string, readonly string[]>> = computed(() => this.controls().draftOf(this.approval().id)?.picks() ?? new Map());
  private readonly texts: Signal<ReadonlyMap<string, string>> = computed(() => this.controls().draftOf(this.approval().id)?.texts() ?? new Map());

  public readonly approval: InputSignal<Approval> = input.required<Approval>();
  public readonly requester: InputSignal<string> = input.required<string>();
  public readonly answer: InputSignal<ApprovalAnswer | null> = input<ApprovalAnswer | null>(null);
  public readonly controls: InputSignal<MessageControlState> = input<MessageControlState>(new MessageControlState());
  public readonly readOnly: InputSignal<boolean> = input<boolean>(false);
  public readonly askedAbove: InputSignal<string | null> = input<string | null>(null);
  public readonly mentions: InputSignal<readonly MentionCandidate[]> = input<readonly MentionCandidate[]>([]);
  public readonly chatTitleOf: InputSignal<(chatId: string) => string | null> = input.required<(chatId: string) => string | null>();
  public readonly answered: OutputEmitterRef<readonly QuestionAnswer[]> = output<readonly QuestionAnswer[]>();
  public readonly skipped: OutputEmitterRef<void> = output<void>();
  public readonly linkOpen: OutputEmitterRef<LinkOpenEvent> = output<LinkOpenEvent>();
  public readonly fileActivate: OutputEmitterRef<string> = output<string>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly statuses: typeof ApprovalStatus = ApprovalStatus;
  protected readonly primary: ButtonVariant = ButtonVariant.Primary;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly tagKind: ChipKind = ChipKind.Status;
  protected readonly checkbox: ChoiceRowType = ChoiceRowType.Checkbox;
  protected readonly id: string = `${Resources.questionIdPrefix}${QuestionCardComponent.count++}`;
  protected readonly asker: Signal<string | null> = computed(() => ApprovalPermission.subAgentOf(this.approval()));
  protected readonly isOpen: Signal<boolean> = computed(() => this.approval().status === ApprovalStatus.Pending);
  protected readonly isAskedAbove: Signal<boolean> = computed(() => {
    const asked = this.askedAbove();
    const { questions } = this.approval();
    return !Object.isNull(asked) && questions.length === 1 && !this.hasActions()
      && questions.every(t => UnseenCharacters.escape(t.text).replaceAll(Resources.answerLineBreaks, Resources.answerLineBreakText).trim() === asked.trim());
  });
  protected readonly isSending: Signal<boolean> = computed(() => this.answer()?.isSending === true);
  protected readonly isLocked: Signal<boolean> = computed(() => this.isSending() || this.readOnly());
  protected readonly isFailed: Signal<boolean> = computed(() => this.answer()?.status === PermissionStatus.SendFailed);
  protected readonly answers: Signal<readonly QuestionAnswer[] | null> = computed(() => {
    const answers = this.approval().questions.map(t => this.answerTo(t));
    return answers.every(t => !Object.isNull(t)) ? answers : null;
  });
  protected readonly heading: Signal<string> = computed(() => {
    switch (this.approval().status) {
      case ApprovalStatus.Approved:
        return Resources.formatQuestionsAnswered(this.requester());
      case ApprovalStatus.Denied:
        return Resources.formatQuestionsSkipped(this.requester());
      case ApprovalStatus.Cancelled:
        return Resources.formatQuestionsWithdrawn(this.requester());
      default:
        return Resources.formatQuestionsAsked(this.requester());
    }
  });
  protected readonly summaries: Signal<readonly QuestionSummary[]> = computed(() => QuestionSummary.of(this.approval()));

  public constructor() {
    afterEveryRender(() => {
      const found = !Object.isNull(this.host.nativeElement.querySelector(Resources.questionActionsSelector));
      if (found !== untracked(() => this.hasActions()))
        this.hasActions.set(found);
    });
    effect(() => {
      if (!this.isOpen())
        untracked(() => this.controls().dropDraft(this.approval().id));
    });
    effect(() => {
      const answer = this.answer();
      if (answer?.isSending !== true)
        return;
      const id = untracked(() => this.approval().id);
      this.announcer.announce(Resources.questionSending, AnnouncementPoliteness.Polite,
        { key: `${Resources.questionSendingKeyPrefix}${id}-${answer.answeredAt.getTime()}` });
    });
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, this.chatTitleOf());
  }

  protected isSendingOf(optionId: string): boolean {
    return this.isSending() && this.answer()?.optionId === optionId;
  }

  protected isPicked(question: ApprovalQuestion, label: string): boolean {
    return this.picks().get(question.id)?.includes(label) === true;
  }

  protected pickOf(question: ApprovalQuestion): string | null {
    return this.picks().get(question.id)?.[0] ?? null;
  }

  protected textOf(question: ApprovalQuestion): string {
    return this.texts().get(question.id) ?? String.empty;
  }

  protected pick(question: ApprovalQuestion, label: string, checked: boolean): void {
    const picked = (this.picks().get(question.id) ?? []).filter(t => question.multiple && t !== label);
    const next = checked ? [...picked, label] : picked;
    const draft = this.draft();
    draft.picks.update(t => new Map(t).set(question.id, question.options.map(u => u.label).filter(u => next.includes(u))));
    if (!question.multiple && checked)
      draft.texts.update(t => new Map(t).set(question.id, String.empty));
  }

  protected type(question: ApprovalQuestion, event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    const draft = this.draft();
    draft.texts.update(t => new Map(t).set(question.id, text));
    if (!question.multiple && !String.isNullOrWhitespace(text))
      draft.picks.update(t => new Map(t).set(question.id, []));
  }

  protected submit(): void {
    const answers = this.answers();
    if (!this.isSending() && !Object.isNull(answers))
      this.answered.emit(answers);
  }

  protected skip(): void {
    if (!this.isSending())
      this.skipped.emit();
  }

  private draft(): QuestionDraft {
    return this.controls().draftFor(this.approval().id);
  }

  private answerTo(question: ApprovalQuestion): QuestionAnswer | null {
    const choices = this.picks().get(question.id) ?? [];
    const text = question.other ? this.texts().get(question.id) ?? null : null;
    return choices.length === 0 && String.isNullOrWhitespace(text) ? null : new QuestionAnswer(question.id, choices, text);
  }
}
