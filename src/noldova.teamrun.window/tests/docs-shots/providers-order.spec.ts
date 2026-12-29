/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AccountOrder, AuthStatus, MethodName, PlanUsage, PlanUsageParams, PlanWindow, PlanWindowName, Provider, ProviderIdentity, ProviderIdParams
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ProvidersViewComponent } from "../../src/app/components/providers-view/providers-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";

describe("the docs shot of one order for a provider's accounts", () => {
  const at = Date.parse(SampleData.timestamp);
  const time = (hours: number): string => new Date(at + hours * 3_600_000).toISOString();
  const providers = [["p1", "Work", "work@example.com"], ["p2", "Personal", "ann@example.com"], ["p3", "Studio", "studio@example.com"]]
    .map(([id, label, email]) => new Provider(String(id), "claude", String(label), `/profiles/${id}`, AuthStatus.LoggedIn, new ProviderIdentity(email, "max"), "1.0",
      SampleData.timestamp, null, SampleData.timestamp));
  const windows = new Map([["p1", [34, 71, 3, 96]], ["p2", [0, 18, 5, 48]], ["p3", [100, 54, 4, 120]]]);
  let context: ReturnType<typeof SampleData.createContext>;

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows three accounts in one order, in light and dark", async () => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [{ ...SampleData.claude.toJson(), reportsLimits: true }])
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.ProviderToolList, () => [])
      .answer(MethodName.AccountOrderList, () => [new AccountOrder("claude", true, ["p1", "p2", "p3"], [], true, "p1").toJson()])
      .answer(MethodName.PlanUsageRead, t => {
        const id = String(PlanUsageParams.fromJson(t).providerId);
        const [five = 0, week = 0, hours = 0, later = 0] = windows.get(id) ?? [];
        return new PlanUsage("claude", id, [new PlanWindow(PlanWindowName.FiveHour, five, time(hours)), new PlanWindow(PlanWindowName.Weekly, week, time(later))],
          SampleData.timestamp, null, five === 100, five === 100 ? time(hours) : null).toJson();
      })
      .answer(MethodName.ProviderCheck, t => Required.of(providers.find(u => u.id === ProviderIdParams.fromJson(t).providerId)).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: new FakeClock(at) }] });
    const fixture = TestBed.createComponent(ProvidersViewComponent);
    const element = fixture.nativeElement as HTMLElement;
    element.style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element.querySelectorAll(".nol-teamrun-limit")).toHaveLength(6));

    await DocsShot.takeAsync("providers-order", Required.of(element.querySelector<HTMLElement>(".nol-teamrun-your-providers")));
  });
});
