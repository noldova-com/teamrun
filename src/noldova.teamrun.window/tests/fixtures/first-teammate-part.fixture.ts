/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { Chat, Harness, MethodName, type Provider, Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";

import { FirstTeammateComponent } from "../../src/app/components/first-teammate/first-teammate.component";
import { ProviderTerminalComponent } from "../../src/app/components/provider-terminal/provider-terminal.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";
import { DeferredResponse } from "./deferred-response.fixture";
import { FakeEmbeddedTerminals } from "./fake-embedded-terminals.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { SelectChoice } from "./select-choice.fixture";
import { Wait } from "./wait.fixture";

export class FirstTeammatePart {
  public readonly context: FakeWindowPartContext;
  public readonly terminals: FakeEmbeddedTerminals;
  public readonly fixture: ComponentFixture<FirstTeammateComponent>;
  public closed: number = 0;

  private constructor(context: FakeWindowPartContext, terminals: FakeEmbeddedTerminals, fixture: ComponentFixture<FirstTeammateComponent>) {
    this.context = context;
    this.terminals = terminals;
    this.fixture = fixture;
    fixture.componentInstance.closed.subscribe(() => this.closed++);
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get nameField(): HTMLInputElement {
    return PartReads.inputOf(this.one("input.nol-teamrun-teammate-name"));
  }

  public get start(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-start-chatting"));
  }

  public get providerButton(): HTMLElement {
    return this.one("nol-select.nol-teamrun-provider .nol-select-button");
  }

  public get teammateDialog(): HTMLElement {
    return PartReads.one(document, "nol-teamrun-teammate-dialog");
  }

  public get teammateDialogName(): HTMLInputElement {
    return PartReads.inputOf(PartReads.one(this.teammateDialog, "input.nol-teamrun-teammate-name"));
  }

  public get teammateDialogSave(): HTMLButtonElement {
    return PartReads.buttonOf(PartReads.one(document, ".nol-teamrun-save"));
  }

  public static async createAsync(configure: (context: FakeWindowPartContext) => void = () => undefined,
    providers: readonly Provider[] = [SampleData.provider]): Promise<FirstTeammatePart> {
    const part = await FirstTeammatePart.mountAsync(configure, providers);
    await Wait.until(() => expect(part.nameField.value).not.toBe(""));
    return part;
  }

  public static async createUnnamedAsync(providers: readonly Provider[]): Promise<FirstTeammatePart> {
    const part = await FirstTeammatePart.mountAsync(() => undefined, providers);
    await Wait.until(() => expect(part.text(".nol-teamrun-first-teammate-title")).toBe(Resources.firstTeammateStepTitle));
    return part;
  }

  private static async mountAsync(configure: (context: FakeWindowPartContext) => void, providers: readonly Provider[]): Promise<FirstTeammatePart> {
    const context = SampleData.createContext()
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.TeammateCreate, t => {
        const params = TeammateCreateParams.fromJson(t);
        return new Teammate("t1", params.name, null, params.providerId, Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp).toJson();
      });
    SampleData.keepCreatedEmpty(context, () => new Chat("c7", null, "New chat", SampleData.timestamp, SampleData.timestamp));
    configure(context);
    const terminals = new FakeEmbeddedTerminals();
    TestBed.configureTestingModule({ providers: [{ provide: ProviderTerminalComponent.opener, useValue: terminals }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.enabledProviders().length]).toEqual([true, providers.filter(t => t.enabled).length]));
    const fixture = TestBed.createComponent(FirstTeammateComponent);
    fixture.componentRef.setInput("store", store);
    fixture.componentRef.setInput("context", context);
    fixture.autoDetectChanges();
    return new FirstTeammatePart(context, terminals, fixture);
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public button(selector: string): HTMLButtonElement {
    return PartReads.buttonOf(this.one(selector));
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public chosenProvider(root: ParentNode = this.root): string | undefined {
    return PartReads.text(root, "nol-select.nol-teamrun-provider .nol-select-value");
  }

  public async chooseProviderAsync(label: string): Promise<string[]> {
    const offered = await SelectChoice.chooseAsync(this.providerButton, label);
    await Wait.until(() => expect(this.chosenProvider()).toBe(label));
    return offered;
  }

  public holdCreation(): DeferredResponse {
    const creation = new DeferredResponse();
    this.context.answer(MethodName.TeammateCreate, () => creation.promise);
    return creation;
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
