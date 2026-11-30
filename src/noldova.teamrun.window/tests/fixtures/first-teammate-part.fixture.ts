/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { Conversation, Harness, MethodName, Teammate } from "@noldova/teamrun.protocol";

import { FirstTeammateComponent } from "../../src/app/components/first-teammate/first-teammate.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class FirstTeammatePart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<FirstTeammateComponent>;
  public closed: number = 0;

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<FirstTeammateComponent>) {
    this.context = context;
    this.fixture = fixture;
    fixture.componentInstance.closed.subscribe(() => this.closed++);
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get nameField(): HTMLInputElement {
    const found = this.one("input.nol-teamrun-teammate-name");
    if (!(found instanceof HTMLInputElement))
      throw new Error("The name field isn't an input.");
    return found;
  }

  public get start(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-start-chatting"));
  }

  public static async createAsync(configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<FirstTeammatePart> {
    const context = SampleData.createContext()
      .answer(MethodName.TeammateCreate, t => new Teammate("t1", (t as { readonly name: string }).name, null, (t as { readonly providerId: string }).providerId,
        Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp).toJson());
    SampleData.keepCreatedEmpty(context, () => new Conversation("c7", null, "New chat", SampleData.timestamp, SampleData.timestamp));
    configure(context);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.enabledProviders().length]).toEqual([true, 1]));
    const fixture = TestBed.createComponent(FirstTeammateComponent);
    fixture.componentRef.setInput("store", store);
    fixture.componentRef.setInput("context", context);
    fixture.autoDetectChanges();
    const part = new FirstTeammatePart(context, fixture);
    await Wait.until(() => expect(part.nameField.value).not.toBe(""));
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public async typeAsync(name: string): Promise<void> {
    this.nameField.value = name;
    this.nameField.dispatchEvent(new Event("input"));
    await Wait.until(() => expect(this.text(".nol-teamrun-first-teammate-mention") ?? "").toBe(name.trim() === "" ? "" : Resources.formatMention(name.trim())));
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
