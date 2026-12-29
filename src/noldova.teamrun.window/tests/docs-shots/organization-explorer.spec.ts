/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { page } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, Department, Message, MessageAuthor, MessageStatus, MethodName, NodeType, Organization, OrganizationChat, OrganizationParent, TeammatePlacement }
  from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ProjectsViewComponent } from "../../src/app/components/projects-view/projects-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ProjectsLayoutService } from "../../src/app/services/projects-layout.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { UnitMember } from "../fixtures/unit-member.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the organization page's docs shot of the Explorer's tree", () => {
  const at = SampleData.timestamp;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const types = [new NodeType("division", "Division", null, "purple", at, at), new NodeType("team", "Team", null, "blue", at, at)];
  const unitOf = (id: string, name: string, type: string, parent: string | null, order: number): Department =>
    new Department(id, name, type, OrganizationParent.departmentOrPerson(parent), null, order, at, at);
  const members = [new UnitMember("Planner", null), new UnitMember("Builder", "app"), new UnitMember("Tester", "app"), new UnitMember("Reviewer", "review"),
    new UnitMember("Writer", "docs"), new UnitMember("Helper", "help")];
  const organization = new Organization("trail", "Trail Notes", null, 0, at, at, types, [
    unitOf("product", "Product", "division", null, 0), unitOf("app", "App", "team", "product", 0), unitOf("review", "Review", "team", "product", 1),
    unitOf("support", "Support", "division", null, 1), unitOf("docs", "Docs", "team", "support", 0), unitOf("help", "Help", "team", "support", 1)
  ], members.map((t, index) => new TeammatePlacement(t.name.toLowerCase(), OrganizationParent.departmentOrPerson(t.unitId), index)));
  let context: FakeWindowPartContext;

  beforeEach(() => page.viewport(700, 820));

  afterEach(async () => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    await page.viewport(width, height);
  });

  it("shows an organization as a tree with a folded unit somebody works in, in light and dark", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const chat = new Chat("w1", null, "Writer", at, at, false, null, null, false, "/home/ada/chats/w1", false, [], false, false, null, new OrganizationChat(organization.id, "writer"));
    const running = new Message("m1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, at, at, null, [], "writer", "Writer");
    context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [chat.toJson()])
      .answer(MethodName.TeammateList, () => members.map(t => TeammateFixture.plain(t.name.toLowerCase(), t.name).toJson()))
      .answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.MessageListOpen, () => [running.toJson()]);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const fixture = TestBed.createComponent(ProjectsViewComponent);
    const element = PartReads.elementOf(fixture.nativeElement);
    element.style.width = "18rem";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element.querySelectorAll(".nol-teamrun-department-row")).toHaveLength(6));
    ProjectsLayoutService.of(context).toggleProject("support");
    await Wait.until(() => expect(element.querySelectorAll(".nol-teamrun-department-row .nol-teamrun-working")).toHaveLength(1));

    await DocsShot.takeAsync("organization-explorer", PartReads.one(element, ".nol-teamrun-organization-list"));
  });
});
