/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, type ApprovalQuestion, ApprovalScope, ApprovalStatus, DetailKind, EventName, Message,
  MessageAuthor, MessageDetail, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { MessageFocus } from "../../src/app/models/message-focus";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { LineSteps } from "./line-steps.fixture";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { RequestFrame } from "./request-frame.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class OldRequests {
  private static readonly options: readonly ApprovalOption[] = [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  private static readonly replies: readonly ApprovalOption[] = [
    new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)];
  private static readonly long: string = Array.from({ length: 30 }, (_, index) => `Part ${index + 1} of the guide reads well, and each of its links works.`).join("\n\n");
  private readonly approvals: Map<string, Approval> = new Map<string, Approval>();
  private readonly others: Map<string, Message> = new Map<string, Message>();

  public readonly feed: OtherChatsFeed;

  public constructor(width: string = "900px") {
    this.feed = new OtherChatsFeed(width);
    this.feed.context.answer(MethodName.ApprovalListPending, () => this.pending().map(t => t.toJson()))
      .answer(MethodName.MessageListOpen, () => this.pending().map(t => this.replyOf(t).toJson()))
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

  public askFrom(chatId: string, name: string, words: string, minute: number, kind: ApprovalKind = ApprovalKind.Command, payload: JsonValue = null,
    questions: readonly ApprovalQuestion[] = []): string {
    const [id, at] = [`ask-${this.others.size}`, OtherChatsFeed.at(minute)];
    const reply = new Message(`r-${id}`, chatId, 1, MessageAuthor.Provider, null, MessageStatus.AwaitingApproval, [], SampleData.provenance, at, at, null, [], name.toLowerCase(), name);
    this.others.set(reply.id, reply);
    this.approvals.set(id, new Approval(id, reply.id, kind, kind === ApprovalKind.Permission ? Resources.controlAppAction : Resources.approvalCodexCommandKind, words, payload,
      kind === ApprovalKind.Question ? OldRequests.replies : OldRequests.options, ApprovalStatus.Pending, null, at, null, questions, null, true));
    return id;
  }

  public async comeAsync(id: string): Promise<void> {
    const approval = Required.of(this.approvals.get(id));
    this.feed.context.emit(EventName.MessageUpdated, this.replyOf(approval).toJson());
    this.feed.context.emit(EventName.ApprovalCreated, approval.toJson());
    await this.feed.view.settleAsync();
  }

  public talkLong(minute: number): this {
    this.feed.own("Please check the whole guide.", minute).reply(OldRequests.long, minute);
    return this;
  }

  public askAfterLongText(command: string, minute: number): this {
    const steps = LineSteps.timed([SampleData.detail(0, DetailKind.Text, OldRequests.long),
      ...LineSteps.ran.map(t => new MessageDetail(t.sequence + 1, t.kind, t.text, t.payload, t.createdAt))], minute);
    this.feed.own("Please check the whole guide, then run the tests.", minute).replyWith(steps, minute, MessageStatus.AwaitingApproval);
    const index = this.feed.count() - 1;
    this.request(`ap${index}`, index, command, minute, ApprovalKind.Command);
    return this;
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
    return this.feed.all("nol-teamrun-request-out-of-sight .card:not(.unplaced)")[0] ?? null;
  }

  public words(): string | null {
    const row = this.row();
    return Object.isNull(row) ? null : this.wordsIn(row);
  }

  public wordsIn(part: HTMLElement): string {
    const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    while (!Object.isNull(texts.nextNode()))
      words.push(texts.currentNode.textContent ?? "");
    return words.join(" ").replaceAll(/\s+/gu, " ").trim();
  }

  public button(label: string): HTMLButtonElement {
    return Required.of([...Required.of(this.row()).querySelectorAll("button")].find(t => t.textContent.trim() === label && getComputedStyle(t).visibility === "visible"));
  }

  public async timeAsync(): Promise<string> {
    await userEvent.hover(Required.of(Required.of(this.row()).querySelector(".name")));
    const tip = await Wait.until(() => Required.of(document.querySelector(".cdk-overlay-container nol-tooltip")));
    return tip.textContent.trim();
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

  public holdChat(otherId: string): () => void {
    return this.feed.holdOtherThan(Message.fromJson({ ...this.feed.messageAt(0).toJson(), id: "o0", chatId: otherId }));
  }

  public async framesAsync(change: () => Promise<void>): Promise<readonly RequestFrame[]> {
    const frames: RequestFrame[] = [];
    const tick = document.body.appendChild(document.createElement("div"));
    tick.style.cssText = "position: absolute; height: 1px; width: 1px";
    const observers: ResizeObserver[] = [];
    const watch = (): void => {
      observers.pop()?.disconnect();
      const observer = new ResizeObserver(() => this.look(t => frames.push(t)));
      observer.observe(tick);
      observers.push(observer);
      next = requestAnimationFrame(watch);
    };
    let next = requestAnimationFrame(watch);
    try {
      await change();
    } finally {
      cancelAnimationFrame(next);
      observers.pop()?.disconnect();
      tick.remove();
    }
    return frames;
  }

  public async shownAsync(isShown: boolean): Promise<void> {
    await Wait.until(() => expect(Object.isNull(this.row())).toBe(!isShown));
    await this.feed.view.settleAsync();
  }

  public waitingCount(): number {
    return ChatStoreService.of(this.feed.context).pendingApprovals().length;
  }

  public async waitingAsync(count: number): Promise<void> {
    await Wait.until(() => expect(this.waitingCount()).toBe(count));
    await this.feed.view.settleAsync();
  }

  private look(found: (frame: RequestFrame) => void): void {
    const last = this.feed.all(`[data-message-id=m${this.feed.count() - 1}]`).at(-1);
    const viewport = this.feed.all(".nol-virtual-list-viewport")[0];
    if (Object.isUndefined(last) || Object.isUndefined(viewport))
      return;
    const history = Required.of(viewport.closest("nol-virtual-list")?.parentElement);
    const card = this.feed.all("nol-teamrun-request-out-of-sight .card")[0];
    const seen = new IntersectionObserver(entries => {
      seen.disconnect();
      const boxOf = (part: Element | undefined): DOMRectReadOnly | undefined => entries.find(t => t.target === part)?.boundingClientRect;
      const row = card?.matches(".unplaced") === true ? undefined : boxOf(card);
      const [end, bottom] = [Required.of(boxOf(last)).bottom, Required.of(boxOf(history)).bottom];
      found(new RequestFrame(Math.round(end - bottom), Math.max(0, Math.round(end - (row?.top ?? bottom))), !Object.isUndefined(row)));
    });
    [last, history, card].filter(t => !Object.isUndefined(t)).forEach(t => seen.observe(t));
  }

  private request(id: string, index: number, command: string, minute: number, kind: ApprovalKind): void {
    this.approvals.set(id, new Approval(id, this.feed.messageAt(index).id, kind, "exec", command, null, OldRequests.options, ApprovalStatus.Pending, null,
      OtherChatsFeed.at(minute), null, [], null, true));
  }

  private replyOf(approval: Approval): Message {
    return this.others.get(approval.messageId) ?? this.feed.messageAt(this.indexOf(approval));
  }

  private pending(): readonly Approval[] {
    return [...this.approvals.values()].filter(t => t.status === ApprovalStatus.Pending);
  }

  private indexOf(approval: Approval): number {
    return Number(approval.messageId.slice(1));
  }
}
