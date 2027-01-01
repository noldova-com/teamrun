/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { effect, Injector, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat, ChatSearchHit, ContentClip, DetailEventPayload, DetailKind, EventName, type FileChangeSummary, Harness, Message, type MessageAttachment, MessageAuthor, MessageDetail,
  MessagePage, MessagePageParams, MessageSender, MessageStatus, MethodName, type PictureSize, Provenance, ReplyPlan, ReplyStartReader, ReplyUsage, Resources as ProtocolResources, Teammate
} from "@noldova/teamrun.protocol";
import { TimeFormats, provideTimeFormats } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { HistoryComponent } from "../../src/app/components/history/history.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { TimeFormatService } from "../../src/app/services/time-format.service";
import { Resources } from "../../src/resources";
import { DeferredResponse } from "./deferred-response.fixture";
import { EarlierRead } from "./earlier-read.fixture";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { HistoryView } from "./history-view.fixture";
import { ListedPages } from "./listed-pages.fixture";
import type { ReplyMoment } from "./reply-moment.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class OtherChatsFeed {
  private static readonly start: number = new Date(2026, 11, 13, 12, 0).getTime();
  private static readonly starts: ReplyStartReader = new ReplyStartReader();
  private static readonly tallRowStyle: string = ".nol-markdown-paragraph { min-height: 300px }";
  private readonly messages: Message[] = [];
  private readonly asked: Set<string> = new Set();
  private readonly awaited: Set<string> = new Set();
  private readonly pages: ListedPages = new ListedPages(() => this.messages, this.asked);
  private readonly earlier: DeferredResponse = new DeferredResponse();
  private readonly reads: EarlierRead[] = [];
  private longReadRows: number = Number.POSITIVE_INFINITY;
  private fillsLaterReads: boolean = false;
  private fixture: ComponentFixture<unknown>;

  public readonly context: FakeWindowPartContext;
  public readonly view: HistoryView;

  public constructor(width: string = "900px", place: string = "Second", isPartOnly: boolean = false) {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    this.context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [SampleData.conversation, new Chat("c2", "p1", place, SampleData.timestamp, SampleData.timestamp)]
        .map(t => t.toJson()))
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [new Teammate("lead", "Lead", null, "a1", Harness.Provider, null, null, "t", "t").toJson()])
      .answer(MethodName.MessagePage, t => this.pageOf(t))
      .answer(MethodName.MessageSummary, t => this.pages.summaryOf(t));
    ChatDetails.register(this.context);
    TimeFormatService.register(this.context);
    const part = [{ provide: WindowPartTokens.context, useValue: this.context }, { provide: WindowPartTokens.shown, useValue: signal(true) },
      ChatStoreService.provider];
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [...isPartOnly ? [] : part, { provide: ClockService, useValue: new FakeClock(OtherChatsFeed.start) }, provideMarkdown(),
        provideCodeHighlighting(), CodeHighlightingFixture.sharedShiki,
        provideTimeFormats(() => signal(new TimeFormats(t => new TimeFormatService().time(t.getTime()), t => new TimeFormatService().dateTime(t.getTime()))))]
    });
    if (isPartOnly)
      TestBed.overrideComponent(HistoryComponent, { add: { providers: part } });
    this.fixture = TestBed.createComponent(HistoryComponent);
    this.view = new HistoryView(() => this.fixture, () => this.context, () => this.fixture.debugElement.injector.get(ChatStoreService));
    this.view.element().style.height = "600px";
    this.view.element().style.width = width;
  }

  public from(name: string, text: string, minute: number, chatId: string = "c2"): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text)], minute, null, new MessageSender(chatId, name.toLowerCase(), name));
  }

  public fromWith(name: string, details: readonly MessageDetail[], minute: number, chatId: string = "c2"): this {
    return this.add(MessageAuthor.User, details, minute, null, new MessageSender(chatId, name.toLowerCase(), name));
  }

  public urgent(name: string, text: string, minute: number, into: string | null, chatId: string = "c2"): this {
    const payload = Object.isNull(into) ? { urgent: true } : { urgent: true, steeredInto: into };
    return this.fromWith(name, [new MessageDetail(0, DetailKind.Text, text, payload, OtherChatsFeed.at(minute))], minute, chatId);
  }

  public count(): number {
    return this.messages.length;
  }

  public fromProgram(name: string, text: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text)], minute, null, new MessageSender("c1", null, name, true));
  }

  public fromWithNote(name: string, text: string, note: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text), SampleData.detail(1, DetailKind.Note, note)], minute, null,
      new MessageSender("c2", name.toLowerCase(), name));
  }

  public woken(names: readonly string[], minute: number, notes: readonly string[] = [], facts: JsonObject = {}): this {
    return this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, "Woken.", {
      source: "chatWake", wakeId: `wake-${minute}`, wakeSourceMessageId: "q0", wakeChatId: "c2",
      wakeReplies: names.map(t => ({ name: t, status: MessageStatus.Completed, text: `${t} answers.` })), ...facts
    }, OtherChatsFeed.at(minute)), ...notes.map((t, index) => SampleData.detail(index + 1, DetailKind.Note, t))], minute, null,
    new MessageSender("c2", names.length === 0 ? null : "t1", names[0] ?? "TeamRun"));
  }

  public taskWake(text: string, minute: number, origin: string = "m0", steps: readonly MessageDetail[] = []): this {
    return this.taskEnded(ProtocolResources.wakeCommandTask, minute, origin, [...steps, SampleData.detail(steps.length + 1, DetailKind.Text, text)]);
  }

  public taskEnded(kind: string, minute: number, origin: string, details: readonly MessageDetail[], status: MessageStatus = MessageStatus.Completed,
    name: string = "Lead"): this {
    const at = OtherChatsFeed.at(minute);
    const wake = { wakeTask: { kind, name: "Run the tests", ending: "exited with code 0", text: "3 passed" } };
    return this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, "Woken.",
      { source: "chatWake", wakeId: `wake-${minute}`, wakeSourceMessageId: origin, wakeReplyId: "r", ...wake }, at)], minute, null, null)
      .add(MessageAuthor.Provider, [new MessageDetail(0, DetailKind.Note, "Woken when a command ended.", { source: "wakeReceived", ...wake }, at), ...details], minute,
        name, null, status);
  }

  public tasksEnded(tasks: readonly JsonObject[], minute: number, origin: string, details: readonly MessageDetail[], status: MessageStatus = MessageStatus.Completed): this {
    const at = OtherChatsFeed.at(minute);
    const wake = { wakeTasks: [...tasks] };
    return this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, "Woken.",
      { source: "chatWake", wakeId: `wake-${minute}`, wakeSourceMessageId: origin, wakeReplyId: "r", ...wake }, at)], minute, null, null)
      .add(MessageAuthor.Provider, [new MessageDetail(0, DetailKind.Note, `Woken when ${tasks.length} sub-agents or background commands of this chat ended.`,
        { source: "wakeReceived", ...wake }, at), ...details], minute, "Lead", null, status);
  }

  public reminded(due: number, minute: number, text: string, details: readonly MessageDetail[], refusal: string | null = null): this {
    const at = OtherChatsFeed.at(minute);
    const wake = { wakeTask: { kind: ProtocolResources.wakeReminderTask, name: OtherChatsFeed.at(due), ending: refusal, text } };
    const end = Object.isNull(refusal) ? { wakeReplyId: "r" } : { wakeEnd: ProtocolResources.wakeNotStartedEnd };
    this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, "Woken.",
      { source: "chatWake", wakeId: `wake-${minute}`, wakeSourceMessageId: "m0", ...wake, ...end }, at)], minute, null, null);
    return !Object.isNull(refusal) ? this : this.add(MessageAuthor.Provider, [new MessageDetail(0, DetailKind.Note, "Started by a reminder.",
      { source: "wakeReceived", ...wake }, at), ...details], minute, "Lead", null);
  }

  public replyWith(details: readonly MessageDetail[], minute: number, status: MessageStatus = MessageStatus.Completed): this {
    return this.add(MessageAuthor.Provider, details, minute, "Lead", null, status);
  }

  public planned(text: string, minute: number): this {
    this.context.answer(MethodName.ChatList, () => [SampleData.conversation.withPlanFirst(true).toJson()]);
    this.replyWith([new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan([], null, text, false, false).toJson(), OtherChatsFeed.at(minute))], minute);
    const { requested, observed, nativeSessionId } = SampleData.provenance;
    const provenance = new Provenance("a1", requested.withPlanFirst(true), observed, nativeSessionId, false);
    this.messages.push(...this.messages.splice(-1).map(t => t.withProvenance(provenance)));
    return this;
  }

  public shortened(details: readonly MessageDetail[], minute: number, files: readonly FileChangeSummary[]): this {
    this.replyWith(details, minute);
    this.messages.push(...this.messages.splice(-1).map(t => t.withFiles(files)));
    return this;
  }

  public sized(pictures: readonly PictureSize[]): this {
    this.messages.push(...this.messages.splice(-1).map(t => Message.fromJson({ ...t.toJson(), pictureSizes: pictures.map(u => u.toJson()) })));
    return this;
  }

  public cut(sequence: number, ...path: readonly (string | number)[]): this {
    const clip = new ContentClip(ContentClip.pathOf(path), 300_000);
    this.messages.push(...this.messages.splice(-1).map(t => t.withDetails(t.details.map(u => u.sequence !== sequence ? u
      : new MessageDetail(u.sequence, u.kind, u.text, u.payload, u.createdAt, u.parentSequence, [clip]))).withFiles(t.files)));
    return this;
  }

  public measured(inputTokens: number, outputTokens: number): this {
    this.messages.push(...this.messages.splice(-1).map(t => t.withProvenance(SampleData.provenance.withUsage(new ReplyUsage(inputTokens, outputTokens, null, null)))));
    return this;
  }

  public lasted(seconds: number): this {
    this.messages.push(...this.messages.splice(-1).map(t => t.withStatus(t.status, new Date(Date.parse(t.createdAt) + seconds * 1_000).toISOString())));
    return this;
  }

  public leaveOutSteps(): this {
    this.messages.push(...this.messages.splice(-1).map(t => t.withDetails(t.details, true).withFiles(t.files)));
    return this;
  }

  public own(text: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text)], minute, null, null);
  }

  public ownWith(text: string, minute: number, attachments: readonly MessageAttachment[]): this {
    const at = OtherChatsFeed.at(minute);
    const sequence = this.messages.length;
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, text)], null, at, null, at, attachments));
    return this;
  }

  public steer(text: string, minute: number, into: string): this {
    return this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, text, { steeredInto: into }, OtherChatsFeed.at(minute))], minute, null, null);
  }

  public reply(text: string, minute: number, name: string = "Lead"): this {
    return this.add(MessageAuthor.Provider, [SampleData.detail(0, DetailKind.Text, text)], minute, name, null);
  }

  public replyFor(text: string, minute: number, seconds: number): this {
    const sequence = this.messages.length;
    const at = OtherChatsFeed.at(minute);
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, "m0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)],
      SampleData.provenance, at, at, new Date(Date.parse(at) + seconds * 1_000).toISOString(), [], "lead", "Lead", [], null));
    return this;
  }

  public unasked(text: string, minute: number): this {
    const at = OtherChatsFeed.at(minute);
    const sequence = this.messages.length;
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, text)], SampleData.provenance, at, at, at, [], "lead", "Lead", [], null));
    return this;
  }

  public replyWithStep(text: string, minute: number): this {
    return this.add(MessageAuthor.Provider, [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(minute)),
      SampleData.detail(1, DetailKind.Text, text)], minute, "Lead", null);
  }

  public thought(text: string, minute: number, before: readonly MessageDetail[] = []): this {
    return this.add(MessageAuthor.Provider, [...before, ...this.thoughtThen(before.length, text, minute)], minute, "Lead", null);
  }

  public noted(source: string, text: string, minute: number,
    facts: JsonObject = { teammateName: "Lead", summary: "What was said.", chatId: "c2" }): this {
    const sequence = this.messages.length;
    const at = OtherChatsFeed.at(minute);
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, text, { source, ...facts }, at)], null, at, null, at));
    return this;
  }

  public endSpace(selector: string): number {
    const bottom = Math.max(...this.all(selector).map(t => t.getBoundingClientRect().bottom));
    return Required.of(this.view.viewport()).getBoundingClientRect().bottom - bottom;
  }

  public async scrollByAsync(distance: number): Promise<void> {
    const viewport = Required.of(this.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop += distance;
    await this.view.settleAsync();
  }

  public async wheelAsync(distance: number): Promise<void> {
    const viewport = Required.of(this.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop += distance;
    await HistoryView.renderedFrameAsync();
  }

  public async scrollToEndAsync(): Promise<void> {
    const viewport = Required.of(this.view.viewport());
    if (viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop >= 1) {
      viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      viewport.scrollTop = viewport.scrollHeight;
    }
    await this.view.settleAsync();
  }

  public claudeWake(text: string, minute: number, steps: readonly MessageDetail[] = []): this {
    const sequence = this.messages.length;
    const at = OtherChatsFeed.at(minute);
    const origin = Required.of(this.messages.findLast(t => t.author === MessageAuthor.Provider)).id;
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, origin, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, at), ...steps,
        ...this.thoughtThen(steps.length + 1, text, minute)],
      SampleData.provenance, at, at, at, [], "lead", "Lead", [], null, false, null, false, this.isChatStarted(origin)));
    return this;
  }

  public holdEarlier(isHeld: (read: EarlierRead) => boolean = () => true): this {
    this.context.answer(MethodName.MessagePage, t => OtherChatsFeed.isRead(t, isHeld) ? this.earlier.promise.then(() => this.pageOf(t)) : this.pageOf(t));
    return this;
  }

  public holdOtherThan(message: Message): () => void {
    const held = new DeferredResponse();
    this.context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === message.chatId
      ? new MessagePage([message], false, false, 1).toJson() : held.promise.then(() => this.pageOf(t)));
    return () => held.resolve(null);
  }

  public tallRows(): this {
    this.view.element().append(Object.assign(document.createElement("style"), { textContent: OtherChatsFeed.tallRowStyle }));
    return this;
  }

  public shortenLongReads(rows: number): this {
    this.longReadRows = rows;
    return this;
  }

  public fillLaterReads(): this {
    this.fillsLaterReads = true;
    return this;
  }

  public failEarlier(isFailed: (read: EarlierRead) => boolean = () => true): this {
    this.context.answer(MethodName.MessagePage, t => OtherChatsFeed.isRead(t, isFailed) ? Promise.reject(new Error("The chat can't be read.")) : this.pageOf(t));
    return this;
  }

  public allowEarlier(): this {
    this.context.answer(MethodName.MessagePage, t => this.pageOf(t));
    return this;
  }

  public longReads(): readonly EarlierRead[] {
    return this.reads.filter(t => t.rows > Resources.messagePageSize);
  }

  public listReads(): readonly EarlierRead[] {
    return this.reads.filter(t => t.rows <= Resources.messagePageSize);
  }

  public async readsToAsync(sequence: number): Promise<void> {
    await new Promise<void>(resolve => {
      const watching = effect(() => {
        const history = this.view.store().historyOf("c1");
        history?.revision();
        if ((history?.held.at(0)?.sequence ?? Number.POSITIVE_INFINITY) > sequence)
          return;
        watching.destroy();
        resolve();
      }, { injector: TestBed.inject(Injector) });
    });
    await this.view.settleAsync();
  }

  public async readEarlierAsync(): Promise<void> {
    this.earlier.resolve(null);
    await this.view.settleAsync();
  }

  public awaits(replyId: string): this {
    this.awaited.add(replyId);
    return this;
  }

  public put(sequence: number, origin: string, details: readonly MessageDetail[], status: MessageStatus, minute: number, name: string = "Lead",
    endMinute: number = minute): this {
    const at = OtherChatsFeed.at(minute);
    const isOpen = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval].includes(status);
    const endedAt = !isOpen ? new Date(Date.parse(OtherChatsFeed.at(endMinute)) + 1_000).toISOString() : null;
    const message = new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, origin, status, details, SampleData.provenance, at,
      status === MessageStatus.Pending ? null : at, endedAt, [], name.toLowerCase(), name, [], null, false, null, false, this.isChatStarted(origin));
    this.messages[sequence] = this.awaited.has(message.id) ? message.withAwaited() : message;
    return this;
  }

  public change(index: number, facts: JsonObject): this {
    this.messages[index] = Message.fromJson({ ...this.messageAt(index).toJson(), ...facts });
    return this;
  }

  public async changeMessageAsync(index: number, facts: JsonObject): Promise<void> {
    this.change(index, facts);
    this.context.emit(EventName.MessageUpdated, this.messageAt(index).toJson());
    await this.view.settleAsync();
  }

  public async putAsync(sequence: number, origin: string, details: readonly MessageDetail[], status: MessageStatus, minute: number,
    endMinute: number = minute): Promise<void> {
    const isNew = sequence === this.messages.length;
    this.put(sequence, origin, details, status, minute, "Lead", endMinute);
    this.context.emit(isNew ? EventName.MessageCreated : EventName.MessageUpdated, this.messageAt(sequence).toJson());
    await this.view.settleAsync();
  }

  public playAsync(moment: ReplyMoment): Promise<void> {
    if (!Object.isNull(moment.approval))
      this.context.emit(moment.status === MessageStatus.AwaitingApproval ? EventName.ApprovalCreated : EventName.ApprovalUpdated, moment.approval.toJson());
    return this.putAsync(moment.sequence, moment.origin, moment.details, moment.status, 9);
  }

  public async passAsync(milliseconds: number): Promise<void> {
    const clock = TestBed.inject(ClockService);
    if (!(clock instanceof FakeClock))
      throw new TypeError("The chat doesn't run on the test's clock.");
    clock.advance(milliseconds);
    await this.view.settleAsync();
  }

  public attach(index: number, attachments: readonly MessageAttachment[]): this {
    const t = this.messageAt(index);
    this.messages[index] = new Message(t.id, t.chatId, t.sequence, t.author, t.inReplyTo, t.status, t.details, t.provenance, t.createdAt, t.startedAt,
      t.endedAt, attachments, t.teammateId, t.teammateName, t.mentions, t.sender, t.hasEarlierDetails, t.files, t.isAwaited, t.isChatStarted);
    return this;
  }

  public askedBefore(messageId: string): this {
    this.asked.add(messageId);
    return this;
  }

  public async playShortenedAsync(moment: ReplyMoment, files: readonly FileChangeSummary[]): Promise<void> {
    const isNew = moment.sequence === this.messages.length;
    this.put(moment.sequence, moment.origin, moment.details, moment.status, 9);
    const shortened = this.messageAt(moment.sequence).withFiles(files);
    this.messages[moment.sequence] = shortened;
    this.context.emit(isNew ? EventName.MessageCreated : EventName.MessageUpdated, shortened.toJson());
    await this.view.settleAsync();
  }

  public async appendAsync(sequence: number, detail: MessageDetail): Promise<void> {
    const { details } = this.messageAt(sequence);
    const others = details.filter(t => t.sequence !== detail.sequence);
    this.messages[sequence] = this.messageAt(sequence).withDetails([...others, detail]);
    this.context.emit(others.length === details.length ? EventName.DetailAppended : EventName.DetailUpdated,
      new DetailEventPayload(`m${sequence}`, detail).toJson());
    await this.view.settleAsync();
  }

  public async finishAsync(messageId: string, text: string): Promise<void> {
    const index = this.messages.findIndex(t => t.id === messageId);
    const { sequence, inReplyTo, createdAt } = this.messageAt(index);
    const finished = new Message(messageId, "c1", sequence, MessageAuthor.Provider, inReplyTo, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, text)], SampleData.provenance, createdAt, createdAt, createdAt, [], "lead", "Lead", [], null);
    this.messages[index] = finished;
    this.context.emit(EventName.MessageUpdated, finished.toJson());
    await this.view.settleAsync();
  }

  public async answerWaitingAsync(from: number): Promise<void> {
    for (const waiting of this.messages.slice(from).filter(t => t.status === MessageStatus.Pending)) {
      this.put(waiting.sequence, Required.of(waiting.inReplyTo), [SampleData.detail(0, DetailKind.Text, "Read.")], MessageStatus.Completed, 10);
      this.context.emit(EventName.MessageUpdated, this.messageAt(waiting.sequence).toJson());
    }
    await this.view.settleAsync();
  }

  public async receiveAsync(count: number = 1): Promise<void> {
    for (const message of this.messages.slice(-count))
      this.context.emit(EventName.MessageCreated, message.toJson());
    await this.view.settleAsync();
  }

  public async changeAsync(name: string, value: JsonValue): Promise<void> {
    this.set(name, value);
    await this.view.settleAsync();
  }

  public async renamePlaceAsync(title: string): Promise<void> {
    this.context.answer(MethodName.ChatRename, () => new Chat("c2", "p1", title, SampleData.timestamp, SampleData.timestamp).toJson());
    await this.view.store().renameConversation("c2", title);
    await this.view.settleAsync();
  }

  public async scrollToAsync(messageId: string, inside: number = 0): Promise<void> {
    const viewport = Required.of(this.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop += this.topOf(messageId) + inside;
    await this.view.settleAsync();
  }

  public async showAsync(index: number, phrase: string): Promise<void> {
    const { id, createdAt, sequence } = this.messageAt(index);
    await this.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", id, phrase, createdAt, sequence), phrase);
    await this.view.settleAsync();
  }

  public async readAsync(selector: string, index: number, inside: number): Promise<void> {
    const viewport = Required.of(this.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop += this.placeOf(selector, index) + inside;
    await this.view.settleAsync();
  }

  public placeOf(selector: string, index: number = 0): number {
    return this.view.insideOf(this.all(selector)[index]);
  }

  public lastLeftOf(selector: string): number {
    return Required.of(this.all(selector).at(-1)).getBoundingClientRect().left;
  }

  public shownTexts(selector: string): readonly string[] {
    return this.all(selector).map(t => t.textContent.trim());
  }

  public missingTexts(): readonly string[] {
    return this.all("*").filter(t => t.matches(".nol-message-empty") || t.children.length === 0 && t.textContent.includes("No text")).map(t => t.outerHTML);
  }

  public unlabelled(): string[] {
    return this.all("[aria-labelledby]").filter(t => t.getBoundingClientRect().height > 0)
      .map(t => Required.of(t.getAttribute("aria-labelledby"))).filter(t => Object.isNull(document.getElementById(t)));
  }

  public textTopOf(messageId: string): number {
    return this.view.insideOf(this.all(`nol-teamrun-history-message[data-message-id=${messageId}] .nol-markdown-view`)[0]);
  }

  public crowded(): string[] {
    const edge = Required.of(this.view.viewport()).getBoundingClientRect().right;
    return this.all(".reply-time, .group-time, nol-teamrun-work-line .work-time, nol-teamrun-work-line .work-stamp").flatMap(t => {
      const box = t.getBoundingClientRect();
      const line = Required.of(t.closest<HTMLElement>(".sent-line, .work-row, .work-head"));
      if (t.matches(".group-time") && (box.height === 0 || box.bottom <= line.getBoundingClientRect().top))
        return [];
      if (t.matches(".work-time") && box.top >= Required.of(t.closest(".work-words")).getBoundingClientRect().bottom - 0.5)
        return [];
      const names = [...line.querySelectorAll(".fold-text, .reply-line > .sent-chevron, :scope > .sent-toggle, .work-names, .work-said")]
        .flatMap(u => [...u.getClientRects()]);
      const isCovered = names.some(u => u.right > box.left + 0.5 && u.left < box.right - 0.5 && u.bottom > box.top + 0.5 && u.top < box.bottom - 0.5);
      const isCut = box.width === 0 || t.scrollWidth > t.clientWidth || box.right > Math.min(edge, line.getBoundingClientRect().right) + 0.5;
      return isCovered || isCut ? [`${t.className} ${t.textContent.trim()} covered ${isCovered} cut ${isCut}`] : [];
    });
  }

  public messageEnd(): number {
    const probe = Required.of(this.all(".last-row").at(-1)).appendChild(document.createElement("div"));
    probe.style.paddingBlockEnd = "var(--nol-teamrun-message-end)";
    const end = Number.parseFloat(getComputedStyle(probe).paddingBlockEnd);
    probe.remove();
    return end;
  }

  public lineTopsOf(selector: string): number[] {
    return this.all(selector).map(t => {
      const range = document.createRange();
      range.selectNodeContents(Required.of(document.createTreeWalker(t, NodeFilter.SHOW_TEXT).nextNode()));
      return range.getBoundingClientRect().top;
    });
  }

  public topOf(messageId: string): number {
    return this.view.insideOf(this.all(`nol-teamrun-history-message[data-message-id=${messageId}]`)[0]);
  }

  public async openAsync(): Promise<void> {
    this.fixture.componentRef.setInput("chatId", "c1");
    await this.drawAsync();
  }

  public async openWithComposerAsync(): Promise<void> {
    this.replace(TestBed.createComponent(ConversationComponent));
    this.fixture.componentRef.setInput("instance", "c1");
    await this.drawAsync();
  }

  public async reopenAsync(): Promise<void> {
    const styles = this.view.element().querySelectorAll(":scope > style");
    this.replace(TestBed.createComponent(HistoryComponent));
    this.view.element().append(...styles);
    await this.openAsync();
  }

  public set(name: string, value: JsonValue): this {
    this.context.changeSetting(name, value);
    return this;
  }

  public outline(): string[] {
    return this.all("nol-teamrun-reply-line, nol-teamrun-history-message").map(t => {
      const time = t.querySelector(".reply-time, .nol-message-header .nol-message-time")?.textContent?.trim() ?? "no time";
      if (t.matches("nol-teamrun-reply-line"))
        return [t.querySelector(".sent-toggle")?.textContent, time, ...this.textsOf(t)].join(" | ");
      return [t.querySelector(".nol-message-author")?.textContent ?? "no name", time, ...this.textsOf(t)].join(" | ");
    });
  }

  public rows(): string[] {
    return this.all("nol-teamrun-work-line, nol-teamrun-history-message").map(t => this.outlineOf(t));
  }

  public lines(): string[] {
    return this.all("nol-teamrun-work-line .work-open, nol-teamrun-work-line .work-entry").map(t => t.matches(".work-open")
      ? `${t.querySelector(".sent-toggle")?.textContent?.trim()} ${t.querySelector(".work-time")?.textContent?.trim()}`
      : [t.querySelector(".work-stamp")?.textContent?.trim() ?? "no time", t.querySelector(".work-text")?.textContent?.trim()].join(" | "));
  }

  public all(selector: string): HTMLElement[] {
    return [...this.view.element().querySelectorAll<HTMLElement>(selector)];
  }

  public messageIds(): (string | undefined)[] {
    return this.all("nol-teamrun-history-message").map(t => t.dataset["messageId"]);
  }

  public async clickAsync(selector: string, index: number = 0): Promise<void> {
    Required.of(this.all(selector)[index]).click();
    await this.view.settleAsync();
  }

  public clear(): this {
    this.messages.length = 0;
    return this;
  }

  public showAll(): void {
    Required.of(this.view.store().historyOf("c1")).refresh(new MessagePage(this.messages, false, false, this.messages.length));
  }

  public messageAt(index: number): Message {
    return Required.of(this.messages[index]);
  }

  public release(): void {
    this.view.disconnect();
    ChatDetails.release(this.context);
    TimeFormatService.release(this.context);
    ChatStoreService.release(this.context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  }

  private replace(fixture: ComponentFixture<unknown>): void {
    const { height, width } = this.view.element().style;
    this.fixture.destroy();
    this.fixture = fixture;
    Object.assign(this.view.element().style, { height, width });
  }

  private async drawAsync(): Promise<void> {
    this.fixture.detectChanges();
    await this.view.openAsync("c1");
    await Wait.until(() => expect(this.view.element().querySelector(".nol-virtual-list-row > *")).not.toBeNull());
    await this.view.settleAsync();
  }

  private pageOf(parameters: JsonValue): JsonValue {
    const read = MessagePageParams.fromJson(parameters);
    this.reads.push(...OtherChatsFeed.readOf(parameters));
    const limit = read.limit > Resources.messagePageSize ? Math.min(read.limit, this.longReadRows) : read.limit;
    const isFilled = this.fillsLaterReads && Object.isNull(read.beforeSequence) && !Object.isNull(read.afterSequence);
    return this.pages.pageOf(new MessagePageParams(read.chatId, read.beforeSequence, read.afterSequence, limit, read.shortensSteps,
      read.foldsReplies && !isFilled).toJson());
  }

  private outlineOf(row: HTMLElement): string {
    if (row.matches("nol-teamrun-work-line"))
      return [row.querySelector(".work-open .sent-toggle")?.textContent?.trim(),
        row.querySelector(".work-head .work-time")?.textContent?.replace("·", "").trim()].join(" | ");
    const time = row.querySelector(".nol-message-header .nol-message-time")?.textContent?.trim() ?? "no time";
    return [row.querySelector(".nol-message-author")?.textContent ?? "no name", time, ...this.textsOf(row)].join(" | ");
  }

  private textsOf(row: HTMLElement): string[] {
    return [...row.querySelectorAll(".nol-markdown-view")].map(t => t.textContent.trim());
  }

  private thoughtThen(sequence: number, text: string, minute: number): readonly MessageDetail[] {
    const thought = new MessageDetail(sequence, DetailKind.Reasoning, "Nothing to answer here.", null, OtherChatsFeed.at(minute));
    return text.length === 0 ? [thought] : [thought, SampleData.detail(sequence + 1, DetailKind.Text, text)];
  }

  private add(author: MessageAuthor, details: readonly MessageDetail[], minute: number, name: string | null, sender: MessageSender | null,
    status: MessageStatus = MessageStatus.Completed): this {
    const sequence = this.messages.length;
    const at = OtherChatsFeed.at(minute);
    const isReply = author === MessageAuthor.Provider;
    const endedAt = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval].includes(status) ? null : isReply ? new Date(Date.parse(at) + 1_000).toISOString() : at;
    const origin = isReply ? Required.of(this.messages.findLast(t => t.author === MessageAuthor.User)).id : null;
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, author, origin, status, details,
      isReply ? SampleData.provenance : null, at, isReply && status !== MessageStatus.Pending ? at : null, endedAt, [],
      name?.toLowerCase() ?? null, name, [], sender, false, null, false, this.isChatStarted(origin)));
    return this;
  }

  private isChatStarted(origin: string | null): boolean {
    const source = this.messages.find(t => t.id === origin);
    if (Object.isUndefined(source))
      return false;
    return source.author === MessageAuthor.Provider ? source.isChatStarted
      : OtherChatsFeed.starts.isFromAnotherChat(source) || this.isChatStarted(OtherChatsFeed.starts.sourceIdOf(source));
  }

  private static readOf(parameters: JsonValue): readonly EarlierRead[] {
    const { beforeSequence, afterSequence, limit, isAround } = MessagePageParams.fromJson(parameters);
    if (!Object.isNull(beforeSequence) && !isAround)
      return [new EarlierRead(Math.max(0, beforeSequence - limit), beforeSequence)];
    return Object.isNull(afterSequence) || limit === Resources.joinedRepliesReach ? [] : [new EarlierRead(afterSequence + 1, afterSequence + 1 + limit)];
  }

  private static isRead(parameters: JsonValue, matches: (read: EarlierRead) => boolean): boolean {
    return OtherChatsFeed.readOf(parameters).some(matches);
  }

  public static at(minute: number): string {
    return new Date(OtherChatsFeed.start + minute * 60_000).toISOString();
  }
}
