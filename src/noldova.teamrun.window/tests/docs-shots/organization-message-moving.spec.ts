/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Department,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  OrganizationParent,
  Teammate,
  TeammatePlacement
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { FlowLine } from "../fixtures/flow-line.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { OrganizationViewComponent } from "../../src/app/components/organization-view/organization-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { OrganizationFlowService } from "../../src/app/services/organization-flow.service";
import { OrganizationLayoutService } from "../../src/app/services/organization-layout.service";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../src/app/services/teammate-status-store.service";

describe("the organization page's docs shot of a message on its way to two teammates", () => {
  const at = SampleData.timestamp;
  const team = [["builder", "Builder"], ["tester", "Tester"]].map(([id = "", name = ""]) => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t"));
  const organization = SampleData.organizationOf([new Department("app", "App", "department", OrganizationParent.person, "builder", 0, "c", "u")],
    team.map((t, index) => new TeammatePlacement(t.id, OrganizationParent.department("app"), index)));
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const one = (selector: string): HTMLElement => PartReads.one(element(), selector);

  beforeEach(async () => {
    await page.viewport(1600, 1300);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await document.fonts.ready;
    context = SampleData.createContext()
      .answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.OrganizationLayoutSave, () => null);
    new TeammateFixture(context).teammates.splice(0, Infinity, ...team);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: WindowPartTokens.activeDocument, useValue: signal(true).asReadonly() },
      { provide: ClockService, useValue: new FakeClock(Date.parse(at)) }] });
    fixture = TestBed.createComponent(OrganizationViewComponent);
    element().style.width = "50rem";
    element().style.height = "38rem";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    TeammateStatusStoreService.release(context);
    OrganizationFlowService.release(context);
    OrganizationLayoutService.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the dots along the lines from you to both teammates while they are asked, in light and dark", async () => {
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-organization-card").length).toBe(2));
    one(".chart .nol-canvas-fit").click();
    const asked = new Message("q1", "c9", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, at, null, at);
    const replies = team.map((t, index) => new Message(`r${index}`, "c9", index + 1, MessageAuthor.Provider, "q1", MessageStatus.Pending, [],
      SampleData.provenance, at, null, null, [], t.id, t.name));
    for (const message of [asked, ...replies])
      context.emit(EventName.MessageUpdated, message.toJson());

    await Wait.until(() => expect(FlowLine.stagesOf(one(".nol-teamrun-flow-overlay"))).toEqual(["writing", "writing"]));
    await DocsShot.takeAsync("organization-message-moving", one(".chart .tree"));
  });
});
