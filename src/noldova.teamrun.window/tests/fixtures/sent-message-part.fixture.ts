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
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { SentMessageComponent } from "../../src/app/components/sent-message/sent-message.component";
import { MessageControlState } from "../../src/app/models/message-control-state";
import type { SentMessage } from "../../src/app/models/sent-message";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class SentMessagePart {
  public readonly context: FakeWindowPartContext;
  public readonly state: MessageControlState;
  public readonly fixture: ComponentFixture<SentMessageComponent>;

  private constructor(context: FakeWindowPartContext, sent: SentMessage, state: MessageControlState) {
    this.context = context;
    this.state = state;
    this.fixture = TestBed.createComponent(SentMessageComponent);
    this.fixture.componentRef.setInput("message", SampleData.reply);
    this.fixture.componentRef.setInput("sent", sent);
    this.fixture.componentRef.setInput("state", state);
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get store(): ChatStoreService {
    return ChatStoreService.of(this.context);
  }

  public get isOpen(): boolean {
    return PartReads.one(this.root, ".sent-toggle").getAttribute("aria-expanded") === "true";
  }

  public static async createAsync(sent: SentMessage, prepare: (context: FakeWindowPartContext) => void = () => undefined,
    state: MessageControlState = new MessageControlState()): Promise<SentMessagePart> {
    const context = SampleData.createContext();
    prepare(context);
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, provideMarkdown()] });
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    const part = new SentMessagePart(context, sent, state);
    await Wait.until(() => expect(PartReads.text(part.root, ".sent-toggle")).toBeTruthy());
    return part;
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public async toggleAsync(): Promise<void> {
    const before = this.root.querySelector(".sent-text");
    PartReads.one(this.root, ".sent-toggle").click();
    await Wait.until(() => expect(this.root.querySelector(".sent-text") === before).toBe(false));
  }

  public release(): void {
    ChatDetails.release(this.context);
    ChatStoreService.release(this.context);
  }
}
