/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { MethodName, Provider, ProviderEnabledParams } from "@noldova/teamrun.protocol";

import { ProviderMenuComponent } from "../../src/app/components/provider-menu/provider-menu.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { ProviderStepPart } from "./provider-step-part.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderMenuPart {
  private static readonly MENU: string = ".cdk-overlay-container nol-menu";
  public readonly context: FakeWindowPartContext;
  public readonly reports: string[] = [];
  public readonly removals: string[] = [];
  public readonly fixture: ComponentFixture<ProviderMenuComponent>;

  private constructor(context: FakeWindowPartContext, store: ChatStoreService, provider: Provider) {
    this.context = context;
    this.fixture = TestBed.createComponent(ProviderMenuComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("provider", provider);
    this.fixture.componentRef.setInput("context", context);
    this.fixture.componentRef.setInput("report", (message: string) => this.reports.push(message));
    this.fixture.componentRef.setInput("askRemove", (removed: Provider) => this.removals.push(removed.id));
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get trigger(): HTMLButtonElement {
    return PartReads.buttonOf(PartReads.one(this.root, ".nol-teamrun-row-menu"));
  }

  public get menu(): HTMLElement | null {
    return document.querySelector<HTMLElement>(ProviderMenuPart.MENU);
  }

  public static async createAsync(provider: Provider): Promise<ProviderMenuPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), ProviderStepPart.grok.toJson()])
      .answer(MethodName.ProviderSetEnabled, t => provider.withEnabled(ProviderEnabledParams.fromJson(t).enabled).toJson());
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.providers().length]).toEqual([true, 1]));
    const part = new ProviderMenuPart(context, store, provider);
    await part.fixture.whenStable();
    return part;
  }

  public async openAsync(): Promise<HTMLElement> {
    this.trigger.click();
    await Wait.until(() => expect(this.menu).not.toBeNull());
    return PartReads.one(document, ProviderMenuPart.MENU);
  }

  public async labelsAsync(): Promise<string[]> {
    const labels = PartReads.texts(await this.openAsync(), "button[nol-menu-item] .nol-menu-item-label");
    await this.closeAsync();
    return labels;
  }

  public async chooseAsync(selector: string): Promise<void> {
    PartReads.one(await this.openAsync(), selector).click();
    await Wait.until(() => expect(this.menu).toBeNull());
  }

  public async closeAsync(): Promise<void> {
    if (!Object.isNull(this.menu))
      this.trigger.click();
    await Wait.until(() => expect(this.menu).toBeNull());
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
