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
  BackgroundTask,
  BackgroundTaskStatus,
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  SubAgent,
  SubAgentStatus,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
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

describe("the approving page's docs shots of a reply that left agents working in the background", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1000).toISOString();
  const chats = [new Chat("c1", "p1", "Release notes", at(0), at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const agent = (sequence: number, id: string, description: string, status: SubAgentStatus, seconds: number, durationMs: number | null): MessageDetail =>
    new MessageDetail(sequence, DetailKind.SubAgent, description, new SubAgent(id, "Explore", description, null, status, true, null, null, durationMs).toJson(),
      at(seconds));
  const asked = (text: string): Message => new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, text)], null, at(0), null, at(0));
  const reply = (details: readonly MessageDetail[], worked: number): Message => new Message("r1", "c1", 1, MessageAuthor.Provider, "q0",
    MessageStatus.Completed, [...details], SampleData.provenance, at(0), at(0), at(worked), [], "builder", "Builder");
  const running = [asked("Check that every change file since the last release has a line in the release notes."),
    reply([agent(0, "ta", "Read the change files against the notes", SubAgentStatus.Running, 5, null),
      new MessageDetail(1, DetailKind.Text, "An agent is reading the change files against the notes. I'll list any that are missing when it's back.", null,
        at(20))], 20)];
  const ended = [asked("Where does the app write a chat's session state? Check every writer before we change the format."),
    reply([agent(0, "ta", "Read the session writers in Core", SubAgentStatus.Completed, 10, 300_000),
      agent(1, "tb", "Read the session writers in the providers", SubAgentStatus.Completed, 12, 553_000),
      new MessageDetail(2, DetailKind.Text,
        "Two agents are on it: one reads the session writers in Core, the other the ones in the providers. I'll post what they find as soon as both are back.",
        null, at(60))], 60)];
  const building = [asked("Build the installers and tell me when they're ready."),
    reply([new MessageDetail(0, DetailKind.Text, "The build runs in the background. I'll check the installers when it's done.", null, at(20))], 20)];
  const build = new BackgroundTask("t1", "c1", "r1", "builder", "npm run build", BackgroundTaskStatus.Running, null, at(15), null, "");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shownReply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === "r1");
  const shownIn = (selector: string): string | null => {
    fixture.detectChanges();
    return shownReply()?.querySelector(selector)?.textContent?.trim() ?? null;
  };

  const create = (messages: readonly Message[], tasks: readonly BackgroundTask[] = [], width: string = "426px"): void => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks))
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    context.changeSetting(Resources.messageFooterSetting, Resources.messageFooterAlways);
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 900_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    element().style.width = width;
    element().style.height = "640px";
    element().style.zoom = "2";
    fixture.detectChanges();
  };

  const openAsync = async (): Promise<HTMLElement> => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
    const found = shownReply();
    expect(found).toBeDefined();
    return found ?? element();
  };

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a finished reply whose name row says Working for and 1 agent running after its buttons, under the question, in light and dark", async () => {
    create(running, [], "640px");
    const framed = await openAsync();
    await Wait.until(() => expect(shownIn(".nol-teamrun-running-tasks")).toBe("1 agent running"), MarkdownWait.coldImport);
    const rect = (selector: string): DOMRect => Required.of(framed.querySelector(selector)).getBoundingClientRect();
    expect(rect(".stats-button").right).toBeLessThanOrEqual(rect(".cancel").left);
    expect(shownIn(".name-work .name-text")).toBe("Working for 15m 0s");
    await DocsShot.takeAsync("approving-background-running", Required.of(DocsShot.rowOf(framed).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });

  it("shows a finished reply with only text whose name row says Working for and 1 task running at its end, with no Stop, under the question, in light and dark", async () => {
    create(building, [build], "640px");
    const framed = await openAsync();
    await Wait.until(() => expect(shownIn(".nol-teamrun-running-tasks")).toBe("1 task running"), MarkdownWait.coldImport);
    expect(shownIn(".name-work .name-text")).toBe("Working for 15m 0s");
    expect(framed.querySelector(".cancel")).toBeNull();
    await DocsShot.takeAsync("approving-task-running", Required.of(DocsShot.rowOf(framed).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });

  it("shows a finished reply with how long its background work went on after it in its stats, in light and dark", async () => {
    await page.viewport(2600, 1700);
    create(ended);
    const framed = await openAsync();
    await Wait.until(() => expect(shownIn(".stats-button")).not.toBeNull(), MarkdownWait.coldImport);
    Required.of(framed.querySelector<HTMLElement>(".stats-button")).click();
    const stats = await Wait.until(() => Required.of(document.querySelector<HTMLElement>(".cdk-overlay-container nol-teamrun-reply-stats")));
    expect([...stats.querySelectorAll(".stats-row")].map(t => t.textContent.trim())).toContainEqual(expect.stringMatching(/Time in background\s*8m 25s/u));
    const pane = Required.of(stats.closest<HTMLElement>(".cdk-overlay-pane"));
    pane.style.zoom = "2";
    expect(pane.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(pane.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    await DocsShot.takeAsync("approving-background-ended", pane, true);
  });
});
