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

import { ReplyLineComponent } from "../../src/app/components/reply-line/reply-line.component";
import type { WakeReceived } from "../../src/app/models/wake-received";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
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
    this.fixture.componentRef.setInput("labelId", "reply-label");
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(received: WakeReceived, index: number = 0, prepare: (context: FakeWindowPartContext) => void = () => undefined,
    message: Message = SampleData.userMessage): Promise<ReplyLinePart> {
    const context = SampleData.createContext();
    prepare(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, provideMarkdown()] });
    const part = new ReplyLinePart(context, received, index, message);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(PartReads.text(part.root, ".sent-toggle")).toBeTruthy());
    return part;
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
