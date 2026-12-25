/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, MethodName } from "@noldova/teamrun.protocol";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { SessionCompactedLineComponent } from "../../../../src/app/components/session-compacted-line/session-compacted-line.component";
import { SessionCompactedNote } from "../../../../src/app/models/session-compacted-note";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Clock } from "../../../fixtures/clock.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("SessionCompactedLineComponent", () => {
  const message = SampleData.userMessage;
  const summary = "The notes are written.\nThe plan is next.";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<SessionCompactedLineComponent>;
  let root: HTMLElement;

  const createAsync = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, provideMarkdown()] });
    fixture = TestBed.createComponent(SessionCompactedLineComponent);
    fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, "Alice", summary, "Compacted.", SampleData.timestamp,
      SampleData.timestamp));
    fixture.componentRef.setInput("labelId", "line-1");
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  };

  beforeEach(async () => {
    context = SampleData.createContext();
    await createAsync();
  });

  afterEach(() => ChatStoreService.release(context));

  it("shows whose session TeamRun compacted, up to when the summary covers the chat and when, with the summary closed under it until opened", async () => {
    const line = PartReads.one(root, ".nol-teamrun-session-compacted-line");
    const text = PartReads.one(root, ".nol-teamrun-session-compacted-text");
    const details = PartReads.one(root, ".nol-teamrun-session-compacted-summary");
    const toggle = PartReads.one(root, ".nol-teamrun-session-compacted-toggle");
    const closed = [String(details.hasAttribute("open")), PartReads.text(root, ".nol-teamrun-session-compacted-chevron")];
    toggle.click();
    await fixture.whenStable();

    const shown = `Alice's session compacted by TeamRun · the summary covers the chat up to ${SessionResets.time()} · ${SessionResets.time()}`;
    const label = PartReads.text(root, ".nol-teamrun-session-compacted-toggle-text");
    const open = [String(details.hasAttribute("open")), PartReads.text(root, ".nol-teamrun-session-compacted-chevron")];
    expect([line.getAttribute("role"), line.getAttribute("aria-label"), text.textContent?.trim(), text.id, label, toggle.hasAttribute("data-nol-resizes-row"),
      ...closed, ...open, PartReads.one(root, ".nol-teamrun-session-compacted-summary-text").innerText.trim()])
      .toEqual(["separator", shown, shown, "line-1", "TeamRun's summary", true, "false", "chevron_right", "true", "keyboard_arrow_down", summary]);
  });

  it("copies the line as it is drawn, with its summary only once that is open", async () => {
    const closed = CopiedLine.copied(fixture);
    PartReads.one(root, ".nol-teamrun-session-compacted-toggle").click();
    await fixture.whenStable();
    await Wait.until(() => expect(PartReads.one(root, ".nol-teamrun-session-compacted-summary-text").innerText.trim()).toBe(summary), MarkdownWait.coldImport);

    expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture));
    expect(closed.text).not.toContain("Thenotesarewritten.");
  });

  it("names the default teammate when the divider names no teammate, and no covered time when it has none", async () => {
    fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, null, "Done.", "Compacted.", SampleData.timestamp, null));
    await fixture.whenStable();

    expect(PartReads.text(root, ".nol-teamrun-session-compacted-text")).toBe(`The default teammate's session compacted by TeamRun · ${SessionResets.time()}`);
  });

  it("says the session became a new one when TeamRun couldn't rewrite the tool's session", async () => {
    const note = new SessionCompactedNote(message.chatId, message.id, "Alice", "Done.", "Compacted.", SampleData.timestamp, null, true);
    fixture.componentRef.setInput("note", note);
    await fixture.whenStable();

    expect(PartReads.text(root, ".nol-teamrun-session-compacted-text"))
      .toBe(`Alice's session compacted by TeamRun into a new session · ${SessionResets.time()}`);
  });

  it("shows a compaction that failed as its note without its closing full stop and when, with no summary to open", async () => {
    const failed = "TeamRun couldn't compact Alice's session: its summary turn gave no summary";
    fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, "Alice", null, `${failed}.`, SampleData.timestamp, null));
    await fixture.whenStable();

    expect([PartReads.text(root, ".nol-teamrun-session-compacted-text"), root.querySelector(".nol-teamrun-session-compacted-summary")])
      .toEqual([`${failed} · ${SessionResets.time()}`, null]);
  });

  it.each(["{Enter}", " "])("opens and closes its summary with the keyboard's %j", async key => {
    const toggle = PartReads.one(root, ".nol-teamrun-session-compacted-toggle");
    const details = PartReads.one(root, ".nol-teamrun-session-compacted-summary");
    const seen: boolean[] = [];
    toggle.focus();
    for (let round = 0; round < 2; round++) {
      await userEvent.keyboard(key);
      await fixture.whenStable();
      seen.push(details.hasAttribute("open"));
    }

    expect(seen).toEqual([true, false]);
  });

  it.each([
    ["after", true], ["before", false]
  ])("keeps a summary open, and closed again, when the line is created again for the same message %s the click is drawn", async (_, isDrawn) => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.conversation(message.chatId)?.id).toBe(message.chatId));
    await store.selectConversation(message.chatId);
    await Wait.until(() => expect(store.historyOf(message.chatId)?.find(message.id)?.id).toBe(message.id));
    const note = fixture.componentRef.instance.note();
    const seen: (string | boolean | undefined)[][] = [];
    for (let round = 0; round < 2; round++) {
      PartReads.one(root, ".nol-teamrun-session-compacted-toggle").click();
      if (isDrawn)
        await fixture.whenStable();
      fixture.destroy();
      fixture = TestBed.createComponent(SessionCompactedLineComponent);
      fixture.componentRef.setInput("note", note);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      root = PartReads.elementOf(fixture.nativeElement);
      const details = PartReads.one(root, ".nol-teamrun-session-compacted-summary");
      seen.push([details.hasAttribute("open"), PartReads.text(root, ".nol-teamrun-session-compacted-chevron"),
        store.messageControlsOf(message.chatId, message.id)?.summaryOpen() ?? false]);
    }

    expect(seen).toEqual([[true, "keyboard_arrow_down", true], [false, "chevron_right", false]]);
  });

  it("renders the summary's Markdown, links a chat it names by its title, and opens that chat and a page from it", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.conversation(message.chatId)?.id).toBe(message.chatId));
    const text = "The **plan** is in [the chat](teamrun-chat:c1) and on [a page](https://example.com/a).";
    fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, "Alice", text, "Compacted.", SampleData.timestamp, null));
    PartReads.one(root, ".nol-teamrun-session-compacted-toggle").click();
    await Wait.until(() => expect(root.querySelectorAll("a.nol-markdown-link")).toHaveLength(2), MarkdownWait.coldImport);
    const opened = context.openedDocuments.length;
    for (const link of root.querySelectorAll<HTMLElement>("a.nol-markdown-link"))
      link.click();

    await Wait.until(() => expect([context.openedDocuments.length, context.links]).toEqual([opened + 1, ["https://example.com/a"]]));
    expect([PartReads.texts(root, "strong"), PartReads.text(root, ".call-thought")]).toEqual([["plan"], "The plan is in the chat and on a page."]);
  });

  it("links a bare chat id in the summary by the chat's title and leaves an unknown one as written", async () => {
    const id = "0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f";
    const unknown = "0192e4f0-7c1a-7b2e-9d3f-000000000000";
    const release = new Chat(id, null, "Release plan", SampleData.timestamp, SampleData.timestamp);
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    context = SampleData.createContext().answer(MethodName.ChatList,
      t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [release.toJson()] : [SampleData.conversation.toJson()]);
    await createAsync();
    const text = `Moved to chat ${id}, not ${unknown}.`;
    fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, "Alice", text, "Compacted.", SampleData.timestamp, null));
    PartReads.one(root, ".nol-teamrun-session-compacted-toggle").click();

    await Wait.until(() => expect([PartReads.texts(root, "a.nol-markdown-link"), PartReads.text(root, ".call-thought")])
      .toEqual([["Release plan"], `Moved to chat Release plan, not ${unknown}.`]), MarkdownWait.coldImport);
  });

  for (const clock of Clock.all)
    it(`writes when, and up to when the summary covers the chat, in the person's format, with ${clock.name}, with the date when that is another day`, async () => {
      const at = new Date(2026, 9, 12, 14, 5).toISOString();
      const showAsync = async (throughAt: string): Promise<string | undefined> => {
        fixture.componentRef.setInput("note", new SessionCompactedNote(message.chatId, message.id, "Alice", summary, "Compacted.", at, throughAt));
        await fixture.whenStable();
        return PartReads.text(root, ".nol-teamrun-session-compacted-text");
      };
      TimeFormatService.register(context);
      try {
        clock.choose(context);

        expect([await showAsync(new Date(2026, 9, 12, 9, 30).toISOString()), await showAsync(new Date(2026, 9, 11, 21, 30).toISOString())])
          .toEqual([clock.pick("09:30 · 14:05", "9:30 AM · 2:05 PM"), clock.pick("11 Oct, 21:30 · 14:05", "Oct 11, 9:30 PM · 2:05 PM")].map(t => `Alice's session compacted by TeamRun · the summary covers the chat up to ${t}`));
      }
      finally {
        TimeFormatService.release(context);
      }
    });
});
