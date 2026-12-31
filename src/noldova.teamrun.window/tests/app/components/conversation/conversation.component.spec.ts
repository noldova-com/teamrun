/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval,
  AttachmentInput,
  ChatFolderAttachParams,
  Chat,
  ChatArchive,
  ChatIdParams,
  ChatListParams,
  ChatMember,
  ChatMemberSettings,
  ChatMoveParams,
  DetailKind,
  ErrorCode,
  EventName,
  Message,
  MessageAuthor,
  MessageDelivery,
  MessageDetail,
  MessagePageParams,
  MessageSender,
  MessageSendParams,
  MessageStatus,
  MethodName,
  PlanStep,
  PlanStepStatus,
  ReplyPlan,
  SubAgent,
  SubAgentStatus,
  WaitingMessage,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MessageGlyphs } from "../../../fixtures/message-glyphs.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { WaitingGapCase } from "../../../fixtures/waiting-gap-case.fixture";
import { WaitingListEdges } from "../../../fixtures/waiting-list-edges.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { HistoryComponent } from "../../../../src/app/components/history/history.component";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { ReplyLinksService } from "../../../../src/app/services/reply-links.service";
import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { Required } from "../../../fixtures/required.fixture";

describe("ConversationComponent", () => {
  const answer = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Use `npm test`:\n\n```ts\nconst done = true;\n```\n\nThat is **all**.")], SampleData.provenance, SampleData.timestamp,
    SampleData.timestamp, SampleData.timestamp);
  const second = new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp);
  const elsewhere = new Message("n0", "c2", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "From the *second* tab")], null,
    SampleData.timestamp, null, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let replied: Message = answer;
  let shown: WritableSignal<boolean>;
  let fixture: ComponentFixture<ConversationComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const store = (): ChatStoreService => ChatStoreService.of(context);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    replied = answer;
    shown = signal(false);
    context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [SampleData.conversation.toJson(), second.toJson()])
      .answer(MethodName.MessagePage, t => SampleData.page(MessagePageParams.fromJson(t).chatId === "c2" ? [elsewhere] : [SampleData.userMessage, replied], false, false)
        .toJson())
      .answer(MethodName.ChatRename, () => (store().conversation("c1") ?? SampleData.conversation).withTitle("Renamed", SampleData.timestamp).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, false);
    ChatDetails.register(context);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() }, CodeHighlightingFixture.sharedShiki]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "First");
    element().style.height = "600px";
    fixture.detectChanges();
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("selects its conversation once shown and shows the history with markdown and highlighted code", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();
    expect(store().selectedConversationId()).toBeNull();

    shown.set(true);
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
    await settle();

    await Wait.until(() => expect(element().querySelector(".history strong")?.textContent).toBe("all"), MarkdownWait.coldImport);
    expect(element().querySelector(".history code")?.textContent).toBe("npm test");
    expect(element().querySelector(".history nol-code-block")?.textContent).toContain("const done = true;");
    expect(context.updates).toEqual([]);
  });

  it("says only that the chat was deleted, without a message box or an error, for a chat that doesn't exist, and once it is deleted while open", async () => {
    context.answer(MethodName.ChatRead, () => {
      throw new RefusedError("The chat does not exist.", ErrorCode.NotFound, "gone");
    });
    fixture.componentRef.setInput("instance", "gone");
    shown.set(true);
    const parts = "nol-teamrun-composer, nol-teamrun-conversation-members, .history";

    await Wait.until(() => expect(element().querySelector(".deleted")?.textContent).toBe("This chat was deleted."));
    await settle();
    const missing = [element().querySelector(parts), context.noticeText(), context.forgottenDocuments.length];
    fixture.componentRef.setInput("instance", "c1");
    await Wait.until(() => expect(element().querySelector(parts)).not.toBeNull());
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    await Wait.until(() => expect(element().querySelector(".deleted")).not.toBeNull());

    expect(missing).toEqual([null, null, 0]);
    expect(element().querySelector(parts)).toBeNull();
    expect(context.forgottenDocuments).toEqual([{ name: Resources.conversationDocumentName, instance: "c1" }]);
  });

  it("opens the tab of an archived chat a restart kept, with its messages and the note above the message box", async () => {
    context.answer(MethodName.ChatRead, () => new Chat("a1", "p1", "Huts map", "t", "t").withArchive(new ChatArchive("t")).toJson());
    fixture.componentRef.setInput("instance", "a1");
    shown.set(true);

    await Wait.until(() => expect(store().selectedConversationId()).toBe("a1"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-archived-note .said")?.textContent).toBe(Resources.archivedChatNote));

    expect(element().querySelector(".deleted")).toBeNull();
  });

  it("shows the composer for its conversation under the history, across the document's width", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();

    const composer = fixture.debugElement.query(By.directive(ComposerComponent));
    const history = element().querySelector(".history")?.getBoundingClientRect();
    const box = (composer.nativeElement as HTMLElement).getBoundingClientRect();
    expect((composer.componentInstance as ComposerComponent).conversationId()).toBe("c1");
    expect(box.top).toBeGreaterThanOrEqual(history?.bottom ?? Number.NaN);
    expect(box.bottom).toBeCloseTo(element().getBoundingClientRect().bottom, 0);
    expect(box.width).toBeCloseTo(element().getBoundingClientRect().width, 0);
  });

  it("offers Quote beside text selected in a message and puts it into the message box as a quote", async () => {
    shown.set(true);
    await Wait.until(() => expect(element().querySelector(".history strong")?.textContent).toBe("all"), MarkdownWait.coldImport);
    await settle();
    const button = (): HTMLButtonElement | null => element().querySelector("nol-teamrun-quote-button button");

    document.getSelection()?.selectAllChildren(Required.of(element().querySelector(".history strong")));
    await Wait.until(() => expect(button()).not.toBeNull());
    Required.of(button()).click();

    await Wait.until(() => expect(element().querySelector("textarea")?.value.trim()).toBe("> **all**"));
    expect(element().getAttribute(Resources.conversationAttribute)).toBe("c1");
    document.getSelection()?.removeAllRanges();
  });

  it("opens a file asked for from the selection's menu in its chat, with its message or without, and shows it in its folder", async () => {
    await Wait.until(() => expect(store().isHistoryLoaded("c1")).toBe(true));
    await settle();
    const opened: unknown[] = [];
    const folderOf = vi.spyOn(store(), "folderOf").mockImplementation(t => `/${t}`);
    const spies = [folderOf,
      vi.spyOn(ReplyLinksService.prototype, "openFile").mockImplementation((path, message, folder) => opened.push(["message", path, message.id, folder])),
      vi.spyOn(ReplyLinksService.prototype, "openChatFile").mockImplementation((path, chatId, folder) => opened.push(["chat", path, chatId, folder])),
      vi.spyOn(ReplyLinksService.prototype, "showInFolder").mockImplementation((path, chatId) => opened.push(["show", path, chatId]))];
    const targets = CommandTargetsService.of(context);

    try {
      targets.openFile("c1", "a.md", "m2", "c1");
      targets.openFile("c1", "a.md", "m2", "c9");
      targets.openFile("c1", "a.md", "gone", "c1");
      targets.openFile("c1", "a.md", null, "c9");
      targets.showFile("c1", "a.md", "c9");
    }
    finally {
      spies.forEach(t => t.mockRestore());
    }
    fixture.componentRef.setInput("instance", "c2");
    await settle();

    expect(opened).toEqual([["message", "a.md", "m2", "/c1"], ["message", "a.md", "m2", "/c9"], ["chat", "a.md", "c1", "/c1"], ["chat", "a.md", "c9", "/c9"],
      ["show", "a.md", "c9"]]);
    expect([targets.canOpenFiles("c1"), targets.canOpenFiles("c2")]).toEqual([false, true]);
  });

  it("keeps the Plans view's selection on a press on a plan block, and clears it on a press anywhere else in the chat: a message, the composer or the empty area", async () => {
    const planned = new Message("m3", "c1", 2, MessageAuthor.Provider, "m1", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Here's my plan."),
      new MessageDetail(1, DetailKind.Plan, "Plan", new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Pending, null)], null).toJson(), SampleData.timestamp)],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, answer, planned], false, false).toJson());
    shown.set(true);
    await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header")).not.toBeNull(), MarkdownWait.coldImport);
    await Wait.until(() => expect(element().querySelector(".history strong")).not.toBeNull(), MarkdownWait.coldImport);
    await settle();
    const press = (target: Element | null): boolean => target?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })) ?? false;
    const select = (): void => store().showPlan(new MessageFocus("c1", "m3", 2, true));
    const outside = [".history strong", "nol-teamrun-composer", ".nol-virtual-list-viewport"].map(t => element().querySelector(t));

    select();
    expect(press(element().querySelector("nol-teamrun-plan-card .title"))).toBe(true);
    expect(store().planFocus()?.messageId).toBe("m3");
    for (const target of outside) {
      select();
      expect(press(target)).toBe(true);
      expect(store().planFocus()).toBeNull();
    }
  });

  it("keeps the Sub-agents view's selection on a press on its sub-agent's row, and clears it on a press anywhere else in the chat: another sub-agent's row, a message, " +
    "the composer or the empty area", async () => {
    const agent = new SubAgent("ta", "Explore", "Find where plans are stored", "Haiku 5.5", SubAgentStatus.Completed, false, 14, 38200, 72000, "They're in the store.");
    const other = new SubAgent("tb", "Explore", "Read the tests", "Haiku 5.5", SubAgentStatus.Completed, false, 3, 9000, 12000, "They pass.");
    const started = new Message("m3", "c1", 2, MessageAuthor.Provider, "m1", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Looking **now**."),
      new MessageDetail(1, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp),
      new MessageDetail(2, DetailKind.SubAgent, other.description, other.toJson(), SampleData.timestamp)],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, answer, started], false, false).toJson());
    shown.set(true);
    await Wait.until(() => expect(element().querySelector(".history strong")).not.toBeNull(), MarkdownWait.coldImport);
    const select = (): void => store().showSubAgent(new MessageFocus("c1", "m3", 2, false, 1));
    select();
    await Wait.until(() => expect(element().querySelector(`${Resources.subAgentStepSelector} nol-tool-call`)).not.toBeNull());
    await settle();
    const press = (target: Element | null): boolean => target?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })) ?? false;
    const outside = [`${Resources.subAgentStepSelector}[data-step="2"] .call-row`, ".history strong", "nol-teamrun-composer", ".nol-virtual-list-viewport"]
      .map(t => element().querySelector(t));

    expect(outside.map(t => !Object.isNull(t))).toEqual([true, true, true, true]);
    expect(press(element().querySelector(`${Resources.subAgentStepSelector}[data-step="1"] nol-tool-call`))).toBe(true);
    expect(store().subAgentFocus()?.step).toBe(1);
    for (const target of outside) {
      select();
      expect(press(target)).toBe(true);
      expect(store().subAgentFocus()).toBeNull();
    }
  });

  describe("with a reply running", () => {
    const running = SampleData.withStatus(answer, MessageStatus.Running);
    let cancel: DeferredResponse;
    let park: HTMLElement | null = null;

    const press = (target: Element, init: KeyboardEventInit = {}): boolean =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key: Resources.escapeKey, bubbles: true, cancelable: true, ...init }));
    const point = (target: Element): boolean => target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    const placed = (html: string): Element => {
      const holder = element().querySelector(".history")!.appendChild(document.createElement("div"));
      holder.innerHTML = html;
      return holder.querySelector("[data-focus]")!;
    };

    beforeAll(async () => {
      park = await AppearanceFixture.parkPointerAsync();
    });

    afterAll(() => {
      park?.remove();
      park = null;
    });

    beforeEach(async () => {
      cancel = new DeferredResponse();
      context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, running], false, false).toJson())
        .answer(MethodName.RunningRepliesStop, () => cancel.promise);
      shown.set(true);
      await Wait.until(() => expect(store().runningReplyOf("c1")?.id).toBe("m2"));
      await settle();
      await Wait.until(() => expect(document.querySelector("nol-tooltip")).toBeNull());
    });

    it.each([
      ["a control in the history", (): Element => placed("<button data-focus></button>")],
      ["the member strip", (): Element => element().querySelector(".members")!],
      ["the composer's field", (): Element => element().querySelector(".nol-teamrun-composer-text")!]
    ])("stops it once on Escape from %s, and leaves Escape alone while it stops and once nothing runs", async (_, target) => {
      expect(press(target())).toBe(false);
      expect(press(target())).toBe(true);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);

      cancel.resolve([SampleData.withStatus(running, MessageStatus.Cancelled).toJson()]);
      await Wait.until(() => expect(store().runningReplyOf("c1")).toBeNull());
      expect(press(target())).toBe(true);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    });

    it("stops it once on Escape from the page only while its tab is in view and its chat is selected, not from outside the chat", async () => {
      const outside = document.body.appendChild(document.createElement("button"));
      await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
      point(element().querySelector(".members")!);

      const fromOutside = press(outside);
      outside.remove();
      shown.set(false);
      await settle();
      const hidden = press(document.body);
      shown.set(true);
      await settle();
      await store().selectConversation("c2");
      await settle();
      const unselected = press(document.body);
      await store().selectConversation("c1");
      await settle();

      expect([fromOutside, hidden, unselected]).toEqual([true, true, true]);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(0);
      expect(press(document.body)).toBe(false);
      expect(press(document.body)).toBe(true);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    });

    it("stops it once on Escape from the page after a click in its history while an opened project sets its chat aside", async () => {
      context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson(), second.toJson()] : [])
        .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson());
      await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
      await store().openProject(SampleData.otherProject.rootPath);
      const history = element().querySelector("nol-teamrun-history");
      expect(Object.isNull(history) ? false : point(history)).toBe(true);
      await settle();

      expect([store().selectedConversationId(), store().shownConversationId()]).toEqual([null, "c1"]);
      expect(press(document.body)).toBe(false);
      expect(context.parametersOf(MethodName.RunningRepliesStop)).toEqual({ messageIds: ["m2"] });
    });

    it("leaves Escape from the page alone once the last click or focus was outside TeamRun or on no element, and takes it after one in any TeamRun view", async () => {
      const blank = document.body.appendChild(document.createElement("div"));
      const view = document.body.appendChild(document.createElement("nol-teamrun-projects-view")).appendChild(document.createElement("button"));
      await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));

      point(element().querySelector(".members")!);
      point(blank);
      const afterBlank = press(document.body);
      point(view);
      document.dispatchEvent(new FocusEvent("focusin"));
      const afterDocument = press(document.body);
      point(view);
      view.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      blank.remove();
      view.parentElement!.remove();

      expect([afterBlank, afterDocument]).toEqual([true, true]);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(0);
      expect(press(document.body)).toBe(false);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    });

    it("asks once to stop it from the store, Stop, Escape and the reply's own Stop, and keeps Stop disabled while any of them stops it", async () => {
      const stop = (): HTMLButtonElement => element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop")!;
      await Wait.until(() => expect(element().querySelector("nol-teamrun-history-message .cancel")).not.toBeNull(), MarkdownWait.coldImport);
      const first = store().stopRunning("c1");
      await settle();

      expect(stop().disabled).toBe(true);
      expect(press(element().querySelector(".nol-teamrun-composer-text")!)).toBe(true);
      Required.of(element().querySelector<HTMLButtonElement>("nol-teamrun-history-message .cancel")).click();
      expect(await store().stopRunning("c1")).toBe(false);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
      expect(context.count(MethodName.MessageCancel)).toBe(0);
      cancel.resolve([SampleData.withStatus(running, MessageStatus.Cancelled).toJson()]);
      expect(await first).toBe(true);
    });

    it("leaves Escape to a field, menu, list or dialog with the focus, to a control that used it, and with a modifier or while composing", () => {
      const owners = ["<input data-focus>", "<textarea data-focus></textarea>", "<select data-focus></select>", "<div contenteditable data-focus></div>",
        "<div role=\"menu\"><button data-focus></button></div>", "<div role=\"listbox\"><div data-focus></div></div>",
        "<div role=\"dialog\"><button data-focus></button></div>", "<dialog open><button data-focus></button></dialog>"].map(placed);
      const used = placed("<button data-focus></button>");
      used.addEventListener("keydown", event => event.preventDefault());
      const plain = placed("<button data-focus></button>");
      const held: KeyboardEventInit[] = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { isComposing: true }, { key: "a" }];

      expect(owners.map(t => press(t))).toEqual(owners.map(() => true));
      expect(held.map(t => press(plain, t))).toEqual(held.map(() => true));
      expect(press(used)).toBe(false);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(0);
      expect(press(placed("<div contenteditable=\"false\"><button data-focus></button></div>"))).toBe(false);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    });
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light },
    { look: "dark", mode: ThemeMode.Dark }
  ])("in $look", ({ mode }) => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));
    afterEach(() => AppearanceFixture.reset());

    it("spaces the folded activity summary equally between the reply header and the first paragraph", async () => {
      AppearanceFixture.apply(undefined, mode);
      replied = SampleData.withStatus(answer, MessageStatus.Completed, [
        SampleData.detail(0, DetailKind.Reasoning, "Check the parser."),
        new MessageDetail(1, DetailKind.Command, "git status", { tool: "Bash", shellCommand: "git status", toolUseId: "s" }, SampleData.timestamp),
        new MessageDetail(2, DetailKind.Note, "Clean", { toolUseId: "s", isError: false }, SampleData.timestamp),
        new MessageDetail(3, DetailKind.Command, "npm test", { tool: "Bash", shellCommand: "npm test", toolUseId: "t" }, SampleData.timestamp),
        new MessageDetail(4, DetailKind.Note, "3 tests passed", { toolUseId: "t", isError: false }, SampleData.timestamp),
        SampleData.detail(5, DetailKind.Text, "All three parser tests passed.")
      ]);
      element().style.width = "1024px";
      shown.set(true);
      await Wait.until(() => expect(WaitingListEdges.replyTextOf(element())?.textContent).toContain("parser tests"), MarkdownWait.coldImport);
      await settle();

      const reply = Required.of(WaitingListEdges.lastReplyOf(element()));
      const header = Required.of(reply.querySelector(".nol-message-header"));
      const summary = Required.of(reply.querySelector(".run-toggle"));
      const line = Required.of(summary.closest(".nol-message-part"));
      const paragraph = Required.of(WaitingListEdges.replyTextOf(element())).getBoundingClientRect();
      expect(summary.getAttribute("aria-expanded")).toBe("false");
      expect(summary.querySelector(".run-text")?.textContent?.trim()).toBe("Ran 2 commands, thought once");
      const gap = MessageGlyphs.textGapOf(Required.of(reply.querySelector("nol-message")));
      const name = MessageGlyphs.capsBottomOf(header);
      AppearanceFixture.expectPixels(MessageGlyphs.capsTopOf(line) - name, gap);
      AppearanceFixture.expectPixels(paragraph.top - MessageGlyphs.capsBottomOf(line), gap);
    });

    it("keeps the original header gap when the reply starts with text and has no steps", async () => {
      AppearanceFixture.apply(undefined, mode);
      element().style.width = "1024px";
      shown.set(true);
      await Wait.until(() => expect(WaitingListEdges.replyTextOf(element())?.textContent).toContain("npm test"), MarkdownWait.coldImport);
      await settle();

      const reply = Required.of(WaitingListEdges.lastReplyOf(element()));
      expect(reply.querySelector(".run-toggle")).toBeNull();
      const header = Required.of(reply.querySelector(".nol-message-header"));
      const paragraph = Required.of(WaitingListEdges.replyTextOf(element())).getBoundingClientRect();
      AppearanceFixture.expectPixels(paragraph.top - MessageGlyphs.capsBottomOf(header), MessageGlyphs.textGapOf(Required.of(reply.querySelector("nol-message"))));
    });

    it.each([
      { reply: "a finished reply's footer row", status: MessageStatus.Completed },
      { reply: "a running reply's row with Stop", status: MessageStatus.Running }
    ])("keeps $reply whole in the history, its last row space-3 of room under it, and a space step between the history and the composer's top edge", async ({ status }) => {
      const steps = Array.from({ length: 24 }, (_, index) => `Step ${index + 1} is done.`).join("\n\n");
      replied = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", status, [SampleData.detail(0, DetailKind.Text, steps)], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Completed ? SampleData.timestamp : null);
      context.answer(MethodName.ApprovalList, () => []);
      shown.set(true);
      await Wait.until(() => expect(element().querySelector(".history")?.textContent).toContain("Step 24 is done."), MarkdownWait.coldImport);
      await settle();
      const fits = (): boolean[] => {
        const last = Required.of([...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1));
        const history = Required.of(element().querySelector(".history")).getBoundingClientRect();
        const viewport = Required.of(element().querySelector(".nol-virtual-list-viewport")).getBoundingClientRect();
        const gap = Required.of(element().querySelector(".nol-teamrun-composer-card")).getBoundingClientRect().top - history.bottom;
        const room = Number.parseFloat(getComputedStyle(last).paddingBlockEnd);
        const under = viewport.bottom - MessageGlyphs.footerRowBottomOf(Required.of(last.querySelector(".nol-message-footer")));
        return [Math.abs(gap - AppearanceFixture.measureLook("space-4")) < 1, Math.abs(room - AppearanceFixture.measureLook("space-3")) < 1, under >= 0];
      };

      await Wait.until(() => expect(fits()).toEqual([true, true, true]));
    });

    it("starts the history right under the teammate row, with no line between them", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await settle();
      const members = element().querySelector(".members")!;
      const history = element().querySelector(".history")!;

      AppearanceFixture.expectPixels(history.getBoundingClientRect().top, members.getBoundingClientRect().bottom);
      expect(getComputedStyle(members).borderBottomStyle).toBe("none");
      expect(getComputedStyle(history).borderTopStyle).toBe("none");
    });

    it.each([1_400, 600])("puts the messages in one centred column with the composer's edges, %d px wide", async width => {
      element().style.width = `${width}px`;
      shown.set(true);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(2));
      await settle();
      const card = element().querySelector(".nol-teamrun-composer-card")?.getBoundingClientRect();
      const column = 55 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const host = element().getBoundingClientRect();

      for (const message of element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")) {
        const style = getComputedStyle(message);
        const box = message.getBoundingClientRect();
        AppearanceFixture.expectPixels(box.left + Number.parseFloat(style.paddingLeft), card?.left ?? Number.NaN);
        AppearanceFixture.expectPixels(box.right - Number.parseFloat(style.paddingRight), card?.right ?? Number.NaN);
      }
      AppearanceFixture.expectPixels(((card?.left ?? Number.NaN) + (card?.right ?? Number.NaN)) / 2, (host.left + host.right) / 2);
      if (width > column)
        AppearanceFixture.expectPixels(card?.width ?? Number.NaN, column);
      else
        expect(card?.width).toBeLessThan(column);
    });

    describe("a chat whose reply still works", () => {
      const at = SampleData.timestamp;
      const waitingNames = (): Element[] => [...element().querySelectorAll(".work-text.waits .work-name")];
      const viewport = (): Element => Required.of(element().querySelector(".nol-virtual-list-viewport"));
      const lastOf = (selector: string): Element => Required.of([...element().querySelectorAll(selector)].at(-1));
      const boxTop = (): number => Required.of(element().querySelector(".nol-teamrun-composer-card")).getBoundingClientRect().top;
      const sent = (id: string, sequence: number, text: string, sender: MessageSender | null = null): Message =>
        new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], null, at, null, at, [], null, null, [],
          sender);
      const scrollToEnd = async (): Promise<void> => {
        viewport().scrollTop = viewport().scrollHeight;
        await settle();
      };
      const pressIfShown = async (selector: string): Promise<void> => {
        element().querySelector<HTMLElement>(selector)?.click();
        await settle();
      };
      const openSteps = async (): Promise<void> => {
        await Wait.until(() => expect(element().querySelector(".activity-toggle, .run-toggle")).not.toBeNull());
        for (const selector of [".activity-toggle[aria-expanded=false]", ".run-toggle[aria-expanded=false]", ".call-row[aria-expanded=true]"])
          await pressIfShown(selector);
        await Wait.until(() => expect(element().querySelectorAll(".call-title").length).toBeGreaterThan(1));
        await settle();
      };
      const stepDistance = (): number => {
        const [first, next] = [...element().querySelectorAll(".call-title")].slice(-2).map(t => MessageGlyphs.capsMiddleOf(t));
        return Required.of(next) - Required.of(first);
      };
      const waitingFrom = (name: string, sequence: number): readonly Message[] => [
        sent("from-" + name, sequence, "Ready for review.", new MessageSender("chat-" + name, name, name)),
        new Message("reply-" + name, "c1", sequence + 1, MessageAuthor.Provider, "from-" + name, MessageStatus.Pending, [], SampleData.provenance, at, null, null)];
      const showPersonWaiting = async (): Promise<void> => {
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", [
          new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "Check the links too.", SampleData.provenance.requested, "a1"), at)]).toJson());
        await Wait.until(() => expect(element().querySelector(".nol-teamrun-waiting-bubble .nol-message-content")).not.toBeNull());
        await settle();
        await scrollToEnd();
      };
      const show = async ({ onlyLast, opened, details, count }: WaitingGapCase, read: readonly Message[] = []): Promise<void> => {
        AppearanceFixture.apply(undefined, mode);
        context.changeSetting(Resources.showLastTextOnlySetting, onlyLast);
        const messages = [sent("m0", 0, "Check the notes."),
          new Message("r0", "c1", 1, MessageAuthor.Provider, "m0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "The notes are right.")],
            SampleData.provenance, at, at, at),
          sent("m1", 2, Array.from({ length: 12 }, (_, index) => `Check page ${index + 1}.`).join("\n\n")),
          new Message("m2", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Running, details, SampleData.provenance, at, at, null), ...read];
        for (const name of ["Ada", "Bob"].slice(0, count))
          messages.push(...waitingFrom(name, messages.length));
        context.answer(MethodName.ApprovalList, () => []).answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
        element().style.height = "400px";
        shown.set(true);
        await Wait.until(() => expect(element().querySelector("nol-teamrun-history-message")).not.toBeNull());
        if (opened)
          await openSteps();
        else if (count > 0) {
          await Wait.until(() => expect(element().querySelector(".line-waiting")).not.toBeNull());
          await pressIfShown(".line-waiting");
        }
        await Wait.until(() => expect(waitingNames()).toHaveLength(count));
        await settle();
        await scrollToEnd();
      };

      it.each([400, 400.25, 400.5])("stands a waiting message two rem below a sent one that ends the history, clear of that one's whole buttons, in a chat %d px tall", async height => {
        await show(new WaitingGapCase("a sent message", 0, false, false, [], String.empty), [sent("m3", 4, "And the map.")]);
        element().style.height = `${height}px`;
        await showPersonWaiting();
        const bubble = Required.of([...element().querySelectorAll("nol-teamrun-history-message nol-message.nol-message-bubble")].at(-1));
        const box = Required.of(bubble.querySelector(".nol-message-content")).getBoundingClientRect();
        const waiting = lastOf(".nol-teamrun-waiting-bubble .nol-message-content").getBoundingClientRect();
        const footer = Required.of(bubble.querySelector(".nol-message-footer")).getBoundingClientRect();
        const history = Required.of(element().querySelector(".history")).getBoundingClientRect();
        const rows = Required.of(viewport().querySelector(".nol-virtual-list-rows")).getBoundingClientRect();
        const view = viewport().getBoundingClientRect();

        expect(bubble.textContent).toContain("And the map.");
        AppearanceFixture.expectPixels(rows.bottom - box.bottom + waiting.top - history.bottom, AppearanceFixture.toPixels(2));
        expect(Math.abs(rows.bottom - view.bottom)).toBeLessThanOrEqual(0.5);
        expect(history.bottom - view.bottom).toBeGreaterThanOrEqual(0);
        expect(history.bottom - view.bottom).toBeLessThan(1);
        expect(footer.bottom).toBeLessThan(waiting.top);
        expect(waiting.top - lastOf(".nol-teamrun-waiting").getBoundingClientRect().top).toBeGreaterThanOrEqual(-0.5);
        expect(viewport().getBoundingClientRect().bottom - footer.bottom).toBeGreaterThanOrEqual(-0.5);
      });

      it.each(WaitingGapCase.all)("stands $count waiting below $name as far as its steps stand apart, at the start of the reply's text, and the message box as close below", async waiting => {
        await show(waiting);
        const first = Required.of(waitingNames().at(0));
        const final = Required.of(waitingNames().at(-1));
        const above = MessageGlyphs.capsMiddleOf(first) - MessageGlyphs.capsMiddleOf(lastOf(waiting.last));
        const between = MessageGlyphs.capsMiddleOf(final) - MessageGlyphs.capsMiddleOf(first);
        const below = boxTop() - MessageGlyphs.capsBottomOf(final);
        const cap = MessageGlyphs.capOf(final);
        const text = lastOf("nol-teamrun-history-message .nol-message-content").getBoundingClientRect().left;
        for (const time of element().querySelectorAll(".work-stamp"))
          AppearanceFixture.expectPixels(time.getBoundingClientRect().left, text);
        expect(viewport().getBoundingClientRect().bottom).toBeGreaterThan(Required.of(final.closest(".work-entry")).getBoundingClientRect().bottom - 1);

        if (!waiting.opened)
          await openSteps();
        const distance = stepDistance();
        expect(Math.abs(above - distance)).toBeLessThan(0.5);
        expect(Math.abs(between - distance * (waiting.count - 1))).toBeLessThan(0.5);
        expect(Math.abs(below - (distance - cap))).toBeLessThan(1.5);
      });

      it.each(WaitingGapCase.withNoneToo)(
        "stands the person's own waiting message below $name and $count waiting as far as a sent message stands below a reply", async waiting => {
          await show(waiting);
          await showPersonWaiting();
          const line = waitingNames().at(-1) ?? lastOf(waiting.last);
          const gap = lastOf(".nol-teamrun-waiting-bubble .nol-message-content").getBoundingClientRect().top - MessageGlyphs.capsBottomOf(line);

          viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
          viewport().scrollTop = 0;
          await AccessibilityFixture.framesAsync(2);
          expect(viewport().scrollTop).toBe(0);
          await Wait.until(() => expect(element().querySelectorAll(".history .nol-message-bubble .nol-message-content").length).toBeGreaterThan(1));
          const reply = Required.of([...element().querySelectorAll("nol-teamrun-history-message .nol-markdown-paragraph")].find(t => t.textContent === "The notes are right."));
          const next = Required.of([...element().querySelectorAll(".history .nol-message-bubble .nol-message-content")].at(1));
          expect(Math.abs(gap - (next.getBoundingClientRect().top - MessageGlyphs.capsBottomOf(reply)))).toBeLessThan(1.5);
        });

      it.each(WaitingGapCase.afterRead)("moves nothing in a reply that read a message after $name while others wait as close below it as its steps stand apart", async waiting => {
        const readAt = OtherChatsFeed.at(3);
        await show(waiting, [new Message("read", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Text, "Keep it short.", { steeredInto: "m2" }, readAt)], null, readAt, null, readAt)]);
        const placesAsync = async (): Promise<readonly string[]> => {
          await settle();
          const row = Required.of(element().querySelector(".steered-message")?.closest("nol-teamrun-history-message:not(.steered-message, .earlier-section)"));
          const top = row.getBoundingClientRect().top;
          return [...row.querySelectorAll(".nol-markdown-paragraph, .run-toggle, .call-title, .activity-step-title")].filter(t => t.checkVisibility())
            .map(t => `${t.textContent.trim()} at ${(t.getBoundingClientRect().top - top).toFixed(1)}`);
        };
        const before = await placesAsync();
        for (const message of waitingFrom("Ada", 5))
          context.emit(EventName.MessageCreated, message.toJson());
        await Wait.until(() => expect(element().querySelector(".line-waiting")).not.toBeNull());
        await pressIfShown(".line-waiting[aria-expanded=false]");
        await Wait.until(() => expect(waitingNames()).toHaveLength(1));
        const withTeammate = await placesAsync();
        const above = MessageGlyphs.capsMiddleOf(Required.of(waitingNames().at(0))) - MessageGlyphs.capsMiddleOf(lastOf(waiting.last));
        await showPersonWaiting();
        const withPerson = await placesAsync();
        for (const toggle of element().querySelectorAll<HTMLElement>(":is(.activity-toggle, .run-toggle)[aria-expanded=false]")) {
          toggle.click();
          await settle();
        }

        expect(before.findIndex(t => t.startsWith("Keep it short."))).toBeGreaterThan(0);
        expect(before.at(-1)).not.toMatch(/^Keep it short\./u);
        expect([withTeammate, withPerson]).toEqual([before, before]);
        expect(Math.abs(above - stepDistance())).toBeLessThan(0.5);
      });
    });

    it.each([1_400, 700, 560, 544, 543, 478, 400, 320])("ends sent and waiting messages, Waiting and a failed one's menu at the message box's end, and starts a file count at its start, %d px wide",
      async width => {
        element().style.width = `${width}px`;
        shown.set(true);
        await Wait.until(() => expect(WaitingListEdges.replyTextOf(element())).not.toBeNull(), MarkdownWait.coldImport);
        const file = new AttachmentInput("notes.txt", "text/plain", "YQ==", null);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", [
          new WaitingMessage("w1", MessageDelivery.Steer, new MessageSendParams("c1", "look again", SampleData.provenance.requested, "a1", [file]),
            SampleData.timestamp),
          new WaitingMessage("w2", MessageDelivery.Queue, new MessageSendParams("c1", "then the docs", SampleData.provenance.requested, "a1"), SampleData.timestamp),
          new WaitingMessage("w3", MessageDelivery.Queue, new MessageSendParams("c1", "and the map", SampleData.provenance.requested, "a1"), SampleData.timestamp,
            "The message was stopped before it was sent.")
        ]).toJson());
        await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-waiting-row")).toHaveLength(3));
        await settle();
        await Wait.until(() => expect(element().querySelector(".history .nol-message-bubble .nol-message-content")).not.toBeNull());
        const end = WaitingListEdges.replyColumnEndOf(element());
        const start = WaitingListEdges.startsOf(element(), ".nol-teamrun-composer-card");
        const ends = [...WaitingListEdges.endsOf(element(), ".nol-teamrun-waiting-bubble .nol-message-content"),
          ...WaitingListEdges.endsOf(element(), ".nol-teamrun-waiting-row .nol-teamrun-waiting-state:not(.failed)"),
          ...WaitingListEdges.endsOf(element(), ".nol-teamrun-waiting-row:has(.failed) .nol-teamrun-waiting-menu"),
          ...WaitingListEdges.endsOf(element(), ".history .nol-message-bubble .nol-message-content"),
          ...WaitingListEdges.endsOf(element(), ".nol-teamrun-composer-card")];
        const starts = WaitingListEdges.startsOf(element(), ".nol-teamrun-waiting-files");

        for (const edge of ends)
          AppearanceFixture.expectPixels(edge, end);
        for (const edge of starts)
          AppearanceFixture.expectPixels(edge, start[0] ?? Number.NaN);
        expect([ends.length, starts.length, start.length]).toEqual([8, 1, 1]);
      });

    it("starts the message box at the avatar below 34 rem and at the text from 34 rem up, and ends it with the messages at both", async () => {
      shown.set(true);
      await Wait.until(() => expect(WaitingListEdges.replyTextOf(element())).not.toBeNull(), MarkdownWait.coldImport);
      const only = (edges: readonly number[]): number => {
        expect(edges).toHaveLength(1);
        return edges[0] ?? Number.NaN;
      };
      const card = ".nol-teamrun-composer-card";
      const sent = ".history .nol-message-bubble .nol-message-content";

      for (const width of ["33.9rem", "34rem", "33.9rem"]) {
        element().style.width = width;
        await settle();
        const avatar = only(WaitingListEdges.startsOf(element(), ".history .nol-avatar"));
        AppearanceFixture.expectPixels(only(WaitingListEdges.startsOf(element(), card)), width === "34rem" ? WaitingListEdges.replyTextStartOf(element()) : avatar);
        AppearanceFixture.expectPixels(only(WaitingListEdges.endsOf(element(), card)), WaitingListEdges.replyColumnEndOf(element()));
        AppearanceFixture.expectPixels(only(WaitingListEdges.endsOf(element(), sent)), WaitingListEdges.replyColumnEndOf(element()));
      }
    });
  });

  it("shows its conversation while its tab is open, even while another document covers it, and no longer once the tab closes", async () => {
    shown.set(true);
    await Wait.until(() => expect(store().shownConversationId()).toBe("c1"));
    const states: (string | null)[] = [];

    shown.set(false);
    await settle();
    states.push(store().shownConversationId());
    shown.set(true);
    await settle();
    await Wait.until(() => expect(store().shownConversationId()).toBe("c1"));
    states.push(store().shownConversationId());
    fixture.destroy();
    states.push(store().shownConversationId());

    expect(states).toEqual(["c1", "c1", null]);
    expect(store().selectedConversationId()).toBe("c1");
  });

  it("has its conversation in view only while its page is shown", async () => {
    const states: (readonly string[])[] = [store().viewedConversations()];

    for (const isShown of [true, false, true]) {
      shown.set(isShown);
      await settle();
      states.push(store().viewedConversations());
    }
    fixture.destroy();
    states.push(store().viewedConversations());

    expect(states).toEqual([[], ["c1"], [], ["c1"], []]);
  });

  it("waits for the conversations to load before it shows its conversation in a tab already in view", async () => {
    fixture.destroy();
    ChatStoreService.release(context);
    const listed = new DeferredResponse();
    context.answer(MethodName.ChatList, () => listed.promise);
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    shown.set(true);
    fixture.detectChanges();
    const before = [store().loaded(), store().shownConversationId(), store().selectedConversationId()];

    listed.resolve([SampleData.conversation.toJson(), second.toJson()]);

    await Wait.until(() => expect(store().shownConversationId()).toBe("c1"));
    expect(before).toEqual([false, null, null]);
  });

  it("keeps a Focus the composer asked for while its tab is hidden, and focuses the composer once the tab shows", async () => {
    shown.set(true);
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
    await settle();
    const field = (): HTMLTextAreaElement | null => element().querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text");
    await Wait.until(() => expect(field()?.disabled).toBe(false));
    shown.set(false);
    await settle();

    CommandTargetsService.of(context).focusComposer("c1");
    await settle();
    expect(document.activeElement).not.toBe(field());

    shown.set(true);
    await settle();
    await Wait.until(() => expect(document.activeElement).toBe(field()));
  });

  it("follows its conversation's title in the tab, once it changes", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();
    expect(context.updates).toEqual([]);

    await store().renameConversation("c1", "Renamed");
    await settle();
    expect(context.updates).toEqual([{ name: "teamrun.conversation", instance: "c1", update: { title: "Renamed" } }]);

    fixture.componentRef.setInput("title", "Renamed");
    await settle();
    expect(context.updates).toHaveLength(1);
  });

  it("follows its chat's attached folder in the tab's breadcrumb, once one is attached, replaced or detached", async () => {
    const own = new Chat("c1", null, SampleData.conversation.title, SampleData.timestamp, SampleData.timestamp);
    context.answer(MethodName.ChatFolderAttach, t => own.withAttachedFolder(ChatFolderAttachParams.fromJson(t).folder, SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderDetach, () => own.toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();

    await store().attachFolder("c1", "D:/work/site");
    await settle();
    await store().attachFolder("c1", "/home/ada/notes/");
    await settle();
    await store().detachFolder("c1", "/home/ada/notes/");
    await settle();
    await store().renameConversation("c1", "Renamed");
    await settle();

    expect(context.updates.map(t => t.update))
      .toEqual([{ breadcrumb: [Resources.chatsTitle, "site"] }, { breadcrumb: [Resources.chatsTitle, "/home/ada/notes/"] },
      { breadcrumb: [Resources.chatsTitle] }, { title: "Renamed" }]);
  });

  it("follows its chat's project in the tab's breadcrumb, once the chat moves into another project, and from Chats into one", async () => {
    const loose = new Chat("c1", null, SampleData.conversation.title, SampleData.timestamp, SampleData.timestamp);
    context.answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project), SampleData.listed(SampleData.otherProject)])
      .answer(MethodName.ChatFolderAttach, t => loose.withAttachedFolder(ChatFolderAttachParams.fromJson(t).folder, SampleData.timestamp).toJson())
      .answer(MethodName.ChatMove, t => {
        const params = ChatMoveParams.fromJson(t);
        return new Chat(params.chatId, params.projectId, SampleData.conversation.title, SampleData.timestamp, SampleData.timestamp).toJson();
      });
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();

    await store().moveConversation("c1", SampleData.otherProject.id);
    await settle();
    await store().moveConversation("c1", SampleData.project.id);
    await settle();
    await store().attachFolder("c1", "D:/work/site");
    await settle();
    await store().moveConversation("c1", SampleData.otherProject.id);
    await settle();
    await store().renameConversation("c1", "Renamed");
    await settle();

    expect(context.updates.map(t => t.update)).toEqual([{ breadcrumb: [SampleData.otherProject.name] }, { breadcrumb: [SampleData.project.name] },
      { breadcrumb: [Resources.chatsTitle, "site"] }, { breadcrumb: [SampleData.otherProject.name] }, { title: "Renamed" }]);
  });

  it("writes the breadcrumb of a tab opened before the store lists its chat's project, once the project comes", async () => {
    const moved = new Chat("c2", SampleData.otherProject.id, second.title, SampleData.timestamp, SampleData.timestamp);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    context.answer(MethodName.ChatMove, () => moved.toJson())
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson())
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.otherProject.id ? [moved.toJson()] : []);
    await store().moveConversation("c2", SampleData.otherProject.id);
    await settle();
    const other = TestBed.createComponent(ConversationComponent);
    other.componentRef.setInput("instance", "c2");
    other.componentRef.setInput("title", "Second");
    other.detectChanges();
    await other.whenStable();

    expect(context.updates).toEqual([]);
    await store().openProject(SampleData.otherProject.rootPath);
    await other.whenStable();

    expect(context.updates.map(t => [t.instance, t.update])).toEqual([["c2", { breadcrumb: [SampleData.otherProject.name] }]]);
    other.destroy();
  });

  it("selects whichever of two tabs side by side the person moves into, while each keeps its own messages in view", async () => {
    const other = TestBed.createComponent(ConversationComponent);
    other.componentRef.setInput("instance", "c2");
    other.componentRef.setInput("title", "Second");
    (other.nativeElement as HTMLElement).style.height = "600px";
    other.detectChanges();
    const otherElement = other.nativeElement as HTMLElement;
    const settleBoth = async (): Promise<void> => {
      await settle();
      await other.whenStable();
      other.detectChanges();
    };

    shown.set(true);
    await Wait.until(() => expect(store().selectedConversationId()).not.toBeNull());
    otherElement.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c2"));
    await settleBoth();
    await Wait.until(() => expect(otherElement.querySelector(".history em")?.textContent).toBe("second"));

    element().querySelector(".history")?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
    await settleBoth();
    await Wait.until(() => expect(element().querySelector(".history strong")?.textContent).toBe("all"));
    expect(otherElement.querySelector(".history em")?.textContent).toBe("second");

    otherElement.querySelector(".history")?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c2"));
    await settleBoth();
    expect(element().querySelector(".history strong")?.textContent).toBe("all");
    other.destroy();
  });

  it("keeps the teammates and the chat's own settings of a chat beside the selected one, until its tab is hidden", async () => {
    context.answer(MethodName.ChatListMembers, t => {
      const { chatId } = ChatIdParams.fromJson(t);
      const settings = new ChatMemberSettings(`${chatId}-model`, "high");
      return [new ChatMember(chatId, SampleData.teammate.id, SampleData.timestamp, null, false, `${chatId}-mode`, settings).toJson()];
    });
    const known = (): readonly string[] => ["c1", "c2"].flatMap(t => store().membersOf(t).map(u => `${u.chatId} ${u.mode} ${u.settings?.model}`));
    const names = (of: HTMLElement): number => of.querySelectorAll(".nol-teamrun-member").length;
    shown.set(true);
    await Wait.until(() => expect(known()).toEqual(["c1 c1-mode c1-model"]));
    await settle();
    const before = names(element());
    const other = TestBed.createComponent(ConversationComponent);
    other.componentRef.setInput("instance", "c2");
    other.componentRef.setInput("title", "Second");
    other.detectChanges();

    await Wait.until(() => expect(known()).toEqual(["c1 c1-mode c1-model", "c2 c2-mode c2-model"]));
    await settle();

    expect(store().selectedConversationId()).toBe("c2");
    expect(before).toBeGreaterThan(0);
    expect(names(element())).toBe(before);

    fixture.destroy();
    await store().selectConversation("c1");
    await store().selectConversation("c2");
    expect(known()).toEqual(["c2 c2-mode c2-model"]);
    other.destroy();
  });

  it("shows the waiting messages and the teammates of both chats side by side after a start, whichever is selected", async () => {
    fixture.destroy();
    ChatStoreService.release(context);
    const listed = new DeferredResponse();
    context.answer(MethodName.ChatList, () => listed.promise)
      .answer(MethodName.WaitingMessageList, t => {
        const { chatId } = ChatIdParams.fromJson(t);
        return new WaitingMessagesPayload(chatId, [new WaitingMessage(`w-${chatId}`, MessageDelivery.Queue,
          new MessageSendParams(chatId, "Check the links too.", SampleData.provenance.requested, "a1"), SampleData.timestamp)]).toJson();
      });
    shown.set(true);
    const tabs = ["c1", "c2"].map(t => {
      const tab = TestBed.createComponent(ConversationComponent);
      tab.componentRef.setInput("instance", t);
      tab.detectChanges();
      return tab;
    });

    listed.resolve([SampleData.conversation.toJson(), second.toJson()]);

    await Wait.until(() => expect(["c1", "c2"].map(t => store().waitingOf(t).map(u => u.id).join())).toEqual(["w-c1", "w-c2"]));
    await Wait.until(() => expect(["c1", "c2"].map(t => store().membersOf(t).length)).toEqual([1, 1]));
    expect(store().selectedConversationId()).toBe("c2");
    tabs.forEach(t => t.destroy());
  });

  it("keeps a project opened while its chat shows as the selection when focus or a click lands back in the chat, until the chat is shown anew", async () => {
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson(), second.toJson()] : [])
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson());
    shown.set(true);
    await Wait.until(() => expect(store().selectedConversationId()).toBe("c1"));
    const selection = (): readonly (string | null)[] => [store().selectedProjectId(), store().selectedConversationId()];

    await store().openProject(SampleData.otherProject.rootPath);
    expect(selection()).toEqual([SampleData.otherProject.id, null]);
    expect(element().querySelector(".nol-teamrun-composer-text")?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))).toBe(true);
    expect(element().querySelector(".history")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))).toBe(true);
    await settle();

    expect(selection()).toEqual([SampleData.otherProject.id, null]);
    expect(store().shownConversationId()).toBe("c1");

    shown.set(false);
    await settle();
    shown.set(true);
    await Wait.until(() => expect(selection()).toEqual([SampleData.project.id, "c1"]));
  });

  it("keeps a restored tab whose chat Core no longer has and says so once the conversations load, without an error", async () => {
    context.refuse(MethodName.ChatRead, ErrorCode.NotFound, "Conversation gone was not found.", "gone");
    fixture.componentRef.setInput("instance", "gone");
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await settle();

    await Wait.until(() => expect(element().querySelector(".deleted")?.textContent).toBe("This chat was deleted."));
    expect(context.count(MethodName.ChatRead)).toBe(1);
    expect(store().isDeleted("gone")).toBe(true);
    expect([context.noticeText(), context.forgottenDocuments]).toEqual([null, []]);
  });

  it("leaves a tab whose conversation the store does not know as it opened until Core answers, then shows its chat", async () => {
    const read = new DeferredResponse();
    context.answer(MethodName.ChatRead, () => read.promise);
    fixture.componentRef.setInput("instance", "late");
    fixture.componentRef.setInput("title", "Kept");
    await Wait.until(() => expect(store().loaded()).toBe(true));
    shown.set(true);
    await settle();

    await Wait.until(() => expect(context.count(MethodName.ChatRead)).toBe(1));
    expect(store().selectedConversationId()).toBeNull();
    expect(context.updates).toEqual([]);
    read.resolve(SampleData.chatOf("late"));
    await Wait.until(() => expect(store().selectedConversationId()).toBe("late"));
    expect(context.forgottenDocuments).toEqual([]);
  });

  describe("announcing replies", () => {
    const working = new Message("m9", "c1", 4, MessageAuthor.Provider, "m1", MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    const card = new Approval("ap9", "m9", SampleData.approval.kind, SampleData.approval.nativeKind, SampleData.approval.summary, null,
      SampleData.approval.options, SampleData.approval.status, null, SampleData.timestamp, null);
    const asked = [Resources.formatAsks("Codex · Work", "Run a command"), AnnouncementPoliteness.Polite, { key: `${Resources.approvalAskedKeyPrefix}ap9` }];
    const start = async (): Promise<() => unknown[][]> => {
      const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
      await Wait.until(() => expect(store().loaded()).toBe(true));
      shown.set(true);
      await Wait.until(() => expect(store().isHistoryLoaded("c1")).toBe(true));
      await settle();
      context.emit(EventName.MessageCreated, working.toJson());
      await Wait.until(() => expect(store().workingReplies().map(t => t.id)).toEqual(["m9"]));
      await settle();
      return () => announce.mock.calls.filter(t => [Resources.replyEndedKeyPrefix, Resources.approvalAskedKeyPrefix].some(u => String(t[2]?.key).startsWith(u)));
    };

    afterEach(() => vi.restoreAllMocks());

    it("says once, politely, that the teammate replied when a reply in the chat on screen ends, nothing while it streams, and what it asks when a card appears", async () => {
      const said = await start();
      context
        .emit(EventName.MessageUpdated, SampleData.withStatus(working, MessageStatus.Running, [SampleData.detail(0, DetailKind.Text, "Half a reply")]).toJson());
      context.emit(EventName.ApprovalCreated, card.toJson());
      await Wait.until(() => expect(store().pendingApprovals().map(t => t.id)).toContain("ap9"));
      await settle();
      const streaming = said();
      context
        .emit(EventName.MessageUpdated, SampleData.withStatus(working, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "A reply")]).toJson());
      await Wait.until(() => expect(store().workingReplies()).toEqual([]));
      await settle();

      expect(streaming).toEqual([asked]);
      expect(said().slice(1))
        .toEqual([[Resources.formatReplied("Codex · Work"), AnnouncementPoliteness.Polite, { key: `${Resources.replyEndedKeyPrefix}m9` }]]);
    });

    it.each([MessageStatus.Cancelled, MessageStatus.Failed])("says nothing, rather than that the teammate replied, when a reply in the chat on screen ends %s", async status => {
      const said = await start();
      context.emit(EventName.MessageUpdated, SampleData.withStatus(working, status).toJson());
      await Wait.until(() => expect(store().workingReplies()).toEqual([]));
      await settle();

      expect(said()).toEqual([]);
    });

    it("says what the teammate asks when a card appears in a reply of the chat on screen after the reply ended", async () => {
      const said = await start();
      context
        .emit(EventName.MessageUpdated, SampleData.withStatus(working, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "A reply")]).toJson());
      await Wait.until(() => expect(store().workingReplies()).toEqual([]));
      await settle();
      context.emit(EventName.ApprovalCreated, card.toJson());
      await Wait.until(() => expect(store().pendingApprovals().map(t => t.id)).toContain("ap9"));
      await settle();

      expect(said().slice(1)).toEqual([asked]);
    });

    it("says nothing for a card the store loads with the chat's working reply when the window starts", async () => {
      const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
      fixture.destroy();
      ChatStoreService.release(context);
      context.answer(MethodName.MessageListOpen, () => [working.toJson()]).answer(MethodName.ApprovalListPending, () => [card.toJson()]);
      shown.set(true);
      fixture = TestBed.createComponent(ConversationComponent);
      fixture.componentRef.setInput("instance", "c1");
      fixture.componentRef.setInput("title", "First");
      fixture.detectChanges();
      await Wait.until(() => expect(store().pendingApprovals().map(t => t.id)).toContain("ap9"));
      await Wait.until(() => expect(store().isHistoryLoaded("c1")).toBe(true));
      await settle();

      expect(announce.mock.calls.filter(t => String(t[2]?.key).startsWith(Resources.approvalAskedKeyPrefix))).toEqual([]);
    });

    it("says nothing for a card in an ended reply that the chat's approval list brings when its history loads", async () => {
      const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
      await Wait.until(() => expect(store().loaded()).toBe(true));
      shown.set(true);
      await Wait.until(() => expect(store().isHistoryLoaded("c1")).toBe(true));
      await Wait.until(() => expect(store().pendingApprovals().map(t => t.id)).toEqual([SampleData.approval.id]));
      await settle();

      expect([store().historyOf("c1")?.find(SampleData.approval.messageId)?.status, announce.mock.calls.filter(t => String(t[2]?.key).startsWith(Resources.approvalAskedKeyPrefix))])
        .toEqual([MessageStatus.Completed, []]);
    });

    it("says nothing when a reply ends while its chat's tab is hidden", async () => {
      const said = await start();
      shown.set(false);
      await settle();
      context.emit(EventName.MessageUpdated, SampleData.withStatus(working, MessageStatus.Completed).toJson());
      await Wait.until(() => expect(store().workingReplies()).toEqual([]));
      await settle();

      expect(said()).toEqual([]);
    });
  });

  describe("under forced colours and at 200% zoom", () => {
    it("keeps every control, state and focus ring in the conversation visible under forced colours", async () => {
      shown.set(true);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(2));
      await settle();
      await AccessibilityFixture.expectVisibleForcedAsync(element());
    });

    it("neither cuts, crosses nor loses a control in the conversation at 200% zoom", async () => {
      shown.set(true);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(2));
      await settle();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), async () => {
        element().style.height = "100vh";
        await settle();
      });
    });
  });

  describe("by keyboard and screen reader", () => {
    it("reaches every control in the conversation by keyboard, with a visible ring", async () => {
      shown.set(true);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(2));
      await settle();
      expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    });

    it("names every control, dialog, list and image in the conversation", async () => {
      shown.set(true);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(2));
      await settle();
      expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
    });
  });

});

