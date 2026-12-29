/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AbilityCell, AuthStatus, MethodName, Provider, ProviderAbility, ProviderEnabledParams, ProviderKind, ProviderProfile } from "@noldova/teamrun.protocol";

import { ProviderMenuComponent } from "../../src/app/components/provider-menu/provider-menu.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { FakeTerminalLauncher } from "./fake-terminal-launcher.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { ProviderStepPart } from "./provider-step-part.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderMenuPart {
  public static readonly signsOut: ProviderKind = new ProviderKind("grok", "Grok", true, true, null, null, true);
  public static readonly confirmsAtPrompt: ProviderKind = new ProviderKind("devin", "Devin", true, true, null, null, false, null, false, null, false, null, null, false,
    true);
  public static readonly refusesSignOut: ProviderKind = new ProviderKind("pi", "Pi", true, true, null, null, false, null, false, null, false, null,
    SampleData.abilities({ [ProviderAbility.SignOut]: AbilityCell.notBuilt("TeamRun doesn't support this for it yet") }));
  public static readonly signsOutInTerminal: ProviderKind = new ProviderKind("copilot", "GitHub Copilot", true, false, null,
    new ProviderProfile("COPILOT_HOME", "copilot login", null, "copilot"), false, "/logout");
  private static readonly MENU: string = ".cdk-overlay-container nol-menu";
  public readonly context: FakeWindowPartContext;
  public readonly terminals: FakeTerminalLauncher;
  public readonly reports: string[] = [];
  public readonly removals: string[] = [];
  public readonly fixture: ComponentFixture<ProviderMenuComponent>;

  private constructor(context: FakeWindowPartContext, terminals: FakeTerminalLauncher, store: ChatStoreService, provider: Provider) {
    this.context = context;
    this.terminals = terminals;
    this.fixture = TestBed.createComponent(ProviderMenuComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("provider", provider);
    this.fixture.componentRef.setInput("context", context);
    this.fixture.componentRef.setInput("report", (message: string) => this.reports.push(message));
    this.fixture.componentRef.setInput("setEnabled", (changed: Provider, enabled: boolean) =>
      void store.setProviderEnabled(changed.id, enabled, message => this.reports.push(message)));
    this.fixture.componentRef.setInput("askRemove", (removed: Provider) => this.removals.push(removed.id));
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get trigger(): HTMLButtonElement {
    return PartReads.buttonOf(PartReads.one(this.root, ".nol-teamrun-row-menu"));
  }

  public get store(): ChatStoreService {
    return this.fixture.componentInstance.store();
  }

  public get menu(): HTMLElement | null {
    return document.querySelector<HTMLElement>(ProviderMenuPart.MENU);
  }

  public static async createAsync(provider: Provider, kinds: readonly ProviderKind[] = [ProviderStepPart.grok]): Promise<ProviderMenuPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), ...kinds.map(t => t.toJson())])
      .answer(MethodName.ProviderSetEnabled, t => provider.withEnabled(ProviderEnabledParams.fromJson(t).enabled).toJson())
      .answer(MethodName.ProviderSignIn, () => provider.withCheck(AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null).toJson())
      .answer(MethodName.ProviderSignOut, () => provider.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson())
      .answer(MethodName.ProviderCheck, () => provider.toJson());
    const terminals = new FakeTerminalLauncher();
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect([store.loaded(), store.providers().length, store.kinds().length]).toEqual([true, 1, kinds.length + 1]));
    const part = new ProviderMenuPart(context, terminals, store, provider);
    await part.fixture.whenStable();
    return part;
  }

  public static withoutServer(status: AuthStatus): Provider {
    return new Provider("a1", "grok", "Desk", "D:\\profiles\\grok", status, null, "1.0", SampleData.timestamp, null, SampleData.timestamp, true, false, null);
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

  public async disabledLabelsAsync(): Promise<string[]> {
    const menu = await this.openAsync();
    const labels = [...menu.querySelectorAll("button[nol-menu-item]")].filter(t => t.getAttribute("aria-disabled") === "true")
      .map(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() ?? "");
    await this.closeAsync();
    return labels;
  }

  public async chooseAsync(selector: string): Promise<void> {
    PartReads.one(await this.openAsync(), selector).click();
    await Wait.until(() => expect(this.menu).toBeNull());
  }

  public async showAsync(provider: Provider): Promise<void> {
    this.fixture.componentRef.setInput("provider", provider);
    await this.fixture.whenStable();
  }

  public async answerAsync(selector: string): Promise<void> {
    await Wait.until(() => expect(document.querySelector(selector)).not.toBeNull());
    PartReads.one(document, selector).click();
    await Wait.until(() => expect(document.querySelector(".nol-dialog-title")).toBeNull());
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
