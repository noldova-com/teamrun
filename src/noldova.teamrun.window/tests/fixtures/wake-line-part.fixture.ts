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

import { WakeLineComponent } from "../../src/app/components/wake-line/wake-line.component";
import type { WakeReceived } from "../../src/app/models/wake-received";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class WakeLinePart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<WakeLineComponent>;

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<WakeLineComponent>) {
    this.context = context;
    this.fixture = fixture;
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(received: WakeReceived, message: Message = SampleData.userMessage, alone: boolean = false): Promise<WakeLinePart> {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const part = new WakeLinePart(context, TestBed.createComponent(WakeLineComponent));
    part.fixture.componentRef.setInput("message", message);
    part.fixture.componentRef.setInput("received", received);
    part.fixture.componentRef.setInput("alone", alone);
    part.fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(PartReads.text(part.root, ".wake-toggle, .wake-label")).toBeTruthy());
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
}
