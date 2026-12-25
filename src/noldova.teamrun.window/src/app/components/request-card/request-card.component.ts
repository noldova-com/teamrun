/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, untracked } from "@angular/core";
import "@noldova/context.core";
import type { QuestionAnswer } from "@noldova/teamrun.protocol";
import { type LinkOpenEvent, type MentionCandidate, PermissionCardComponent, PermissionDetailsDirective, type PermissionRequest, PermissionStatus }
  from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { AnswerLineRow } from "../../models/answer-line-row";
import { AppRequest } from "../../models/app-request";
import { ApprovalAnswer } from "../../models/approval-answer";
import { ApprovalPermission } from "../../models/approval-permission";
import { ApprovalPlan } from "../../models/approval-plan";
import type { MessageControlState } from "../../models/message-control-state";
import type { RequestSource } from "../../models/request-source";
import { ApprovalContentService } from "../../services/approval-content.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { AppRequestComponent } from "../app-request/app-request.component";
import { PlanApprovalComponent } from "../plan-approval/plan-approval.component";
import { QuestionCardComponent } from "../question-card/question-card.component";

@Component({
  selector: "nol-teamrun-request-card",
  imports: [AppRequestComponent, PermissionCardComponent, PermissionDetailsDirective, PlanApprovalComponent, QuestionCardComponent],
  providers: [ApprovalContentService.provider, ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./request-card.component.html",
  styleUrls: ["./request-card.component.css"]
})
export class RequestCardComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly contents: ApprovalContentService = inject(ApprovalContentService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);

  public readonly row: InputSignal<AnswerLineRow> = input.required<AnswerLineRow>();
  public readonly source: InputSignal<RequestSource> = input.required<RequestSource>();
  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly readOnly: InputSignal<boolean> = input<boolean>(false);
  public readonly decided: OutputEmitterRef<string> = output<string>();
  public readonly answered: OutputEmitterRef<readonly QuestionAnswer[]> = output<readonly QuestionAnswer[]>();
  public readonly skipped: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly controls: MessageControlState = this.store.waitingControls;
  protected readonly answer: Signal<ApprovalAnswer | null> = computed(() => {
    const row = this.row();
    const answer = this.store.answerOf(row.approval.id);
    const { decidedAt } = row.approval;
    if (!Object.isNull(answer) || Object.isNull(decidedAt) || row.isQuestion)
      return answer;
    const chosen = row.chosen;
    return Object.isNull(chosen) ? new ApprovalAnswer(String.empty, PermissionStatus.Withdrawn, new Date(decidedAt))
      : new ApprovalAnswer(chosen.id, PermissionStatus.Decided, new Date(decidedAt));
  });
  protected readonly request: Signal<PermissionRequest | null> = computed(() => {
    const row = this.row();
    const { name, providerName, shownTitle } = this.source();
    return row.isQuestion ? null
      : ApprovalPermission.toRequest(this.contents.withRead(row.approval), name, this.answer(), providerName, shownTitle, row.hiddenKeys);
  });
  protected readonly plan: Signal<ApprovalPlan | null> = computed(() => ApprovalPlan.of(this.contents.withRead(this.row().approval)));
  protected readonly app: Signal<AppRequest | null> = computed(() => AppRequest.of(this.contents.withRead(this.row().approval)));
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;

  public constructor() {
    effect(() => {
      const { approval } = this.row();
      this.store.resyncs();
      untracked(() => void this.contents.readAsync(approval));
    });
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.store.folderOf(this.chatId()));
  }

  protected openFile(target: string): void {
    const chatId = this.chatId();
    this.links.openChatFile(target, chatId, this.store.folderOf(chatId));
  }
}
