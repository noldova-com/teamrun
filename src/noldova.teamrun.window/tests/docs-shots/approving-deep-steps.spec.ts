/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("Steps and requests TeamRun can't show whole, on the Following and approving page", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const at = SampleData.timestamp;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const deep = (): JsonValue => {
    let value: JsonValue = {};
    for (let level = 1; level < 70; level++)
      value = { a: value };
    return value;
  };
  const user = (text: string): Message => new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)],
    null, at, null, at);
  const rowWith = (selector: string): HTMLElement => {
    const part = element().querySelector<HTMLElement>(selector);
    if (Object.isNull(part))
      throw new Error(`${selector} is missing.`);
    return DocsShot.rowOf(part);
  };
  const render = async (messages: readonly Message[], approvals: readonly Approval[], selector: string): Promise<void> => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [new Chat("c1", "p1", "Release notes", at, at).toJson()] : [])
      .answer(MethodName.ApprovalList, () => approvals.map(t => t.toJson()))
      .answer(MethodName.TeammateList, () => [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t").toJson()])
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    ChatDetails.register(context);
    const shown = signal(false);
    const clock = new FakeClock(Date.parse(at) + 60_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    element().style.width = "426px";
    element().style.height = "1400px";
    element().style.zoom = "2";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element().querySelector(selector)).not.toBeNull();
    }, MarkdownWait.coldImport);
  };

  beforeEach(() => page.viewport(1200, 1500));

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the note under a cut step's input and the line for a step TeamRun can't read", async () => {
    const reply = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "mcp__plans__save_tree", { tool: "mcp__plans__save_tree", input: deep() }, at),
        new MessageDetail(1, DetailKind.Note, "TeamRun can't read this step. It kept the step's saved data.", { storedJson: "{}" }, at),
        new MessageDetail(2, DetailKind.Text, "I saved the release plan.", null, at)], SampleData.provenance, at, at, at, [], "builder", "Builder");
    await render([user("Save the release plan."), reply], [], ".activity-toggle");

    for (const selector of [".activity-toggle", ".run-toggle", "button.step", "button.call-row", ".nol-tool-call-toggle"])
      for (let round = 0; round < 10; round++) {
        element().querySelectorAll<HTMLButtonElement>(`${selector}[aria-expanded=false]`).forEach(t => t.click());
        fixture.detectChanges();
        await fixture.whenStable();
      }

    const framed = rowWith(".activity-toggle");
    expect(framed.textContent).toContain("TeamRun can't read this step.");
    expect(framed.textContent).toContain("nested too deeply to keep");
    await DocsShot.takeAsync("approving-deep-steps", framed, true);
  });

  it("shows above a request's folded text that part of it is nested too deeply to show", async () => {
    const waiting = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.AwaitingApproval, [], SampleData.provenance, at, at, null, [], "builder", "Builder");
    const lines = ["Save the release plan:", ...Array.from({ length: 20 }, (_, index) => `${String(index + 1)}. Step ${String(index + 1)} of the release`)];
    const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
    const approval = new Approval("ap1", "m2", ApprovalKind.Tool, "mcp__plans__save_tree", lines.join("\n"), { input: deep() }, options,
      ApprovalStatus.Pending, null, at, null);
    await render([user("Save the release plan."), waiting], [approval], "nol-permission-card");

    const framed = rowWith("nol-permission-card");
    expect(framed.querySelector(".nol-permission-card-description")?.textContent).toContain("nested too deeply to show");
    expect(framed.querySelector(".nol-permission-card-more")).not.toBeNull();
    expect(Array.from(framed.querySelectorAll("button"), t => t.textContent.trim())).toContain("Allow");
    await DocsShot.takeAsync("approving-deep-request", framed, true);
  });
});
