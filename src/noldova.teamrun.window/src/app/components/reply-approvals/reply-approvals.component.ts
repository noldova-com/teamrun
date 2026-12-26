/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type InputSignal, type OutputEmitterRef, type Signal, computed, effect, inject, input, output, untracked } from "@angular/core";

import "@noldova/context.core";
import { type Approval, ApprovalKind, ApprovalStatus, type Message, type QuestionAnswer } from "@noldova/teamrun.protocol";
import { type LinkOpenEvent, type MentionCandidate, PermissionCardComponent, PermissionDetailsDirective } from "@noldova/ui.components.angular";

import { AppRequest } from "../../models/app-request";
import { ApprovalPermission } from "../../models/approval-permission";
import { ApprovalPlan } from "../../models/approval-plan";
import { MessageControlState } from "../../models/message-control-state";
import { ReplyApproval } from "../../models/reply-approval";
import { Resources } from "../../../resources";
import { ApprovalContentService } from "../../services/approval-content.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { AppRequestComponent } from "../app-request/app-request.component";
import { PlanApprovalComponent } from "../plan-approval/plan-approval.component";
import { QuestionCardComponent } from "../question-card/question-card.component";
import { RequestSightDirective } from "../request-sight.directive";

@Component({
  selector: "nol-teamrun-reply-approvals",
  imports: [AppRequestComponent, PermissionCardComponent, PermissionDetailsDirective, PlanApprovalComponent, QuestionCardComponent, RequestSightDirective],
  providers: [ApprovalContentService.provider, ChatStoreService.provider],
  templateUrl: "./reply-approvals.component.html",
  styleUrl: "./reply-approvals.component.css"
})
export class ReplyApprovalsComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly contents: ApprovalContentService = inject(ApprovalContentService);
  private readonly formatter: FormatterService = inject(FormatterService);

  protected readonly requester: Signal<string> = computed(() => this.formatter.authorLabel(this.reply(), this.store.kinds(), this.store.providers()));
  protected readonly providerName: Signal<string | null> = computed(() => {
    const provenance = this.reply().provenance;
    const kind = Object.isNull(provenance) ? null : provenance.observed.kind ?? provenance.requested.kind;
    return this.store.kinds().find(t => t.id === kind)?.displayName ?? null;
  });
  protected readonly chatTitle: Signal<string | null> = computed(() => this.store.conversation(this.reply().chatId)?.title ?? null);
  protected readonly shown: Signal<readonly Approval[]> = computed(() => {
    const ids = this.ids();
    return this.store.approvalsOf(this.reply().id).filter(t => (t.kind === ApprovalKind.Question || t.status === ApprovalStatus.Pending)
      && (Object.isNull(ids) || ids.includes(t.id)));
  });
  protected readonly approvals: Signal<readonly ReplyApproval[]> = computed(() => {
    const requester = this.requester();
    const providerName = this.providerName();
    const chatTitle = this.chatTitle();
    return this.shown().map(t => {
      const answer = this.store.answerOf(t.id);
      const read = this.contents.withRead(t);
      return new ReplyApproval(t, answer, t.kind === ApprovalKind.Question ? null
        : ApprovalPermission.toRequest(read, requester, answer, providerName, chatTitle), ApprovalPlan.of(read), AppRequest.of(read));
    });
  });

  protected readonly lowRiskApprovalId: Signal<string | null> = computed(() =>
    this.store.approvalsOf(this.reply().id).find(t => t.kind !== ApprovalKind.Question && t.status === ApprovalStatus.Pending)?.id ?? null);
  protected readonly lowRiskLine: Signal<string | null> = computed(() => {
    const steps = this.formatter.allowedWithoutAsking(this.reply());
    return steps.length === 0 ? null : Resources.formatLowRiskLine(this.requester(), steps);
  });
  protected readonly resources: typeof Resources = Resources;
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;

  public readonly reply: InputSignal<Message> = input.required<Message>();
  public readonly ids: InputSignal<readonly string[] | null> = input<readonly string[] | null>(null);
  public readonly controls: InputSignal<MessageControlState> = input<MessageControlState>(new MessageControlState());
  public readonly focused: OutputEmitterRef<string> = output<string>();
  public readonly mentions: InputSignal<readonly MentionCandidate[]> = input<readonly MentionCandidate[]>([]);
  public readonly linkOpen: OutputEmitterRef<LinkOpenEvent> = output<LinkOpenEvent>();
  public readonly fileActivate: OutputEmitterRef<string> = output<string>();

  public constructor() {
    effect(() => {
      const shown = this.shown();
      this.store.resyncs();
      untracked(() => {
        for (const approval of shown)
          void this.contents.readAsync(approval);
      });
    });
  }

  protected decide(approvalId: string, optionId: string): void {
    void this.store.decide(approvalId, optionId);
  }

  protected answer(approvalId: string, answers: readonly QuestionAnswer[]): void {
    void this.store.decide(approvalId, Resources.answerOptionId, answers);
  }

  protected skip(approvalId: string): void {
    void this.store.decide(approvalId, Resources.skipOptionId);
  }
}
