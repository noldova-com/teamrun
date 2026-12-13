/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { type ApiKey, MethodName, type Provider, type ProviderKind } from "@noldova/teamrun.protocol";
import { DialogTokens, SelectComponent } from "@noldova/ui.components.angular";

import { ProviderDialogComponent } from "../../src/app/components/provider-dialog/provider-dialog.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderDialogPage {
  public readonly context: FakeWindowPartContext;
  private host: ComponentFixture<ProviderDialogComponent> | null = null;

  public constructor(kinds: readonly ProviderKind[], keys: readonly ApiKey[]) {
    this.context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => kinds.map(t => t.toJson()))
      .answer(MethodName.ApiKeyList, () => keys.map(t => t.toJson()));
  }

  public async openAsync(provider: Provider): Promise<void> {
    TestBed.configureTestingModule({ providers: [{ provide: DialogTokens.titleId, useValue: "nol-teamrun-dialog-title" }] });
    const store = ChatStoreService.of(this.context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const host = TestBed.createComponent(ProviderDialogComponent);
    this.host = host;
    host.componentRef.setInput("store", store);
    host.componentRef.setInput("chooseFolder", () => Promise.resolve(null));
    host.componentRef.setInput("provider", provider);
    host.autoDetectChanges();
    await host.whenStable();
  }

  public element(): HTMLElement {
    return PartReads.elementOf(Required.of(this.host).nativeElement);
  }

  public keyChoice(): SelectComponent {
    return Required.of(this.host).debugElement.query(By.css("nol-select.nol-teamrun-provider-api-key")).injector.get(SelectComponent);
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
