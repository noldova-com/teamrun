/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AuthStatus, EventName, MethodName, PlanUsage, PlanWindow, PlanWindowName, Provider, ProviderIdentity, UsageReset, UsageResets } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ProvidersViewComponent } from "../../src/app/components/providers-view/providers-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";

describe("the providers page's full reset docs shots", () => {
  const provider = new Provider("p1", "codex", "Desk", "/profiles/p1", AuthStatus.Unknown, null, null, null, null, SampleData.timestamp)
    .withCheck(AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "pro"), "0.170.0 (Codex)", SampleData.timestamp, null);
  const at = Date.parse(SampleData.timestamp);
  const hour = 3_600_000;
  const usage = new PlanUsage("codex", "p1", [new PlanWindow(PlanWindowName.FiveHour, 100, new Date(at + 3 * hour).toISOString()),
    new PlanWindow(PlanWindowName.Weekly, 62, new Date(at + 90 * hour).toISOString())], SampleData.timestamp, null, true, new Date(at + 3 * hour).toISOString(), null,
  new UsageResets(1, [new UsageReset("r1", new Date(at + 72 * hour).toISOString())]));
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ProvidersViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()])
      .answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderToolList, () => [])
      .answer(MethodName.PlanUsageRead, () => usage.toJson())
      .answer(MethodName.ProviderCheck, () => provider.toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context },
        { provide: ClockService, useValue: new FakeClock(at) }]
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

  it("shows a Codex row with a full reset, and the row as it asks before it uses the reset, in light and dark", async () => {
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-use-reset")).toHaveLength(1));
    const part = element().querySelector<HTMLElement>(".nol-teamrun-your-providers");
    expect(part).not.toBeNull();
    if (Object.isNull(part))
      return;
    await DocsShot.takeAsync("providers-full-reset", part);
    element().querySelector<HTMLButtonElement>(".nol-teamrun-use-reset")?.click();
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-confirm-reset")).toHaveLength(1));
    await DocsShot.takeAsync("providers-full-reset-asked", part);
  });

  it("shows a Codex row with two kinds of resets to choose from, in light and dark", async () => {
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-use-reset")).toHaveLength(1));
    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "p1", usage.windows, new Date(at + 1).toISOString(), null, true, usage.usedUpUntil, null,
      new UsageResets(2, [new UsageReset("r1", new Date(at + 72 * hour).toISOString(), "5-hour reset", "Resets your 5-hour limit."),
        new UsageReset("r2", new Date(at + 240 * hour).toISOString(), "Full reset", "Resets your 5-hour and weekly limits.")])).toJson());
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-resets-toggle")).toHaveLength(1));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-resets-toggle")?.click();
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-use-reset")).toHaveLength(2));
    const part = element().querySelector<HTMLElement>(".nol-teamrun-your-providers");
    expect(part).not.toBeNull();
    if (!Object.isNull(part))
      await DocsShot.takeAsync("providers-two-resets", part);
  });
});
