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
import { Resources } from "../../src/resources";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { SelectChoice } from "./select-choice.fixture";
import { Wait } from "./wait.fixture";

@Component({
  selector: "nol-test-sustain-settings",
  imports: [SustainSettingsComponent],
  template: `
    <div style="inline-size: 50rem">
      <nol-teamrun-sustain-settings [store]="store" [providerId]="providerId()" [model]="model()" [effort]="effort()" [disabled]="disabled()" [refusal]="refusal()" [worksOn]="worksOn()"
        [(sustain)]="sustain" [(fallbacks)]="fallbacks" [(origins)]="origins" [(resetsSoonestFirst)]="soonest">
        <span class="nol-test-projected">Extra</span></nol-teamrun-sustain-settings>
    </div>
  `
})
export class SustainSettingsHost {
  public static readonly storeToken: InjectionToken<ChatStoreService> = new InjectionToken<ChatStoreService>("SustainSettingsHost.store");
  public readonly store: ChatStoreService = inject(SustainSettingsHost.storeToken);
  public readonly providerId: WritableSignal<string> = signal("a1");
  public readonly model: WritableSignal<string | null> = signal(null);
  public readonly effort: WritableSignal<string | null> = signal(null);
  public readonly worksOn: WritableSignal<TeammateFallback | null> = signal(null);
  public readonly disabled: WritableSignal<boolean> = signal(false);
  public readonly refusal: WritableSignal<string | null> = signal(null);
  public readonly sustain: WritableSignal<boolean> = signal(false);
  public readonly fallbacks: WritableSignal<readonly TeammateFallback[]> = signal([]);
  public readonly origins: WritableSignal<ReadonlyMap<TeammateFallback, TeammateFallback>> = signal(new Map<TeammateFallback, TeammateFallback>());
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
    return PartReads.inputOf(this.one("nol-switch.nol-teamrun-sustain-switch [role=switch]"));
  }

  public get rows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>("tbody tr")];
  }

  public get soonestBox(): HTMLInputElement {
    return PartReads.inputOf(this.one("nol-checkbox.nol-teamrun-resets-soonest .nol-checkbox-box"));
  }

  public get add(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-add-fallback"));
  }

  public static reporting(kind: ProviderKind, sessionsChecked: boolean = true, carriesSessions: boolean = true, defaultModelName: string | null = null): ProviderKind {
    return new ProviderKind(kind.id, kind.displayName, true, false, defaultModelName, kind.profile, false, null, false, null, false, null, null, false, false, undefined, null,
      false, true, carriesSessions, sessionsChecked);
  }

  public static async createAsync(sessionsChecked: boolean = true, setUp?: (context: FakeWindowPartContext) => void): Promise<SustainSettingsPart> {
    const context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [SustainSettingsPart.reporting(SampleData.codex, sessionsChecked).toJson(),
        SustainSettingsPart.reporting(SampleData.claude, sessionsChecked).toJson(),
        new ProviderKind("grok", "Grok CLI", true).toJson()])
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
        new Provider("a5", "claude", "Personal", "D:\\profiles\\personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
        new Provider("g1", "grok", "Space", "D:\\profiles\\grok", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
        new Provider("s1", "claude", "Ollama", "D:\\profiles\\ollama", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp)
          .withServerAddress("http://127.0.0.1:11434").toJson()]);
    setUp?.(context);
    TestBed.configureTestingModule({ providers: [{ provide: SustainSettingsHost.storeToken, useFactory: () => ChatStoreService.of(context) }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.providers().length > 0, store.kinds().length > 0]).toEqual([true, true, true]));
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

  public modelsRead(row: number): boolean {
    const shown = PartReads.text(PartReads.elementOf(this.rows[row]), ".nol-teamrun-fallback-model .nol-select-value") ?? Resources.providerDefaultModel;
    return shown !== Resources.providerDefaultModel && !shown.endsWith(Resources.formatUnlisted(String.empty));
  }

  public heldControls(): boolean[] {
    const marked = [...this.root.querySelectorAll<HTMLElement>("nol-switch [role=switch], nol-checkbox .nol-checkbox-box, nol-select .nol-select-button")];
    const buttons = [this.add, this.button(1, ".nol-teamrun-fallback-down"), this.button(2, ".nol-teamrun-fallback-up"), this.button(1, ".nol-teamrun-fallback-remove"),
      this.button(2, ".nol-teamrun-fallback-remove")];
    return [...buttons.map(t => t.disabled), ...marked.map(t => t.getAttribute("aria-disabled") === "true")];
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

  public async chooseAsync(row: number, selector: string, label: string): Promise<void> {
    await Wait.until(() => expect(this.modelsRead(row)).toBe(true));
    await SelectChoice.chooseAsync(this.choice(row, selector), label);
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
