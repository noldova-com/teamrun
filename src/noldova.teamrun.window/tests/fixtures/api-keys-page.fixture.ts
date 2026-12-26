/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { type JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  ApiKey,
  ApiKeyCreateParams,
  ApiKeyIdParams,
  ApiKeyRenameParams,
  ApiKeyVendor,
  MethodName,
  type Provider,
  ProviderKind
} from "@noldova/teamrun.protocol";
import { SelectComponent } from "@noldova/ui.components.angular";

import { ApiKeysPageComponent } from "../../src/app/components/api-keys-page/api-keys-page.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ApiKeysPage {
  public static readonly reading: string = "Reading the API keys…";
  public static readonly created: string = "2026-12-09T12:00:00.000Z";
  public readonly context: FakeWindowPartContext;
  public readonly clock: FakeClock = new FakeClock(0);
  public keys: readonly ApiKey[];
  public unreadable: boolean = false;
  private host: ComponentFixture<ApiKeysPageComponent> | null = null;

  public constructor(keys: readonly ApiKey[], providers: readonly Provider[],
    kinds: readonly ProviderKind[] = [ApiKeysPage.keyed(SampleData.claude, [ApiKeyVendor.Anthropic]),
      ApiKeysPage.keyed(SampleData.codex, [ApiKeyVendor.OpenAI])]) {
    this.keys = keys;
    this.context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => kinds.map(t => t.toJson()))
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.ApiKeyList, () => this.list())
      .answer(MethodName.ApiKeyCreate, t => this.create(t))
      .answer(MethodName.ApiKeyRename, t => this.rename(t))
      .answer(MethodName.ApiKeyRemove, t => this.remove(t));
  }

  public static keyed(kind: ProviderKind, vendors: readonly ApiKeyVendor[]): ProviderKind {
    return ProviderKind.fromJson({ ...kind.toJson(), apiKeyVendors: [...vendors] });
  }

  public async openAsync(): Promise<void> {
    await ChatStoreService.of(this.context).initialize();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: this.context },
      { provide: ClockService, useValue: this.clock }] });
    const host = TestBed.createComponent(ApiKeysPageComponent);
    this.host = host;
    host.autoDetectChanges();
    await host.whenStable();
    await Wait.until(() => expect(this.texts(".nol-teamrun-no-api-keys")).not.toEqual([ApiKeysPage.reading]));
  }

  public element(): HTMLElement {
    return PartReads.elementOf(Required.of(this.host).nativeElement);
  }

  public one<T extends HTMLElement>(selector: string, root: ParentNode = this.element()): T {
    return Required.of(root.querySelector<T>(selector));
  }

  public field(selector: string, root: ParentNode = this.element()): HTMLInputElement {
    return this.one<HTMLInputElement>(`input${selector}`, root);
  }

  public texts(selector: string): string[] {
    return [...this.element().querySelectorAll(selector)].map(t => Required.of(t.textContent).trim().replace(/\s+/gu, " "));
  }

  public vendors(): SelectComponent {
    return Required.of(this.host).debugElement.query(By.css("nol-select.nol-teamrun-api-key-vendor")).injector.get(SelectComponent);
  }

  public typeElsewhere(selector: string): void {
    Required.of(this.host).debugElement.query(By.css(selector)).triggerEventHandler("input", { target: document.createElement("div") });
  }

  public async renameAsync(id: string, label: string): Promise<void> {
    await userEvent.click(this.one(".nol-teamrun-api-key-rename-start", this.row(id)));
    await userEvent.clear(this.field(".nol-teamrun-api-key-new-name", this.row(id)));
    if (label.length > 0)
      await userEvent.type(this.field(".nol-teamrun-api-key-new-name", this.row(id)), label);
    await userEvent.click(this.one(".nol-teamrun-api-key-save", this.row(id)));
  }

  public row(id: string): HTMLElement {
    return this.one(`.nol-teamrun-api-key[data-api-key="${id}"]`);
  }

  public sent(): string {
    return JSON.stringify(this.context.requests.map(t => t.parameters));
  }

  public close(): void {
    Required.of(this.host).destroy();
  }

  public async settleAsync(): Promise<void> {
    await Required.of(this.host).whenStable();
  }

  public async addAsync(label: string, value: string): Promise<void> {
    await userEvent.type(this.field(".nol-teamrun-api-key-label"), label);
    await userEvent.type(this.field(".nol-teamrun-api-key-value"), value);
    await userEvent.keyboard("{Enter}");
  }

  private list(): JsonValue {
    if (this.unreadable)
      throw new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting.");
    return this.keys.map(t => t.toJson());
  }

  private create(parameters: JsonValue): JsonValue {
    const params = ApiKeyCreateParams.fromJson(parameters);
    const created = new ApiKey("k3", params.vendor, params.label, ApiKeysPage.created, ApiKeysPage.created);
    this.keys = [...this.keys, created];
    return created.toJson();
  }

  private rename(parameters: JsonValue): JsonValue {
    const params = ApiKeyRenameParams.fromJson(parameters);
    const renamed = new ApiKey(params.apiKeyId, ApiKeyVendor.Anthropic, params.label, ApiKeysPage.created, ApiKeysPage.created);
    this.keys = this.keys.map(t => t.id === renamed.id ? renamed : t);
    return renamed.toJson();
  }

  private remove(parameters: JsonValue): JsonValue {
    const id = ApiKeyIdParams.fromJson(parameters).apiKeyId;
    this.keys = this.keys.filter(t => t.id !== id);
    return null;
  }
}
