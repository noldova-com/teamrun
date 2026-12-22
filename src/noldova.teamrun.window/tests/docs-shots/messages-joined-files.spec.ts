/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { JoinedFiles } from "../fixtures/joined-files.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("the messages page's docs shot of the edited files of replies joined under one name", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1000).toISOString();
  const chats = [new Chat("c1", "p1", "Release notes", at(0), at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const link = "@@ -4,3 +4,3 @@\n ## Read more\n-See the [changes](/changelog).\n+See the [changes](/releases).\n";
  const links = "@@ -8,2 +8,3 @@\n test(\"links\", async () => {\n+  await expectPage(\"/releases\");\n });\n";
  const title = "@@ -4,3 +4,3 @@\n ## Read more\n-See the [changes](/releases).\n+See [what changed](/releases).\n";
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Fix the changelog link on the install page.")], null, at(0), null, at(0));
  const messages = [asked, JoinedFiles.replyOf(1, "The link now opens the new page.", JoinedFiles.edit("docs/install.md", link)),
    JoinedFiles.replyOf(2, "The link has a test now.", JoinedFiles.edit("tests/links.test.ts", links)),
    JoinedFiles.replyOf(3, "I made its words clearer, and all 48 pages pass.", JoinedFiles.edit("docs/install.md", title))];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const { innerWidth: viewportWidth, innerHeight: viewportHeight } = window;

  beforeEach(async () => {
    await page.viewport(1200, 1700);
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    context.changeSetting(Resources.messageFooterSetting, Resources.messageFooterAlways);
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 60_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    element().style.width = "426px";
    element().style.height = "840px";
    element().style.zoom = "2";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      const cards = [...element().querySelectorAll("nol-teamrun-edited-files")];
      expect(cards.map(t => t.closest("[data-message-id]")?.getAttribute("data-message-id"))).toEqual(["r3"]);
    }, MarkdownWait.coldImport);
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows three replies under one name with one card under the last, a file open with the changes of two replies, in light and dark", async () => {
    Required.of(element().querySelector<HTMLElement>("nol-teamrun-edited-files button.header")).click();
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-edited-files .name")).toHaveLength(2));
    Required.of(element().querySelector<HTMLElement>("nol-teamrun-edited-files .name")).click();
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-edited-files .reply-start")).toHaveLength(1));
    const card = Required.of(element().querySelector<HTMLElement>("nol-teamrun-edited-files"));

    await DocsShot.takeAsync("messages-joined-files", Required.of(DocsShot.rowOf(card).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });

  it("shows three replies under one name with one folded card under the last, in light and dark", async () => {
    const card = Required.of(element().querySelector<HTMLElement>("nol-teamrun-edited-files"));

    await DocsShot.takeAsync("messages-joined-files-folded", Required.of(DocsShot.rowOf(card).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
