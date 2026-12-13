/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat, DetailKind, EventName, Message, MessageAuthor, MessageDetail, MessagePageParams, MessageSender, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { HistoryComponent } from "../../src/app/components/history/history.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { Resources } from "../../src/resources";
import { DeferredResponse } from "./deferred-response.fixture";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { HistoryView } from "./history-view.fixture";
import { ListedPages } from "./listed-pages.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class OtherChatsFeed {
  private static readonly start: number = new Date(2026, 11, 13, 12, 0).getTime();
  private readonly messages: Message[] = [];
  private readonly pages: ListedPages = new ListedPages(() => this.messages);
  private readonly earlier: DeferredResponse = new DeferredResponse();
  private readonly fixture: ComponentFixture<HistoryComponent>;

  public readonly context: FakeWindowPartContext;
  public readonly view: HistoryView;

  public constructor(width: string = "900px", place: string = "Second") {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    this.context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [SampleData.conversation, new Chat("c2", "p1", place, SampleData.timestamp, SampleData.timestamp)]
        .map(t => t.toJson()))
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.MessagePage, t => this.pages.pageOf(t));
    ChatDetails.register(this.context);
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: this.context }, { provide: WindowPartTokens.shown, useValue: signal(true) },
        ChatStoreService.provider, { provide: ClockService, useValue: new FakeClock(OtherChatsFeed.start) }, provideMarkdown(), provideCodeHighlighting(),
        CodeHighlightingFixture.sharedShiki]
    });
    this.fixture = TestBed.createComponent(HistoryComponent);
    this.view = new HistoryView(() => this.fixture, () => this.context);
    this.view.element().style.height = "600px";
    this.view.element().style.width = width;
  }

  public from(name: string, text: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text)], minute, null, new MessageSender("c2", name.toLowerCase(), name));
  }

  public fromWithNote(name: string, text: string, note: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text), SampleData.detail(1, DetailKind.Note, note)], minute, null,
      new MessageSender("c2", name.toLowerCase(), name));
  }

  public woken(names: readonly string[], minute: number): this {
    return this.add(MessageAuthor.User, [new MessageDetail(0, DetailKind.Text, "Woken.", {
      source: "chatWake", wakeId: `wake-${minute}`, wakeSourceMessageId: "q0", wakeChatId: "c2",
      wakeReplies: names.map(t => ({ name: t, status: MessageStatus.Completed, text: `${t} answers.` }))
    }, OtherChatsFeed.at(minute))], minute, null, new MessageSender("c2", "t1", Required.of(names[0])));
  }

  public own(text: string, minute: number): this {
    return this.add(MessageAuthor.User, [SampleData.detail(0, DetailKind.Text, text)], minute, null, null);
  }

  public reply(text: string, minute: number, name: string = "Lead"): this {
    return this.add(MessageAuthor.Provider, [SampleData.detail(0, DetailKind.Text, text)], minute, name, null);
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

  public holdEarlier(): this {
    this.context.answer(MethodName.MessagePage, t => Object.isNull(MessagePageParams.fromJson(t).beforeSequence) ? this.pages.pageOf(t)
      : this.earlier.promise.then(() => this.pages.pageOf(t)));
    return this;
  }

  public async readEarlierAsync(): Promise<void> {
    this.earlier.resolve(null);
    await this.view.settleAsync();
  }

  public async receiveAsync(): Promise<void> {
    this.context.emit(EventName.MessageCreated, Required.of(this.messages.at(-1)).toJson());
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

  public textTopOf(messageId: string): number {
    return this.view.insideOf(this.all(`nol-teamrun-history-message[data-message-id=${messageId}] .nol-markdown-view`)[0]);
  }

  public crowded(): string[] {
    const edge = Required.of(this.view.viewport()).getBoundingClientRect().right;
    return this.all(".reply-time, .group-time, .empty-reply").flatMap(t => {
      const box = t.getBoundingClientRect();
      const line = Required.of(t.closest<HTMLElement>(".sent-line"));
      const names = [...line.querySelectorAll(".fold-text, .sender-label > .sent-chevron, :scope > .sent-toggle")].flatMap(u => [...u.getClientRects()]);
      const isCovered = names.some(u => u.right > box.left + 0.5 && u.left < box.right - 0.5 && u.bottom > box.top + 0.5 && u.top < box.bottom - 0.5);
      const isCut = box.width === 0 || t.scrollWidth > t.clientWidth || box.right > Math.min(edge, line.getBoundingClientRect().right) + 0.5;
      return isCovered || isCut ? [`${t.className} ${t.textContent.trim()} covered ${isCovered} cut ${isCut}`] : [];
    });
  }

  public tightness(): boolean[] {
    return this.all("nol-teamrun-reply-line").map(t => t.classList.contains("nol-teamrun-reply-line-tight"));
  }

  public topOf(messageId: string): number {
    return this.view.insideOf(this.all(`nol-teamrun-history-message[data-message-id=${messageId}]`)[0]);
  }

  public async openAsync(): Promise<void> {
    this.fixture.componentRef.setInput("chatId", "c1");
    this.fixture.detectChanges();
    await this.view.openAsync("c1");
    await Wait.until(() => expect(this.view.element().querySelector(".nol-virtual-list-row > *")).not.toBeNull());
    await this.view.settleAsync();
  }

  public set(name: string, value: JsonValue): this {
    this.context.changeSetting(name, value);
    return this;
  }

  public outline(): string[] {
    return this.all("nol-teamrun-source-group-line, nol-teamrun-reply-line, nol-teamrun-history-message").map(t => {
      const time = t.querySelector(".group-time, .reply-time, .nol-message-header .nol-message-time")?.textContent?.trim() ?? "no time";
      if (t.matches("nol-teamrun-source-group-line"))
        return `${t.querySelector(".sent-toggle")?.textContent} ${time}`;
      if (t.matches("nol-teamrun-reply-line"))
        return [t.querySelector(".sent-toggle")?.textContent, time, ...this.textsOf(t), ...t.querySelector(".empty-reply") ? ["check"] : []].join(" | ");
      return [t.querySelector(".nol-message-author")?.textContent ?? "no name", time, ...this.textsOf(t)].join(" | ");
    });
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

  public messageAt(index: number): Message {
    return Required.of(this.messages[index]);
  }

  public release(): void {
    this.view.disconnect();
    ChatDetails.release(this.context);
    ChatStoreService.release(this.context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  }

  private textsOf(row: HTMLElement): string[] {
    return [...row.querySelectorAll(".nol-markdown-view")].map(t => t.textContent.trim());
  }

  private add(author: MessageAuthor, details: readonly MessageDetail[], minute: number, name: string | null, sender: MessageSender | null): this {
    const sequence = this.messages.length;
    const at = OtherChatsFeed.at(minute);
    const isReply = author === MessageAuthor.Provider;
    const previous = this.messages.findLast(t => t.author === MessageAuthor.User);
    this.messages.push(new Message(`m${sequence}`, "c1", sequence, author, isReply ? Required.of(previous).id : null, MessageStatus.Completed, details,
      isReply ? SampleData.provenance : null, at, isReply ? at : null, isReply ? new Date(Date.parse(at) + 1_000).toISOString() : at, [],
      name?.toLowerCase() ?? null, name, [], sender));
    return this;
  }

  private static at(minute: number): string {
    return new Date(OtherChatsFeed.start + minute * 60_000).toISOString();
  }
}
