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
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Provenance,
  RequestedSettings,
  SubAgent,
  SubAgentStatus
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
import { Resources } from "../../src/resources";

describe("the approving page's docs shots of a teammate working as a sub-agent", () => {
  const at = SampleData.timestamp;
  const task = "Clean the build";
  const codex = new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings("codex", null, null, null), "s1", false);
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Have Sol clean the build folder before the release.")], null, at, null, at);
  const sol = (status: SubAgentStatus, durationMs: number | null): MessageDetail => new MessageDetail(0, DetailKind.SubAgent, task,
    new SubAgent("sol", "Sol", task, null, status, false, null, null, durationMs, null, true, "Sol", "Default", "Full Access").toJson(), at);
  const waiting = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.AwaitingApproval, [sol(SubAgentStatus.Running, null)], codex, at, at,
    null, [], "builder", "Builder");
  const card = new Approval("ap1", "m2", ApprovalKind.Command, "commandExecution", "Run command: rm -rf build",
    { subAgent: task, subAgentTeammate: "Sol", subAgentMode: "Default", subAgentCappedFrom: "Full Access" }, [
      new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)
    ], ApprovalStatus.Pending, null, at, null);
  const stopped = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [
    sol(SubAgentStatus.Stopped, 2700),
    new MessageDetail(1, DetailKind.Note,
      `Plan first was turned on for this reply, so TeamRun stopped the sub-agent working on ${task}, which could change files.`, null, at, 0),
    SampleData.detail(2, DetailKind.Text, "Sol stopped before it changed anything. Here is the plan instead: remove the build folder, then rebuild once.")
  ], codex, at, at, at, [], "builder", "Builder");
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

  const showAsync = async (shownReply: Message, approvals: readonly Approval[], width: string): Promise<void> => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ApprovalList, () => approvals.map(t => t.toJson()))
      .answer(MethodName.TeammateList, () => [TeammateFixture.plain("builder", "Builder").toJson()])
      .answer(MethodName.ApprovalListPending, () => approvals.map(t => t.toJson()))
      .answer(MethodName.MessageListOpen, () => shownReply.status === MessageStatus.Completed ? [] : [shownReply.toJson()])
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
    fixture.componentRef.setInput("title", "Cleanup");
    element().style.width = width;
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

  it("shows Sol's Run a command card, capped at Default below its own mode, Full Access, with Allow and Deny, in light and dark", async () => {
    await showAsync(waiting, [card], "478px");
    const shownCard = (): HTMLElement | null => {
      fixture.detectChanges();
      return element().querySelector<HTMLElement>("nol-permission-card");
    };
    await Wait.until(() => expect(shownCard()?.textContent).toContain(Resources.formatTeammateSubAgentAsks("Sol", task, "Default", "Full Access")),
      MarkdownWait.coldImport);
    await Wait.until(() => expect(shownCard()?.textContent).toContain("rm -rf build"), MarkdownWait.coldImport);
    const framed = Required.of(shownCard());
    await DocsShot.takeAsync("sub-agent-capped-card", framed, true);
  });

  it("shows Sol's row opened, cancelled, its capped mode and the note that Plan first stopped it, in light and dark", async () => {
    await showAsync(stopped, [], "640px");
    await Wait.until(() => expect(texts(".activity-toggle")).toHaveLength(1), MarkdownWait.coldImport);
    Required.of(reply()?.querySelector<HTMLButtonElement>(".activity-toggle")).click();
    await Wait.until(() => expect(texts(".run-toggle").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    reply()?.querySelector<HTMLButtonElement>(".run-toggle")?.click();
    await Wait.until(() => expect(texts("li.sub-agent-step").join(" ")).toContain("Plan first was turned on for this reply"), MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("sub-agent-plan-first-stopped", DocsShot.rowOf(framed), true);
  });
});
