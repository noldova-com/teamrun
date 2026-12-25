/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, DetailKind, EventName, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";

import { MessageFocus } from "../../src/app/models/message-focus";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { LineSteps } from "./line-steps.fixture";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class OldRequests {
  private static readonly options: readonly ApprovalOption[] = [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  private readonly approvals: Map<string, Approval> = new Map<string, Approval>();

  public readonly feed: OtherChatsFeed;

  public constructor(width: string = "900px") {
    this.feed = new OtherChatsFeed(width);
    this.feed.context.answer(MethodName.ApprovalListPending, () => this.pending().map(t => t.toJson()))
      .answer(MethodName.MessageListOpen, () => this.pending().map(t => this.feed.messageAt(this.indexOf(t)).toJson()))
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.ApprovalDecide, t => {
        const { approvalId, optionId } = ApprovalDecideParams.fromJson(t);
        const decided = Required.of(this.approvals.get(approvalId)).withDecision(optionId, SampleData.timestamp);
        this.approvals.set(approvalId, decided);
        return decided.toJson();
      });
  }

  public talk(count: number, from: number): this {
    for (let i = 0; i < count; i++)
      this.feed.own(`Please check part ${from + i} of the guide.`, from + i).reply(`Part ${from + i} reads well. I changed two words in it.`, from + i);
    return this;
  }

  public ask(command: string, minute: number, isDefault: boolean = false, kind: ApprovalKind = ApprovalKind.Command): string {
    this.feed.own("Please run the tests.", minute).replyWith(LineSteps.timed(LineSteps.ran, minute), minute, MessageStatus.AwaitingApproval);
    const index = this.feed.count() - 1;
    if (isDefault)
      this.feed.change(index, { teammateId: null, teammateName: null });
    this.request(`ap${index}`, index, command, minute, kind);
    return `ap${index}`;
  }

  public work(minute: number): number {
    this.feed.own("Now build the guide.", minute).replyWith(LineSteps.timed(LineSteps.ran, minute), minute, MessageStatus.Running);
    return this.feed.count() - 1;
  }

  public async askLaterAsync(index: number, command: string, minute: number): Promise<string> {
    const id = `ap${index}`;
    this.request(id, index, command, minute, ApprovalKind.Command);
    this.feed.context.emit(EventName.ApprovalCreated, Required.of(this.approvals.get(id)).toJson());
    await this.feed.changeMessageAsync(index, { status: MessageStatus.AwaitingApproval });
    return id;
  }

  public async answerElsewhereAsync(id: string): Promise<void> {
    const decided = Required.of(this.approvals.get(id)).withDecision("yes", SampleData.timestamp);
    this.approvals.set(id, decided);
    this.feed.context.emit(EventName.ApprovalUpdated, decided.toJson());
    await this.feed.changeMessageAsync(this.indexOf(decided), { status: MessageStatus.Running });
  }

  public async goToAsync(index: number): Promise<void> {
    this.feed.view.store().focusMessage(new MessageFocus("c1", `m${index}`, index));
    await Wait.until(() => expect(this.feed.view.store().focus()).toBeNull());
    await this.feed.view.settleAsync();
  }

  public growAsync(index: number, sequence: number): Promise<void> {
    return this.feed.appendAsync(index, SampleData.detail(sequence, DetailKind.Text, "The guide is built, and each of its links was checked against the release files."));
  }

  public row(): HTMLElement | null {
    return this.feed.all("nol-teamrun-request-out-of-sight .card")[0] ?? null;
  }

  public words(): string | null {
    return this.row()?.textContent?.replaceAll(/\s+/gu, " ").trim() ?? null;
  }

  public button(label: string): HTMLButtonElement {
    return Required.of([...Required.of(this.row()).querySelectorAll("button")].find(t => t.textContent.trim() === label && getComputedStyle(t).visibility === "visible"));
  }

  public toggle(): HTMLElement {
    return Required.of(Required.of(this.row()).querySelector<HTMLElement>(".nol-teamrun-answer-toggle"));
  }

  public room(): number {
    return Number.parseFloat(Required.of(this.feed.all("nol-teamrun-history")[0]).style.getPropertyValue(Resources.requestRoomProperty) || "0");
  }

  public async passGuardAsync(): Promise<void> {
    await this.feed.passAsync(Resources.answerLineGuardMilliseconds);
  }

  public decided(): readonly string[] {
    return this.feed.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ApprovalDecide))
      .map(t => ApprovalDecideParams.fromJson(t.parameters)).map(t => `${t.approvalId} ${t.optionId}`);
  }

  public async shownAsync(isShown: boolean): Promise<void> {
    await Wait.until(() => expect(Object.isNull(this.row())).toBe(!isShown));
    await this.feed.view.settleAsync();
  }

  public async waitingAsync(count: number): Promise<void> {
    await Wait.until(() => expect(ChatStoreService.of(this.feed.context).pendingApprovals()).toHaveLength(count));
    await this.feed.view.settleAsync();
  }

  private request(id: string, index: number, command: string, minute: number, kind: ApprovalKind): void {
    this.approvals.set(id, new Approval(id, this.feed.messageAt(index).id, kind, "exec", command, null, OldRequests.options, ApprovalStatus.Pending, null,
      OtherChatsFeed.at(minute), null, [], null, true));
  }

  private pending(): readonly Approval[] {
    return [...this.approvals.values()].filter(t => t.status === ApprovalStatus.Pending);
  }

  private indexOf(approval: Approval): number {
    return Number(approval.messageId.slice(1));
  }
}
