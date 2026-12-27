/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { ReplyLineComponent } from "../../src/app/components/reply-line/reply-line.component";
import { ConversationHistorySource } from "../../src/app/models/conversation-history-source";
import { SourceChoices } from "../../src/app/models/source-choices";
import { SourceLabels } from "../../src/app/models/source-labels";
import { SourceRows } from "../../src/app/models/source-rows";
import type { WakeReceived } from "../../src/app/models/wake-received";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { FormatterService } from "../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../src/app/services/organization-catalog";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ReplyLinePart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<ReplyLineComponent>;

  private constructor(context: FakeWindowPartContext, received: WakeReceived, index: number, message: Message) {
    this.context = context;
    this.fixture = TestBed.createComponent(ReplyLineComponent);
    this.fixture.componentRef.setInput("message", message);
    this.fixture.componentRef.setInput("received", received);
    this.fixture.componentRef.setInput("reply", received.replies[index]);
    this.fixture.componentRef.setInput("replyIndex", index);
    const source = new ConversationHistorySource(new MessagePage([message], false, false, 1), () => Promise.resolve([]));
    this.fixture.componentRef.setInput("rows", new SourceRows(source, new SourceChoices(), ChatStoreService.of(context), TestBed.inject(FormatterService),
      new SourceLabels(ChatStoreService.of(context), OrganizationCatalog.of(context)), () => false, () => received, () => [], () => false, () => false));
    this.fixture.componentRef.setInput("labelId", "reply-label");
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(received: WakeReceived, index: number = 0, prepare: (context: FakeWindowPartContext) => void = () => undefined,
    message: Message = ReplyLinePart.wakeOf(received)): Promise<ReplyLinePart> {
    const context = SampleData.createContext();
    prepare(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, provideMarkdown()] });
    const part = new ReplyLinePart(context, received, index, message);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(PartReads.text(part.root, ".sent-toggle")).toBeTruthy());
    return part;
  }

  public static wakeOf(received: WakeReceived, notes: readonly string[] = [], chatId: string = "c2", text: string = "Woken."): Message {
    const at = SampleData.timestamp;
    const payload: JsonObject = { source: "chatWake", wakeId: "w1-wake", wakeSourceMessageId: "q0", wakeChatId: Required.of(received.chatId),
      wakeReplies: received.replies.map(t => ({ name: t.name, status: t.status, text: t.text })) };

    return new Message("w1", chatId, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, payload, at), ...notes.map((t, index) => new MessageDetail(index + 1, DetailKind.Note, t, null, at))],
      null, at, null, at, [], null, null, [], new MessageSender(Required.of(received.chatId), "t1", Required.of(received.replies[0]).name));
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public texts(selector: string): string[] {
    return PartReads.texts(this.root, selector);
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
