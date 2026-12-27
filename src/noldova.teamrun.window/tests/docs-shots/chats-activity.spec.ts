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
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the chats page's docs shots of a reply's activity", () => {
  const at = SampleData.timestamp;
  const tests = "npm test -- --filter Parser";
  const codex = new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings("codex", null, null, null), "s1", false);
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Please check the working tree and run the parser tests before the release.")], null, at, null, at);
  const thought = new MessageDetail(0, DetailKind.Reasoning, "Check the parser before the release.\nThen the working tree.", null, at);
  const tree = new MessageDetail(1, DetailKind.Command, "$ git status --short\n/bin/bash -lc 'git status --short'",
    { command: "/bin/bash -lc 'git status --short'", status: "completed", exitCode: 0, title: "Check the working tree" }, at);
  const testsOf = (status: string): MessageDetail => new MessageDetail(2, DetailKind.Command, `$ ${tests}\n/bin/bash -lc '${tests}'\nok 3 tests`,
    status === "completed" ? { command: `/bin/bash -lc '${tests}'`, status, exitCode: 0 } : { command: `/bin/bash -lc '${tests}'`, status }, at);
  const running = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [thought, tree, testsOf("inProgress")],
    codex, at, at, null, [], "builder", "Builder");
  const done = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [thought, tree, testsOf("completed"), SampleData.detail(3, DetailKind.Text, "The working tree is clean. All three parser tests passed.")],
    codex, at, at, at, [], "builder", "Builder");
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const reply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === "m2");
  const texts = (selector: string): readonly string[] => {
    fixture.detectChanges();
    return [...reply()?.querySelectorAll(selector) ?? []].map(t => t.textContent?.trim() ?? "");
  };

  const showAsync = async (shownReply: Message): Promise<void> => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [TeammateFixture.plain("builder", "Builder").toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page([asked, shownReply], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Trail notes");
    element().style.width = "426px";
    element().style.height = "640px";
    element().style.zoom = "2";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
  };

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the live step Running a command above Working for, in light and dark", async () => {
    await showAsync(running);
    await Wait.until(() => expect(texts(".activity-step-title")).toEqual(["Running a command"]), MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("chats-activity-live", DocsShot.rowOf(framed), true);
  });

  it("shows the folded summary of two commands and one thought above the answer, in light and dark", async () => {
    await showAsync(done);
    await Wait.until(() => expect(texts(".activity-toggle")).toHaveLength(1), MarkdownWait.coldImport);
    Required.of(reply()?.querySelector<HTMLButtonElement>(".activity-toggle")).click();
    await Wait.until(() => expect(texts(".run-toggle").join(" ")).toContain("Ran 2 commands, thought once"), MarkdownWait.coldImport);
    await Wait.until(() => expect(texts(".nol-markdown-view").join(" ")).toContain("All three parser tests passed."), MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("chats-activity-folded", DocsShot.rowOf(framed), true);
  });

  it("opens the summary onto the thought, Check the working tree and Ran a command, in light and dark", async () => {
    await showAsync(done);
    await Wait.until(() => expect(texts(".activity-toggle")).toHaveLength(1), MarkdownWait.coldImport);
    Required.of(reply()?.querySelector<HTMLButtonElement>(".activity-toggle")).click();
    await Wait.until(() => expect(texts(".run-toggle").join(" ")).toContain("Ran 2 commands, thought once"), MarkdownWait.coldImport);
    reply()?.querySelector<HTMLButtonElement>(".run-toggle")?.click();
    await Wait.until(() => expect(texts(".call-title")).toEqual(expect.arrayContaining(["Check the working tree", "Ran a command"])),
      MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("chats-activity-steps", DocsShot.rowOf(framed), true);
  });
});
