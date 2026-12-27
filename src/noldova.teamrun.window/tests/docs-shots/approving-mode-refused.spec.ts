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
  ProviderKind,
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
import { Resources } from "../../src/resources";

describe("the approving page's docs shots of a reply Claude Code couldn't switch to the chat's mode for", () => {
  const at = SampleData.timestamp;
  const mode = "Accept edits";
  const refusal = "the mode change timed out";
  const stoppedNote = `TeamRun stopped this reply because Claude Code couldn't switch to its ${mode} mode, so it could still be in a mode that allows more: `
    + refusal;
  const endedNote = `Claude Code couldn't switch to its ${mode} mode, so TeamRun ended it, and its background tasks with it, then restarted it in that mode `
    + `and resumed the conversation for this reply: ${refusal}`;
  const claudeProvenance = new Provenance("a1", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, null), "s1", false);
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Start the dev server so I can check the new page.")], null, at, null, at);
  const stopped = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Interrupted,
    [new MessageDetail(0, DetailKind.Note, stoppedNote, null, at)], claudeProvenance, at, at, at,
    [], "builder", "Builder");
  const restarted = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, endedNote, null, at),
      SampleData.detail(1, DetailKind.Text, "The dev server stopped with the old session, so I started it again on port 4200.")], claudeProvenance, at, at, at,
    [], "builder", "Builder");
  const clock = new FakeClock(Date.parse(at) + 12_000);
  const claude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const reply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === "m2");
  const shownIn = (selector: string): Element | null => {
    fixture.detectChanges();
    return reply()?.querySelector(selector) ?? null;
  };

  const showAsync = async (shownReply: Message): Promise<void> => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [claude.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [TeammateFixture.plain("builder", "Builder").toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page([asked, shownReply], false, false).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, true);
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
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(shownIn(".activity-toggle")).not.toBeNull(), MarkdownWait.coldImport);
    reply()?.querySelector<HTMLButtonElement>(".activity-toggle")?.click();
    await Wait.until(() => expect([shownIn(".activity-toggle")?.getAttribute("aria-expanded"), shownIn(".run-note, .run-toggle")?.tagName]).toEqual(["true", "P"]),
      MarkdownWait.coldImport);
  };

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a stopped reply with its step open, saying TeamRun stopped it because Claude Code couldn't switch to Accept edits, in light and dark", async () => {
    await showAsync(stopped);
    await Wait.until(() => expect(reply()?.textContent ?? "").toContain("so it could still be in a mode that allows more"), MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("approving-wake-mode-stopped", DocsShot.rowOf(framed), true);
  });

  it("shows a reply whose only step says TeamRun ended Claude Code and its background tasks, then restarted it, in light and dark", async () => {
    await showAsync(restarted);
    await Wait.until(() => expect(reply()?.textContent ?? "").toContain("resumed the conversation for this reply"), MarkdownWait.coldImport);
    await Wait.until(() => expect(reply()?.textContent ?? "").toContain("started it again on port 4200"), MarkdownWait.coldImport);
    const framed = Required.of(reply());
    await DocsShot.takeAsync("approving-mode-restart-tasks-ended", DocsShot.rowOf(framed), true);
  });
});