describe("ConversationComponent's idle preload", () => {
  const idleTime: number = 50;

  afterEach(() => vi.unstubAllGlobals());

  it("loads the code languages replies use most once the window is idle, such as Python, before any reply shows one", async () => {
    const started = performance.now();
    const timings: string[] = [];
    const stamp = (what: string, at: number = performance.now()): string => `${what} at ${Math.round(at - started)} ms`;
    let idleSteps = 0;
    vi.stubGlobal("requestIdleCallback", (callback: IdleRequestCallback): number => {
      idleSteps += 1;
      const step = idleSteps;
      timings.push(stamp(`idle step ${step} asked`));
      return window.setTimeout(() => {
        timings.push(stamp(`idle step ${step} ran`));
        callback({ didTimeout: false, timeRemaining: () => idleTime });
        timings.push(stamp(`idle step ${step} returned`));
      });
    });
    vi.stubGlobal("cancelIdleCallback", (handle: number): void => window.clearTimeout(handle));
    const context = SampleData.createContext();
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(false).asReadonly() }]
    });
    const idle = TestBed.createComponent(ConversationComponent);
    idle.componentRef.setInput("instance", "c1");
    idle.componentRef.setInput("title", "First");
    idle.detectChanges();
    const highlighting = idle.debugElement.query(By.directive(HistoryComponent)).injector;
    const loaded = (): readonly string[] => Resources.preloadedCodeLanguages.filter(t => CodeHighlightingFixture.isLanguageLoaded(highlighting, t));
    const progress = (): number => idleSteps + loaded().length;
    const timeline = (): string => [...timings, `languages loaded: ${loaded().join(", ")}`, ...performance.getEntriesByType("resource")
      .filter(t => t.startTime >= started && new URL(t.name).pathname.endsWith(".js"))
      .map(t => `${stamp(`${new URL(t.name).pathname} fetch started`, t.startTime)}, ${stamp("ended", t.startTime + t.duration)}`), stamp("checked")].join("; ");
    try {
      for (let steps = progress(); !loaded().includes("python"); steps = progress())
        await Wait.until(() => expect(progress() > steps || loaded().includes("python"), timeline()).toBe(true), MarkdownWait.coldImport);
    }
    finally {
      idle.destroy();
      ChatStoreService.release(context);
    }
  }, 6 * MarkdownWait.coldImport.timeout);
});
