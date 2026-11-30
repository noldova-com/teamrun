/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";

import type { IRunPlace } from "../../src/app/interfaces/i-run-place";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ChatTerminals } from "../../src/app/services/chat-terminals";
import { InlineTerminals } from "../../src/app/services/inline-terminals";
import { FakeInlineTerminals, FakeRunStarter } from "./fake-inline-terminals.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { InlineTerminalHost } from "./inline-terminal-host.fixture";
import { InlineTerminalViewportHost } from "./inline-terminal-viewport-host.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class InlineTerminalPart {
  public readonly context: FakeWindowPartContext;
  public readonly starter: FakeRunStarter;
  public readonly fakes: FakeInlineTerminals = new FakeInlineTerminals();
  public readonly terminals: ChatTerminals;
  public readonly fixture: ComponentFixture<InlineTerminalHost>;

  private constructor(context: FakeWindowPartContext, starter: FakeRunStarter, host: Type<InlineTerminalHost>, inline: boolean) {
    this.context = context;
    this.starter = starter;
    this.terminals = ChatTerminals.provide(context, ChatStoreService.of(context), null,
      inline ? () => new InlineTerminals(starter, (sessionId, _injector, rows) => this.fakes.open(sessionId, rows)) : null);
    this.fixture = TestBed.createComponent(host);
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), "nol-teamrun-inline-terminal");
  }

  public get live(): HTMLElement {
    return PartReads.one(this.root, ".live");
  }

  public get viewport(): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), ".nol-virtual-list-viewport");
  }

  public static createAsync(sessions: readonly (string | Error)[]): Promise<InlineTerminalPart> {
    return InlineTerminalPart.startAsync(sessions, InlineTerminalHost, true);
  }

  public static createInViewportAsync(sessions: readonly (string | Error)[]): Promise<InlineTerminalPart> {
    return InlineTerminalPart.startAsync(sessions, InlineTerminalViewportHost, true);
  }

  public static createWithoutInlineAsync(): Promise<InlineTerminalPart> {
    return InlineTerminalPart.startAsync([], InlineTerminalHost, false);
  }

  public static placeAt(block: number): IRunPlace {
    return { messageId: "m1", site: "text", block };
  }

  public static pressOn(target: Element, init: KeyboardEventInit): boolean {
    return target.dispatchEvent(new KeyboardEvent("keydown", { key: "`", code: "Backquote", bubbles: true, cancelable: true, ...init }));
  }

  public async runAsync(block: number): Promise<void> {
    await Required.of(this.terminals.inlineTerminals).runAsync(this.fixture.componentInstance.owner, "ls", null, [], InlineTerminalPart.placeAt(block));
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public press(init: KeyboardEventInit): boolean {
    return InlineTerminalPart.pressOn(Required.of(this.live.firstElementChild), init);
  }

  public async releaseAsync(): Promise<void> {
    this.fixture.destroy();
    await this.terminals.removeAsync();
    ChatStoreService.release(this.context);
  }

  private static async startAsync(sessions: readonly (string | Error)[], host: Type<InlineTerminalHost>, inline: boolean): Promise<InlineTerminalPart> {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const starter = new FakeRunStarter();
    starter.sessions = [...sessions];
    const part = new InlineTerminalPart(context, starter, host, inline);
    await Wait.until(() => expect(part.root.querySelector(".live")).not.toBeNull());
    return part;
  }
}
