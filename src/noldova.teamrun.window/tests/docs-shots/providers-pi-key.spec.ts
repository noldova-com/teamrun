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
import { ApiKey, ApiKeyVendor, AuthStatus, MethodName, Provider, ProviderKind } from "@noldova/teamrun.protocol";
import { DialogTokens, SelectComponent } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ProviderDialogComponent } from "../../src/app/components/provider-dialog/provider-dialog.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";

describe("the providers page's Pi key docs shot", () => {
  const pi = new ProviderKind("pi", "Pi", true, false, null, null, false, null, false, null, false, null, null, false, false,
    { resume: false, fork: false, ownMcpServersUnavailable: null }, null, false, false, true, false, [ApiKeyVendor.Anthropic, ApiKeyVendor.OpenAI]);
  const provider = new Provider("p1", "pi", "Pi", "/Users/Shared/pi-work", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
  const keys = [new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", SampleData.timestamp, SampleData.timestamp),
    new ApiKey("k2", ApiKeyVendor.OpenAI, "Personal", SampleData.timestamp, SampleData.timestamp)];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ProviderDialogComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [pi.toJson()])
      .answer(MethodName.ApiKeyList, () => keys.map(t => t.toJson()));
    TestBed.configureTestingModule({ providers: [{ provide: DialogTokens.titleId, useValue: "nol-teamrun-dialog-title" }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    fixture = TestBed.createComponent(ProviderDialogComponent);
    fixture.componentRef.setInput("store", store);
    fixture.componentRef.setInput("chooseFolder", () => Promise.resolve(null));
    fixture.componentRef.setInput("provider", provider);
    element().style.display = "block";
    element().style.width = "36rem";
    element().style.padding = "1rem";
    element().style.background = "Canvas";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows Pi's Edit provider dialog signing in with the Anthropic key Work, with the note about Pi's own sign-in, in light and dark", async () => {
    const select = fixture.debugElement.query(By.css("nol-select.nol-teamrun-provider-api-key")).injector.get(SelectComponent);
    await Wait.until(() => expect(select.options().length).toBe(3));
    select.valueChange.emit("k1");

    await Wait.until(() => expect(Required.of(element().querySelector(".nol-teamrun-provider-api-key .nol-select-button")).textContent)
      .toContain("The Anthropic API key Work"));
    const field = Required.of(element().querySelector<HTMLElement>("nol-select.nol-teamrun-provider-api-key")?.closest<HTMLElement>(".nol-teamrun-field"));
    for (let before = field.previousElementSibling; before instanceof HTMLElement; before = before.previousElementSibling)
      before.style.display = "none";
    await DocsShot.takeAsync("providers-pi-key", Required.of(element().querySelector<HTMLElement>("nol-dialog")));
  });
});
