/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AuthStatus, DiscoveredProfile, MethodName, PlanUsage, PlanUsageParams, PlanWindow, PlanWindowName, Provider, ProviderIdentity, ProviderIdParams, ProviderKind,
  ProviderKindInstallation, ProviderKindInstallState, ProviderProfile, ProviderProfileDiscovery, ProviderTool
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ProvidersViewComponent } from "../../src/app/components/providers-view/providers-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";

describe("the providers page's docs shot", () => {
  const at = Date.parse(SampleData.timestamp);
  const hour = 3_600_000;
  const time = (hours: number): string => new Date(at + hours * hour).toISOString();
  const kinds = [SampleData.codex, new ProviderKind("claude", "Claude Code", true, false, null, new ProviderProfile("CLAUDE_CONFIG_DIR", "claude auth login")),
    new ProviderKind("copilot", "GitHub Copilot", true, false), new ProviderKind("grok", "Grok", true, true),
    new ProviderKind("antigravity", "Antigravity", true, true), new ProviderKind("local", "Local models", true, false)];
  const provider = (id: string, kind: string, label: string, status: AuthStatus, identity: ProviderIdentity | null, hours: number, enabled: boolean = true): Provider =>
    new Provider(id, kind, label, `/profiles/${id}`, status, identity, "1.0", time(-21), null, time(-1000 + hours), enabled);
  const providers = [
    provider("c1", "claude", "Work", AuthStatus.LoggedIn, new ProviderIdentity("work@example.com", "max"), 1),
    provider("c2", "claude", "Personal", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "pro"), 2),
    provider("c3", "claude", "Agency", AuthStatus.Expired, new ProviderIdentity("agency@example.com", "max"), 3),
    provider("c4", "claude", "Old laptop", AuthStatus.LoggedIn, new ProviderIdentity("old@example.com", "pro"), 4, false),
    provider("x1", "codex", "Desk", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "plus"), 5),
    provider("x2", "codex", "Client", AuthStatus.LoggedIn, new ProviderIdentity("client@example.com", "pro"), 6, false),
    provider("p1", "copilot", "Personal", AuthStatus.LoggedIn, new ProviderIdentity(undefined, "pro", undefined, "user", "ann"), 7),
    provider("a1", "antigravity", "Studio", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "ultra"), 8),
    provider("g1", "grok", "Home", AuthStatus.LoggedOut, null, 9, false)];
  const used = new Map<string, readonly [number, number]>([["c1", [34, 81]], ["c2", [12, 40]], ["x1", [58, 93]], ["a1", [5, 22]]]);
  const installed = (kind: string, version: string, updatedVersion: string | null = null): ProviderKindInstallation =>
    new ProviderKindInstallation(kind, ProviderKindInstallState.Installed, null, 0, 0, version, null, true, null, null, null, false, updatedVersion,
      updatedVersion === null ? null : time(-40));
  let context: ReturnType<typeof SampleData.createContext>;
  let fixture: ComponentFixture<ProvidersViewComponent>;
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => kinds.map(t => ({ ...t.toJson(), reportsLimits: t.id === "claude" })))
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("copilot", true, "1.0.21", null, null, "update with brew upgrade copilot-cli"),
        new ProviderTool("grok", true, "0.4", null, null, "newer versions come with TeamRun's updates")].map(t => t.toJson()))
      .answer(MethodName.ProviderKindInstallationList, () => [installed("claude", "2.1.358", "2.1.358"), installed("codex", "0.170.0"), installed("copilot", "1.0.21"),
        installed("antigravity", "1.4.2")].map(t => t.toJson()))
      .answer(MethodName.ProviderProfileDiscover, () => new ProviderProfileDiscovery([new DiscoveredProfile("codex", "/profiles/lab", "codex-lab", false, AuthStatus.LoggedIn,
        new ProviderIdentity("lab@example.com", "plus"))]).toJson())
      .answer(MethodName.PlanUsageRead, t => {
        const id = PlanUsageParams.fromJson(t).providerId ?? "";
        const [five, week] = used.get(id) ?? [0, 0];
        return used.has(id) ? new PlanUsage(providers.find(u => u.id === id)?.kind ?? "", id, [new PlanWindow(PlanWindowName.FiveHour, five, time(3)),
          new PlanWindow(PlanWindowName.Weekly, week, time(90))], SampleData.timestamp).toJson() : null;
      })
      .answer(MethodName.ProviderCheck, t => providers.find(u => u.id === ProviderIdParams.fromJson(t).providerId)?.toJson() ?? null);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: new FakeClock(at) }] });
    fixture = TestBed.createComponent(ProvidersViewComponent);
    element().style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the enabled providers and the opened Disabled part below them, in light and dark", async () => {
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-limit").length).toBeGreaterThanOrEqual(8));
    element().querySelector<HTMLElement>(".nol-teamrun-disabled-header button")?.click();
    await Wait.until(() => expect(element().querySelector<HTMLElement>(".nol-teamrun-lower-part")?.hidden).toBe(false));
    const part = element().querySelector<HTMLElement>(".nol-teamrun-your-providers");
    expect(part).not.toBeNull();
    if (!Object.isNull(part))
      await DocsShot.takeAsync("providers-list", part);
  });
});
