/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, InjectionToken, type WritableSignal, inject, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { AuthStatus, MethodName, Provider, ProviderKind, type TeammateFallback } from "@noldova/teamrun.protocol";

import { SustainSettingsComponent } from "../../src/app/components/sustain-settings/sustain-settings.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

@Component({
  selector: "nol-test-sustain-settings",
  imports: [SustainSettingsComponent],
  template: `
    <div style="inline-size: 50rem">
      <nol-teamrun-sustain-settings [store]="store" [providerId]="providerId()" [model]="null" [effort]="null" [disabled]="disabled()" [refusal]="refusal()"
        [(sustain)]="sustain" [(fallbacks)]="fallbacks" [(resetsSoonestFirst)]="soonest" />
    </div>
  `
})
export class SustainSettingsHost {
  public static readonly storeToken: InjectionToken<ChatStoreService> = new InjectionToken<ChatStoreService>("SustainSettingsHost.store");
  public readonly store: ChatStoreService = inject(SustainSettingsHost.storeToken);
  public readonly providerId: WritableSignal<string> = signal("a1");
  public readonly disabled: WritableSignal<boolean> = signal(false);
  public readonly refusal: WritableSignal<string | null> = signal(null);
  public readonly sustain: WritableSignal<boolean> = signal(false);
  public readonly fallbacks: WritableSignal<readonly TeammateFallback[]> = signal([]);
  public readonly soonest: WritableSignal<boolean> = signal(true);
}

export class SustainSettingsPart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<SustainSettingsHost>;

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<SustainSettingsHost>) {
    this.context = context;
    this.fixture = fixture;
  }

  public get host(): SustainSettingsHost {
    return this.fixture.componentInstance;
  }

  public get root(): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), "nol-teamrun-sustain-settings");
  }

  public get switch(): HTMLInputElement {
    const found = this.one("nol-switch.nol-teamrun-sustain-switch [role=switch]");
    if (!(found instanceof HTMLInputElement))
      throw new Error("The sustain switch isn't an input.");
    return found;
  }

  public get rows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>("tbody tr")];
  }

  public get soonestBox(): HTMLInputElement {
    const found = this.one("nol-checkbox.nol-teamrun-resets-soonest .nol-checkbox-box");
    if (!(found instanceof HTMLInputElement))
      throw new Error("The Resets soonest first box isn't an input.");
    return found;
  }

  public get add(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-add-fallback"));
  }

  public static reporting(kind: ProviderKind, sessionsChecked: boolean = true): ProviderKind {
    return new ProviderKind(kind.id, kind.displayName, true, false, null, kind.profile, false, null, false, null, false, null, null, false, false, undefined, null, false,
      true, true, sessionsChecked);
  }

  public static async createAsync(sessionsChecked: boolean = true): Promise<SustainSettingsPart> {
    const context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [SustainSettingsPart.reporting(SampleData.codex, sessionsChecked).toJson(),
        SustainSettingsPart.reporting(SampleData.claude, sessionsChecked).toJson(),
        new ProviderKind("grok", "Grok CLI", true).toJson()])
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
        new Provider("a5", "claude", "Personal", "D:\\profiles\\personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
        new Provider("g1", "grok", "Space", "D:\\profiles\\grok", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson()]);
    TestBed.configureTestingModule({ providers: [{ provide: SustainSettingsHost.storeToken, useFactory: () => ChatStoreService.of(context) }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.providers().length, store.kinds().length]).toEqual([true, 3, 3]));
    const fixture = TestBed.createComponent(SustainSettingsHost);
    fixture.autoDetectChanges();
    const part = new SustainSettingsPart(context, fixture);
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-sustain")).not.toBeNull());
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public button(row: number, selector: string): HTMLButtonElement {
    return PartReads.buttonOf(this.rows[row]?.querySelector(selector));
  }

  public choice(row: number, selector: string): HTMLElement {
    return PartReads.elementOf(this.rows[row]?.querySelector(`${selector} .nol-select-button`));
  }

  public async turnOnAsync(): Promise<void> {
    this.host.sustain.set(true);
    await Wait.until(() => expect(this.rows).toHaveLength(this.host.fallbacks().length + 1));
  }

  public async addAsync(count: number): Promise<void> {
    await Wait.until(() => expect(this.add.disabled).toBe(false));
    this.add.click();
    await Wait.until(() => expect(this.rows).toHaveLength(count + 1));
  }

  public async openAsync(choice: HTMLElement): Promise<void> {
    await userEvent.click(choice);
    await Wait.until(() => expect(document.querySelector(".nol-select-option")).not.toBeNull());
  }

  public async closeAsync(choice: HTMLElement): Promise<void> {
    await userEvent.click(choice);
    await Wait.until(() => expect(document.querySelector(".nol-select-option")).toBeNull());
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
