/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, MethodName, Provider, ProviderCreateParams } from "@noldova/teamrun.protocol";

import { ProviderAddComponent } from "../../src/app/components/provider-add/provider-add.component";
import { ProviderTerminalComponent } from "../../src/app/components/provider-terminal/provider-terminal.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { FakeEmbeddedTerminals } from "./fake-embedded-terminals.fixture";
import { FakeTerminalLauncher } from "./fake-terminal-launcher.fixture";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderAddPart {
  public readonly context: FakeWindowPartContext;
  public readonly store: ChatStoreService;
  public readonly terminals: FakeTerminalLauncher;
  public readonly fixture: ComponentFixture<ProviderAddComponent>;
  public readonly chosenKinds: (string | null)[] = [];
  public closed: number = 0;
  public nextFolder: string | null;
  public folderChoice: Promise<string | null> = Promise.resolve(null);

  private constructor(context: FakeWindowPartContext, store: ChatStoreService, terminals: FakeTerminalLauncher, folder: string | null) {
    this.context = context;
    this.store = store;
    this.terminals = terminals;
    this.nextFolder = folder;
    this.fixture = TestBed.createComponent(ProviderAddComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("chooseFolder", () => {
      this.folderChoice = Promise.resolve(this.nextFolder);
      return this.folderChoice;
    });
    this.fixture.componentInstance.closed.subscribe(() => this.closed++);
    this.fixture.componentInstance.chosenKind.subscribe(t => this.chosenKinds.push(t));
    this.root.style.inlineSize = "40rem";
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get nameField(): HTMLInputElement {
    const found = this.one("input.nol-teamrun-add-name");
    if (!(found instanceof HTMLInputElement))
      throw new Error("The name field isn't an input.");
    return found;
  }

  public get addressField(): HTMLInputElement {
    const found = this.one("input.nol-teamrun-add-server-address");
    if (!(found instanceof HTMLInputElement))
      throw new Error("The server address field isn't an input.");
    return found;
  }

  public get save(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-add-save"));
  }

  public get pressed(): string[] {
    return [...this.root.querySelectorAll(".nol-teamrun-kind-card[aria-pressed='true'] .nol-teamrun-kind-card-name")].map(t => t.textContent?.trim() ?? "");
  }

  public get created(): (string | null)[][] {
    return this.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ProviderCreate)).map(t => ProviderCreateParams.fromJson(t.parameters))
      .map(t => [t.kind, t.label, t.profileDir]);
  }

  public static async createAsync(folder: string | null = null, configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<ProviderAddPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderCreate, t => {
      const params = ProviderCreateParams.fromJson(t);
      return new Provider("a9", params.kind, params.label, params.profileDir ?? "D:\\profiles\\new", AuthStatus.Unknown, null, null, null, null,
        SampleData.timestamp).toJson();
    }).answer(MethodName.ProviderToolList, () => []);
    configure(context);
    const terminals = new FakeTerminalLauncher();
    TestBed.configureTestingModule({ providers: [{ provide: ProviderTerminalComponent.opener, useValue: new FakeEmbeddedTerminals() }] });
    const store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect([store.loaded(), store.kinds().length > 0]).toEqual([true, true]));
    await store.refreshTools();
    const part = new ProviderAddPart(context, store, terminals, folder);
    await Wait.until(() => expect(part.nameField.value).not.toBe(""));
    return part;
  }

  public async reopenAsync(): Promise<ProviderAddPart> {
    this.fixture.destroy();
    const part = new ProviderAddPart(this.context, this.store, this.terminals, this.nextFolder);
    await Wait.until(() => expect(part.nameField.value).not.toBe(""));
    return part;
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

  public box(selector: string): DOMRect {
    return this.one(selector).getBoundingClientRect();
  }

  public card(name: string): HTMLButtonElement {
    const found = [...this.root.querySelectorAll(".nol-teamrun-kind-card")].find(t => t.querySelector(".nol-teamrun-kind-card-name")?.textContent?.trim() === name);
    return PartReads.buttonOf(found);
  }

  public rename(label: string): void {
    this.nameField.value = label;
    this.nameField.dispatchEvent(new Event("input"));
  }

  public typeAddress(text: string): void {
    this.addressField.value = text;
    this.addressField.dispatchEvent(new Event("input"));
  }

  public press(key: string, target: HTMLElement = this.nameField): void {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
