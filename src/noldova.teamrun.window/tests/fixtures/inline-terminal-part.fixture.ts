/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";

import { InlineTerminalComponent } from "../../src/app/components/inline-terminal/inline-terminal.component";
import type { IRunPlace } from "../../src/app/interfaces/i-run-place";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ChatTerminals } from "../../src/app/services/chat-terminals";
import { InlineTerminals } from "../../src/app/services/inline-terminals";
import { FakeInlineTerminals, FakeRunStarter } from "./fake-inline-terminals.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

@Component({
  selector: "nol-test-inline-terminal",
  imports: [InlineTerminalComponent],
  template: `<nol-teamrun-inline-terminal [owner]="owner" messageId="m1" site="text" [block]="block()" />`
})
export class InlineTerminalHost {
  public readonly owner: string = ChatTerminals.ownerFor("c1");
  public readonly block: WritableSignal<number> = signal(0);
}

export class InlineTerminalPart {
  public readonly context: FakeWindowPartContext;
  public readonly starter: FakeRunStarter;
  public readonly fakes: FakeInlineTerminals = new FakeInlineTerminals();
  public readonly terminals: ChatTerminals;
  public readonly fixture: ComponentFixture<InlineTerminalHost>;

  private constructor(context: FakeWindowPartContext, starter: FakeRunStarter) {
    this.context = context;
    this.starter = starter;
    this.terminals = ChatTerminals.provide(context, ChatStoreService.of(context), null,
      () => new InlineTerminals(starter, (sessionId, _injector, rows) => this.fakes.open(sessionId, rows)));
    this.fixture = TestBed.createComponent(InlineTerminalHost);
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), "nol-teamrun-inline-terminal");
  }

  public get live(): HTMLElement {
    return PartReads.one(this.root, ".live");
  }

  public static async createAsync(sessions: readonly (string | Error)[]): Promise<InlineTerminalPart> {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const starter = new FakeRunStarter();
    starter.sessions = [...sessions];
    const part = new InlineTerminalPart(context, starter);
    await Wait.until(() => expect(part.root.querySelector(".live")).not.toBeNull());
    return part;
  }

  public static placeAt(block: number): IRunPlace {
    return { messageId: "m1", site: "text", block };
  }

  public async runAsync(block: number): Promise<void> {
    await Required.of(this.terminals.inlineTerminals).runAsync(this.fixture.componentInstance.owner, "ls", null, [], InlineTerminalPart.placeAt(block));
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public press(init: KeyboardEventInit): boolean {
    const screen = Required.of(this.live.firstElementChild);
    return screen.dispatchEvent(new KeyboardEvent("keydown", { key: "`", code: "Backquote", bubbles: true, cancelable: true, ...init }));
  }

  public async releaseAsync(): Promise<void> {
    this.fixture.destroy();
    await this.terminals.removeAsync();
    ChatStoreService.release(this.context);
  }
}
