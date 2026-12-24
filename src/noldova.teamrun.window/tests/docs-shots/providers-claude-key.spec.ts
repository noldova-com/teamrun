/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ApiKey, ApiKeyVendor, AuthStatus, MethodName, Provider, ProviderIdParams, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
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

describe("the providers page's Claude Code key docs shot", () => {
  const checked = (id: string, label: string, version: string, key: string): Provider =>
    new Provider(id, "claude", label, `/profiles/${id}`, AuthStatus.Unknown, null, null, null, null, SampleData.timestamp).withApiKey(key)
      .withCheck(AuthStatus.LoggedIn, null, version, SampleData.timestamp, null);
  const providers = [checked("p1", "Desk", `${ProtocolResources.claudeKeyDescriptorVersion} (Claude Code)`, "k1"),
    checked("p2", "Home", "2.1.200 (Claude Code)", "k2")];
  const keys = [new ApiKey("k1", ApiKeyVendor.Anthropic, "Team", SampleData.timestamp, SampleData.timestamp),
    new ApiKey("k2", ApiKeyVendor.Anthropic, "Personal", SampleData.timestamp, SampleData.timestamp)];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ProvidersViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [SampleData.claude.toJson()])
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.ProviderToolList, () => [])
      .answer(MethodName.ApiKeyList, () => keys.map(t => t.toJson()))
      .answer(MethodName.ProviderCheck, t => providers.find(u => u.id === ProviderIdParams.fromJson(t).providerId)?.toJson() ?? null);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context },
        { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp)) }]
    });
    fixture = TestBed.createComponent(ProvidersViewComponent);
    element().style.width = "640px";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a row that hands Claude Code its key as it starts and one that goes through the key helper, in light and dark", async () => {
    const helper = navigator.platform.startsWith(Resources.windowsPlatformPrefix);
    const lines = (): string[] => [...element().querySelectorAll<HTMLElement>(".nol-teamrun-api-key-in-use")].map(t => t.textContent.trim());
    await Wait.until(() => expect(lines()).toEqual([Resources.formatProviderApiKeyInUse("Team", helper),
      Resources.formatProviderApiKeyInUse("Personal", true, !helper)]));
    const part = element().querySelector<HTMLElement>(".nol-teamrun-your-providers");
    expect(part).not.toBeNull();
    element().style.backgroundColor = "var(--nol-panel)";
    if (!Object.isNull(part))
      await DocsShot.takeAsync("providers-claude-key", part);
  });
});
