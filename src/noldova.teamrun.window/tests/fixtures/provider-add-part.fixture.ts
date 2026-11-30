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
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderAddPart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<ProviderAddComponent>;
  public closed: number = 0;

  private constructor(context: FakeWindowPartContext, store: ChatStoreService, folder: string | null) {
    this.context = context;
    this.fixture = TestBed.createComponent(ProviderAddComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("chooseFolder", () => Promise.resolve(folder));
    this.fixture.componentInstance.closed.subscribe(() => this.closed++);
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

  public get save(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-add-save"));
  }

  public get pressed(): string[] {
    return [...this.root.querySelectorAll(".nol-teamrun-kind-card[aria-pressed='true'] .nol-teamrun-kind-card-name")].map(t => t.textContent?.trim() ?? "");
  }

  public static async createAsync(folder: string | null = null, configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<ProviderAddPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderCreate, t => {
      const params = ProviderCreateParams.fromJson(t);
      return new Provider("a9", params.kind, params.label, params.profileDir ?? "D:\\profiles\\new", AuthStatus.Unknown, null, null, null, null,
        SampleData.timestamp).toJson();
    });
    configure(context);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.kinds().length]).toEqual([true, 2]));
    const part = new ProviderAddPart(context, store, folder);
    await Wait.until(() => expect(part.nameField.value).not.toBe(""));
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public card(name: string): HTMLButtonElement {
    const found = [...this.root.querySelectorAll(".nol-teamrun-kind-card")].find(t => t.querySelector(".nol-teamrun-kind-card-name")?.textContent?.trim() === name);
    return PartReads.buttonOf(found);
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
