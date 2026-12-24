/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ApiKey, ApiKeyVendor, AuthStatus, MethodName, Provider } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ProvidersViewComponent } from "../../src/app/components/providers-view/providers-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { Resources } from "../../src/resources";

describe("the providers page's Codex key docs shot", () => {
  const provider = new Provider("p1", "codex", "Desk", "/profiles/p1", AuthStatus.Unknown, null, null, null, null, SampleData.timestamp).withApiKey("k1")
    .withCheck(AuthStatus.LoggedIn, null, "0.170.0 (Codex)", SampleData.timestamp, null);
  const key = new ApiKey("k1", ApiKeyVendor.OpenAI, "Team", SampleData.timestamp, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ProvidersViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()])
      .answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderToolList, () => [])
      .answer(MethodName.ApiKeyList, () => [key.toJson()])
      .answer(MethodName.ProviderCheck, () => provider.toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context },
        { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp)) }]
    });
    fixture = TestBed.createComponent(ProvidersViewComponent);
    element().style.width = "640px";
    element().style.zoom = "2";
    element().style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a Codex row that runs on an API key, with no plan usage, in light and dark", async () => {
    const lines = (): string[] => [...element().querySelectorAll<HTMLElement>(".nol-teamrun-api-key-in-use")].map(t => t.textContent.trim());
    await Wait.until(() => expect(lines()).toEqual([Resources.formatProviderApiKeyInUse("Team")]));
    const part = element().querySelector<HTMLElement>(".nol-teamrun-your-providers");
    expect(part).not.toBeNull();
    if (!Object.isNull(part))
      await DocsShot.takeAsync("providers-codex-key", part);
  });
});
