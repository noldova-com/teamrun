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
import type { Message } from "@noldova/teamrun.protocol";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { WakeLineComponent } from "../../src/app/components/wake-line/wake-line.component";
import type { MessageControlState } from "../../src/app/models/message-control-state";
import type { WakeReceived } from "../../src/app/models/wake-received";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class WakeLinePart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<WakeLineComponent>;
  private readonly received: WakeReceived;
  private readonly message: Message;
  private readonly alone: boolean;
  private readonly state: MessageControlState | null;
  private readonly labelId: string | null;

  private constructor(context: FakeWindowPartContext, received: WakeReceived, message: Message, alone: boolean, state: MessageControlState | null,
    labelId: string | null) {
    this.context = context;
    this.received = received;
    this.message = message;
    this.alone = alone;
    this.state = state;
    this.labelId = labelId;
    this.fixture = TestBed.createComponent(WakeLineComponent);
    this.fixture.componentRef.setInput("message", message);
    this.fixture.componentRef.setInput("received", received);
    this.fixture.componentRef.setInput("alone", alone);
    this.fixture.componentRef.setInput("state", state);
    this.fixture.componentRef.setInput("labelId", labelId);
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get store(): ChatStoreService {
    return ChatStoreService.of(this.context);
  }

  public static async createAsync(received: WakeReceived, message: Message = SampleData.userMessage, alone: boolean = false,
    state: MessageControlState | null = null, labelId: string | null = null): Promise<WakeLinePart> {
    return WakeLinePart.openAsync(SampleData.createContext(), received, message, alone, state, labelId);
  }

  public static createWithTeammatesAsync(received: WakeReceived): Promise<WakeLinePart> {
    return WakeLinePart.createPreparedAsync(received, t => void new TeammateFixture(t));
  }

  public static createPreparedAsync(received: WakeReceived, prepare: (context: FakeWindowPartContext) => void): Promise<WakeLinePart> {
    const context = SampleData.createContext();
    prepare(context);
    return WakeLinePart.openAsync(context, received, SampleData.userMessage, false, null, null);
  }

  private static async openAsync(context: FakeWindowPartContext, received: WakeReceived, message: Message, alone: boolean, state: MessageControlState | null,
    labelId: string | null): Promise<WakeLinePart> {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, provideMarkdown()] });
    const part = new WakeLinePart(context, received, message, alone, state, labelId);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await part.shownAsync();
    return part;
  }

  public async holdHistoryAsync(): Promise<void> {
    await Wait.until(() => expect(this.store.conversation(this.message.conversationId)?.id).toBe(this.message.conversationId));
    await this.store.selectConversation(this.message.conversationId);
    await Wait.until(() => expect(this.store.historyOf(this.message.conversationId)?.find(this.message.id)?.id).toBe(this.message.id));
  }

  public async createdAgainAsync(): Promise<WakeLinePart> {
    this.fixture.destroy();
    const part = new WakeLinePart(this.context, this.received, this.message, this.alone, this.state, this.labelId);
    await part.shownAsync();
    return part;
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public texts(selector: string): string[] {
    return PartReads.texts(this.root, selector);
  }

  public async toggleAsync(): Promise<void> {
    const before = this.root.querySelector(".wake-replies");
    PartReads.one(this.root, ".wake-toggle").click();
    await Wait.until(() => expect(this.root.querySelector(".wake-replies") === before).toBe(false));
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }

  private async shownAsync(): Promise<void> {
    await Wait.until(() => expect(PartReads.text(this.root, ".wake-toggle, .wake-label")).toBeTruthy());
  }
}
