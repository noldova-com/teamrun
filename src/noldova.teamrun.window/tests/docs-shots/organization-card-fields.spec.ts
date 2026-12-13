/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { FailureCode, GitFailure, GitNames } from "@noldova/git.protocol";
import {
  Chat,
  ChatListParams,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  Teammate,
  TeammateDocument,
  TeammateLastReply,
  TeammateWork
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { OrganizationCardComponent } from "../../src/app/components/organization-card/organization-card.component";
import { OrganizationCardField } from "../../src/app/enums/organization-card-field";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { OrganizationLayoutService } from "../../src/app/services/organization-layout.service";
import { OrganizationScope } from "../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../src/app/services/teammate-status-store.service";

describe("the organization page's card fields docs shot", () => {
  const folder = "/work/notes";
  const chat = "Organization · DEV9";
  const ray = new Teammate("ray", "Ray", null, "a1", Harness.Provider, null, null, "t", "t");
  const files = ["NOTE.md", "1080.md", ...Array.from({ length: 18 }, (_, index) => `${1081 + index}.md`)]
    .map(t => new TeammateDocument(`${folder}/${t}`, "c1", SampleData.timestamp));
  const clock = new FakeClock(Date.parse("2026-09-10T08:05:00.000Z"));
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationCardComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (selector: string): string => element().querySelector<HTMLElement>(selector)?.innerText.replace(/\s+/gu, " ").trim() ?? "";

  beforeEach(() => {
    const missing = `${folder} isn't inside a git repository with a working tree.`;
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
        ? [new Chat("c1", "p1", chat, SampleData.timestamp, SampleData.timestamp).toJson()] : [])
      .answer(MethodName.TeammateLastReplyList, () => [new TeammateLastReply("ray", "c1", "r0",
        "**Development**\nWrote the release notes for 0.0.24 and checked every link on the docs site.", SampleData.timestamp).toJson()])
      .answerModule("teamrun.teammateWorkRead", () => new TeammateWork("ray", folder, [folder], files).toJson())
      .answerModule("teamrun.pageEditedList", () => [])
      .answerModule("git.status", () => Promise.reject(new RuntimeRequestException("NotFound", missing,
        new GitFailure(FailureCode.NotRepository, null, missing, null).toJson())))
      .answerModule("git.watch", () => null)
      .answerModule("git.unwatch", () => null);
    context.changeDependency(GitNames.moduleId, true);
    new TeammateFixture(context).teammates.push(ray);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(OrganizationCardComponent);
    fixture.componentRef.setInput("teammate", ray);
    element().style.width = "13.25rem";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    TeammateStatusStoreService.release(context);
    OrganizationLayoutService.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows Ray working in a chat, its last message as plain text, no Git repository and its files folded, in light and dark", async () => {
    const layout = new OrganizationLayoutService(context, new OrganizationScope());
    for (const field of [OrganizationCardField.Last, OrganizationCardField.Git, OrganizationCardField.Documents])
      layout.showOnEveryCard(field, true);
    await ChatStoreService.of(context).conversationInView("c1");
    const started = new Date(clock.now() - 8000).toISOString();
    context.emit(EventName.MessageCreated, new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, started,
      started, null, [], "ray", "ray").toJson());

    await Wait.until(() => expect(text(".now-text")).toBe(chat));
    await Wait.until(() => expect(text(".now-for")).toBe("8 s"));
    await Wait.until(() => expect(text(".last")).toContain("Wrote the release notes"));
    await Wait.until(() => expect(text("[data-field=Git] .work-muted")).toBe("No Git repository"));
    await Wait.until(() => expect(text("button.work-files")).toBe("20 files · NOTE.md, 1080.md, +18"));
    await DocsShot.takeAsync("organization-card-fields", element());
  });
});
