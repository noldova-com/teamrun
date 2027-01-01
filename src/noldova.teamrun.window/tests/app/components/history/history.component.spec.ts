/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval,
  ApprovalKind,
  ApprovalQuestion,
  ApprovalStatus,
  AttachmentContent,
  BackgroundTask,
  BackgroundTaskStatus,
  ChatFolderAttachParams,
  Chat,
  ChatRewoundPayload,
  ChatSearchHit,
  DetailEventPayload,
  DetailKind,
  EventName,
  FileChangeSummary,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDetail,
  MessagePage,
  MessagePageParams,
  MessageIdParams,
  MessageSender,
  MessageShape,
  MessageShapeListParams,
  MessageShapes,
  MessageStatus,
  MethodName,
  PermissionPayload,
  PermissionRisk,
  PlanStep,
  PlanStepStatus,
  Provenance,
  ProviderKind,
  QuestionAnswer,
  QuestionOption,
  ReplyPlan,
  ReplyUsage,
  SubAgent,
  SubAgentStatus,
  WrittenImageReadParams
} from "@noldova/teamrun.protocol";
import { ClipboardWriter, ThemeMode, VirtualListAlign, VirtualListComponent, VirtualListPosition } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";
import { userEvent } from "vitest/browser";

import { ArrivingMessage } from "../../../fixtures/arriving-message.fixture";
import { CoveredEdge } from "../../../fixtures/covered-edge.fixture";
import { CutText } from "../../../fixtures/cut-text.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { JoinedFilesCase } from "../../../fixtures/joined-files-case.fixture";
import { FooterFollowerCase } from "../../../fixtures/footer-follower-case.fixture";
import { HeaderChipLook } from "../../../fixtures/header-chip-look.fixture";
import { HistorySamples } from "../../../fixtures/history-samples.fixture";
import { FakeInlineTerminals, FakeRunStarter } from "../../../fixtures/fake-inline-terminals.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { JumpToLatest } from "../../../fixtures/jump-to-latest.fixture";
import { KitMessage } from "../../../fixtures/kit-message.fixture";
import { LeftChat } from "../../../fixtures/left-chat.fixture";
import { ListedPages } from "../../../fixtures/listed-pages.fixture";
import { LongHistory } from "../../../fixtures/long-history.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MessageGlyphs } from "../../../fixtures/message-glyphs.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { QuestionRowFixture } from "../../../fixtures/question-row.fixture";
import { ReplyEndSamples } from "../../../fixtures/reply-end-samples.fixture";
import { ReplyHistoryHost } from "../../../fixtures/reply-history-host.fixture";
import { ReplyRows } from "../../../fixtures/reply-rows.fixture";
import { ReplyTexts } from "../../../fixtures/reply-texts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RevealTrip } from "../../../fixtures/reveal-trip.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SteeredMessage } from "../../../fixtures/steered-message.fixture";
import { StepLine } from "../../../fixtures/step-line.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { WakeChat } from "../../../fixtures/wake-chat.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { HistoryComponent } from "../../../../src/app/components/history/history.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { AskedTasks } from "../../../../src/app/models/asked-tasks";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ReadingPosition } from "../../../../src/app/models/reading-position";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatTerminals } from "../../../../src/app/services/chat-terminals";
import { InlineTerminals } from "../../../../src/app/services/inline-terminals";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent", () => {
  const all = Array.from({ length: 5_000 }, (_, index) => new Message(`m${index}`, "c1", index, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], null, SampleData.timestamp, null, SampleData.timestamp));
  const second = new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp);
  const empty = new Chat("c3", "p1", "Empty", SampleData.timestamp, SampleData.timestamp);
  const others = [
    ...[0, 1].map(t => new Message(`n${t}`, "c2", t, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Other ${t}`)], null,
      SampleData.timestamp, null, SampleData.timestamp)),
    new Message("n2", "c2", 2, MessageAuthor.Provider, "n1", MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null)
  ];
  const chain = new Chat("c4", "p1", "Chain", SampleData.timestamp, SampleData.timestamp);
  const stopped = "The chain stopped after 4 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.";
  const replies = ["@Bob yours", "@Carol yours", "Done."].map((text, index) => new Message(`h${index}`, "c4", index, MessageAuthor.Provider, null,
    MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text), ...index === 0 ? [new MessageDetail(1, DetailKind.Note, stopped, { source: "handOff" }, SampleData.timestamp)] : []],
    SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp));
  const left = ["code", "long-code", "math", "image", "up", "inside", "plan", "cut-end", "cut-above", "agent", "step-end", "step-above", "step-inside", "step-goes", "step-tall",
    "step-later", "step-ended"].map(t => new Chat(`left-${t}`, "p1", `Left ${t}`, SampleData.timestamp, SampleData.timestamp));
  const leftMessages = left.flatMap(chat => Array.from({ length: 11 }, (_, index) => index % 2 === 0
    ? new Message(`${chat.id}-${index}`, chat.id, index, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], null,
      SampleData.timestamp, null, SampleData.timestamp)
    : new Message(`${chat.id}-${index}`, chat.id, index, MessageAuthor.Provider, `${chat.id}-${index - 1}`, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp)));
  const far = new Chat("far", "p1", "Far", SampleData.timestamp, SampleData.timestamp);
  const farPlan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Pending, null)], null);
  const farMessages = Array.from({ length: 400 }, (_, index) => index === 5
    ? new Message("far-5", far.id, 5, MessageAuthor.Provider, "far-4", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message 5\n\n${LeftChat.paragraphs(0)}`),
      new MessageDetail(1, DetailKind.Plan, "Plan", farPlan.toJson(), SampleData.timestamp), SampleData.detail(2, DetailKind.Text, LeftChat.paragraphs(60))],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp)
    : new Message(`far-${index}`, far.id, index, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], null,
      SampleData.timestamp, null, SampleData.timestamp));
  const farAgent = new Chat("far-agent", "p1", "Far agent", SampleData.timestamp, SampleData.timestamp);
  const farSubAgent = new SubAgent("tf", "Explore", "Find where plans are stored", "Haiku 5.5", SubAgentStatus.Completed, false, 14, 38200, 72000, "They're in the store.");
  const farAgentMessages = Array.from({ length: 400 }, (_, index) => index === 5
    ? new Message("far-agent-5", farAgent.id, 5, MessageAuthor.Provider, "far-agent-4", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message 5\n\n${LeftChat.paragraphs(0)}`),
      ...Array.from({ length: 60 }, (_, step) => new MessageDetail(step + 1, DetailKind.Command, "> ls\nout", { tool: "Bash", toolUseId: `f${step + 1}` }, SampleData.timestamp)),
      new MessageDetail(61, DetailKind.SubAgent, farSubAgent.description, farSubAgent.toJson(), SampleData.timestamp), SampleData.detail(62, DetailKind.Text, LeftChat.paragraphs(60))],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp)
    : new Message(`far-agent-${index}`, farAgent.id, index, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], null,
      SampleData.timestamp, null, SampleData.timestamp));
  const arrived: Message[] = [];
  const codeLines = Array.from({ length: 60 }, (_, index) => `const value${index} = ${index};`);
  let context: FakeWindowPartContext;
  let clock: FakeClock;
  let fixture: ComponentFixture<HistoryComponent>;

  const feed = new HistoryView(() => fixture, () => context);
  const listed = new ListedPages(() => [...all, ...others, ...replies, ...leftMessages, ...farMessages, ...farAgentMessages, ...arrived]);
  const trip = new RevealTrip(feed);

  beforeEach(() => {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [SampleData.conversation.toJson(), second.toJson(), empty.toJson(), chain.toJson(), ...left.map(t => t.toJson()), far.toJson(), farAgent.toJson()])
      .answer(MethodName.MessagePage, t => listed.pageOf(t))
      .answer(MethodName.MessageSummary, t => listed.summaryOf(t));
    context.changeSetting(Resources.showLastTextOnlySetting, false);
    ChatDetails.register(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, ChatStoreService.provider,
        { provide: ClockService, useValue: clock }, provideMarkdown(), provideCodeHighlighting(), CodeHighlightingFixture.sharedShiki]
    });
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.componentRef.setInput("chatId", "c1");
    feed.element().style.height = "600px";
    fixture.detectChanges();
  });

  afterEach(() => {
    feed.disconnect();
    arrived.splice(0);
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the list's own calls working while its trace can't read what it records, and skips what the list doesn't have", () => {
    const traced: Record<string, unknown> = {
      show: (row: number) => row + 1,
      scrollTop: () => {
        throw new Error("No scroll top");
      },
      state: () => {
        throw new Error("No state");
      }
    };
    const trace = feed.trace(traced);

    const shown = (traced["show"] as (row: number) => number)(4);

    expect([shown, "correct" in traced, trace.text().split("\n").map(t => t.replace(/^\d+ ms /, ""))]).toEqual([5, false, [
      "the trace skips scrollTo, which the list doesn't have", "the trace skips onScroll, which the list doesn't have", "the trace skips settle, which the list doesn't have",
      "the trace skips correct, which the list doesn't have", "the trace skips resolve, which the list doesn't have", "the trace skips measure, which the list doesn't have",
      "the trace skips receive, which the list doesn't have", "the trace couldn't record: Error: No scroll top"]]);
  });

  it("opens 5,000 messages at the newest, with scroll space for all of them, and reads and renders only the rows near the view", async () => {
    await feed.openAsync("c1");

    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await feed.settleAsync();
    const rendered = feed.element().querySelectorAll("nol-teamrun-history-message").length;
    expect(feed.store().history()?.length()).toBe(5_000);
    expect(feed.viewport()?.scrollHeight).toBeGreaterThan(4_000 * Resources.historyEstimate);
    expect(feed.rowOf(4_999)?.getAttribute("data-nol-row")).toBe("4999");
    expect(feed.reads()[0]).toBeNull();
    expect(Math.min(...feed.reads().map(t => t ?? Number.POSITIVE_INFINITY))).toBeGreaterThanOrEqual(4_700);
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThan(50);
    expect(feed.element().querySelector("[role=feed]")?.getAttribute("aria-label")).toBe("Messages");
    expect(feed.element().querySelector("[role=feed]")?.getAttribute("aria-busy")).toBe("false");
  });

  it("reads the rows above the newest while the reader is still at the bottom, and keeps the rows in view where they were", async () => {
    const earlier = new DeferredResponse();
    context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).beforeSequence === 4_950 ? earlier.promise : listed.pageOf(t));
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.offsetOf(4_999)).not.toBeNull());
    await Wait.until(() => expect(feed.reads()).toContain(4_950));
    await feed.settleAsync();
    const before = feed.offsetOf(4_999);

    earlier.resolve(listed.pageOf(new MessagePageParams("c1", 4_950, null, 50).toJson()));
    await Wait.until(() => expect(feed.store().history()?.find("m4900")?.sequence).toBe(4_900));
    await feed.settleAsync();

    expect(feed.offsetOf(4_999)).toBe(before);
  });

  it("opens at the position the store remembered for the conversation", async () => {
    feed.store().rememberPosition("c1", new ReadingPosition("m4900", 4_900, 0));
    await feed.openAsync("c1");

    await Wait.until(() => feed.expectAtTop(4_900));
    expect(feed.store().pendingPosition()).toBeNull();
    await feed.settleAsync();
    feed.expectAtTop(4_900);
    expect(feed.store().history()?.length()).toBe(5_000);
  });

  it("opens at a flag's message rather than at the place the person left the chat", { timeout: 2 * HistoryView.revealLimit }, async () => {
    feed.store().rememberPosition("c1", new ReadingPosition("m4900", 4_900, 0));
    feed.store().focusMessage(new MessageFocus("c1", "m4000", 4_000));
    await feed.openAsync("c1");

    await Wait.until(() => expect(Math.abs((feed.offsetOf(4_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1),
      { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect(Math.abs((feed.offsetOf(4_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1);
  });

  describe("Jump to latest", () => {
    const jump = new JumpToLatest(feed);

    it("reads the newest page first from a place whose window doesn't hold it, shows it in a new history at its end and follows it, never reading the old window's end", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();
      const opened = feed.store().history();
      const asked = context.requests.length;

      expect(jump.jumpButton()).not.toBeNull();
      jump.jumpButton()?.click();
      await Wait.until(() => expect(feed.store().history()).not.toBe(opened));
      await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
      await feed.settleAsync();

      expect(feed.pagesFrom(asked)[0]).toEqual(new MessagePageParams("c1", null, null, Resources.joinedRepliesReach, false, true));
      expect(feed.pagesFrom(asked).filter(t => !Object.isNull(t.beforeSequence) && t.beforeSequence > 2_700 && t.beforeSequence - t.limit < 4_650)).toEqual([]);
      expect(feed.pagesFrom(asked).filter(t => (t.beforeSequence ?? 0) > 4_950)).toEqual([]);
      expect(feed.store().history()?.holdsNewest()).toBe(true);
      jump.expectAtEnd();
      expect(jump.jumpButton()).toBeNull();
    });

    it("scrolls to the end it already holds without reading the newest page again, keeping its history", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openAboveEndAsync();
      const opened = feed.store().history();
      const asked = context.requests.length;

      expect(jump.jumpButton()).not.toBeNull();
      jump.jumpButton()?.click();
      await Wait.until(() => jump.expectAtEnd());
      await feed.settleAsync();

      expect(feed.pagesFrom(asked).filter(t => Object.isNull(t.beforeSequence) && Object.isNull(t.afterSequence))).toEqual([]);
      expect(feed.store().history()).toBe(opened);
      jump.expectAtEnd();
    });

    it("posts a newest page that failed, and lets the list scroll to the end of the window it has", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();
      const opened = feed.store().history();
      context.answer(MethodName.MessagePage, t => {
        const params = MessagePageParams.fromJson(t);
        if (Object.isNull(params.beforeSequence) && Object.isNull(params.afterSequence))
          throw new Error("The runtime stopped.");

        return listed.pageOf(t);
      });

      expect(jump.jumpButton()).not.toBeNull();
      jump.jumpButton()?.click();
      await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.text]))
        .toEqual([[Resources.formatNoticeKey(ChatAction.ShowLatest, "c1"), "The runtime stopped."]]));
      await Wait.until(() => jump.expectAtEnd());
      await feed.settleAsync();

      expect(feed.store().history()).toBe(opened);
      jump.expectAtEnd();
    });

    it("says nothing of a newest page that fails after its view is closed, also while another view holds the chat, and says so for the view opened again", {
      timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();
      const store = feed.store();
      onTestFinished(store.showConversation("c1"));
      const reads: DeferredResponse[] = [];
      context.answer(MethodName.MessagePage, t => {
        const params = MessagePageParams.fromJson(t);
        if (!Object.isNull(params.beforeSequence) || !Object.isNull(params.afterSequence))
          return listed.pageOf(t);
        const read = new DeferredResponse();
        reads.push(read);
        return read.promise;
      });
      const failures = (): (string | null)[] => context.shownNotices(Resources.chatActionFailedNotice).map(t => t.text);

      Required.of(jump.jumpButton()).click();
      await Wait.until(() => expect(reads.length).toBe(1));
      fixture.destroy();
      context.documentClosedListeners.forEach(t => t("c1"));
      fixture = TestBed.createComponent(HistoryComponent);
      fixture.componentRef.setInput("chatId", "c1");
      feed.element().style.height = "600px";
      store.focusMessage(new MessageFocus("c1", "m2500", 2_500));
      await feed.openAsync("c1");
      await Wait.until(() => expect(Math.abs((feed.offsetOf(2_500) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1),
        { timeout: HistoryView.revealLimit });
      await feed.settleAsync();
      reads[0]?.reject(new Error("The old read stopped."));
      await feed.settleAsync();
      const early = failures();
      Required.of(jump.jumpButton()).click();
      await Wait.until(() => expect(reads.length).toBe(2));
      reads[1]?.reject(new Error("The new read stopped."));
      await Wait.until(() => expect(failures().length).toBe(1));

      expect([early, failures()]).toEqual([[], ["The new read stopped."]]);
    });

    it("stays at a message shown after it was pressed, whose read ends before the newest page's", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();
      const opened = feed.store().history();
      const newest = new DeferredResponse();
      context.answer(MethodName.MessagePage, t => {
        const params = MessagePageParams.fromJson(t);
        return Object.isNull(params.beforeSequence) && Object.isNull(params.afterSequence) ? newest.promise : listed.pageOf(t);
      });

      Required.of(jump.jumpButton()).click();
      await feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m1000", "Message 1000", SampleData.timestamp, 1_000));
      const expectShown = (): void => expect(Math.abs((feed.offsetOf(1_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1);
      await Wait.until(expectShown, { timeout: HistoryView.revealLimit });
      newest.resolve(listed.pageOf(new MessagePageParams("c1", null, null, 50).toJson()));
      await feed.settleAsync();

      expect(feed.store().history()).toBe(opened);
      expectShown();
    });

    it("goes to the end when it is pressed while a message asked for earlier is still looked up", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();
      const found = new DeferredResponse();
      context.answer(MethodName.MessageSummary, () => found.promise);

      const showing = feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m1000", "Message 1000", SampleData.timestamp, 1_000));
      await Wait.until(() => expect(context.count(MethodName.MessageSummary)).toBe(1));
      Required.of(jump.jumpButton()).click();
      await Wait.until(() => jump.expectAtEnd(), { timeout: HistoryView.revealLimit });
      found.resolve(listed.summaryOf(new MessageIdParams("m1000").toJson()));
      await showing;
      await feed.settleAsync();

      expect(feed.store().focus()).toBeNull();
      jump.expectAtEnd();
    });

    it("goes to the end it still has to read when it is pressed before an earlier message is drawn", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openFarUpAsync();

      feed.store().focusMessage(new MessageFocus("c1", "m1000", 1_000));
      Required.of(jump.jumpButton()).click();
      await Wait.until(() => jump.expectAtEnd(), { timeout: HistoryView.revealLimit });
      await feed.settleAsync();

      expect(feed.store().focus()).toBeNull();
      jump.expectAtEnd();
    });

    it("goes to the end it already holds when it is pressed before an earlier message is drawn", { timeout: 2 * HistoryView.revealLimit }, async () => {
      await jump.openAboveEndAsync();

      feed.store().focusMessage(new MessageFocus("c1", "m1000", 1_000));
      Required.of(jump.jumpButton()).click();
      await Wait.until(() => jump.expectAtEnd(), { timeout: HistoryView.revealLimit });
      await feed.settleAsync();

      expect(feed.store().focus()).toBeNull();
      jump.expectAtEnd();
    });
  });

  it.each([
    ["a found", (): Promise<void> => feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "rewound", "An old answer", SampleData.timestamp, 1_000))],
    ["a flag's", (): Promise<void> => feed.store().showKeptAsync(new MessageFocus("c1", "rewound", 1_000))]
  ] as const)("keeps the reader's place and says so when %s message is gone from the chat, also with another message at its number", {
    timeout: 2 * HistoryView.revealLimit
  }, async (_, showAsync) => {
    await new JumpToLatest(feed).openFarUpAsync();
    const asked = context.requests.length;

    await showAsync();
    await feed.settleAsync();

    feed.expectAtTop(2_500);
    expect([feed.store().focus(), feed.pagesFrom(asked)]).toEqual([null, []]);
    expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.title, t.text]))
      .toEqual([[Resources.formatNoticeKey(ChatAction.ShowMessage, "c1"), Resources.chatActionTitles[ChatAction.ShowMessage], Resources.foundMessageGone]]);
  });

  it("remembers where the reader is and whether the feed follows its end, keeps it while the row in view is still loading, and forgets it where the feed follows its end from a row still loading", async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const remembered = vi.spyOn(feed.store(), "rememberPosition");

    feed.list().positionChange.emit(new VirtualListPosition(4_851, "m4851", 12));
    expect(remembered).toHaveBeenLastCalledWith("c1", new ReadingPosition("m4851", 4_851, 12, false));
    feed.list().positionChange.emit(new VirtualListPosition(4_999, "m4999", 40));
    expect(remembered).toHaveBeenLastCalledWith("c1", new ReadingPosition("m4999", 4_999, 40, false));
    feed.list().positionChange.emit(new VirtualListPosition(4_994, "m4994", 123, true));
    expect(remembered).toHaveBeenLastCalledWith("c1", new ReadingPosition("m4994", 4_994, 123, true));
    feed.list().positionChange.emit(new VirtualListPosition(1_000, null, 0));
    expect(remembered).toHaveBeenCalledTimes(3);
    feed.list().positionChange.emit(new VirtualListPosition(4_998, null, 0, true));
    expect(remembered).toHaveBeenLastCalledWith("c1", null);
    expect(remembered).toHaveBeenCalledTimes(4);
  });

  it("writes the reader's place 2 s after the last scroll, and once when the window closes or quits inside those 2 s", async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());

    feed.list().positionChange.emit(new VirtualListPosition(4_851, "m4851", 12));
    clock.advance(1_500);
    feed.list().positionChange.emit(new VirtualListPosition(4_850, "m4850", 4));
    clock.advance(1_500);
    expect(feed.written()).toEqual([]);
    clock.advance(500);
    await Wait.until(() => expect(feed.written()).toEqual([["m4850"]]));
    feed.list().positionChange.emit(new VirtualListPosition(4_800, "m4800", 0));
    clock.advance(1_000);
    for (const save of context.saves)
      await save();
    expect(feed.written()).toEqual([["m4850"], ["m4800"]]);
    clock.advance(2_000);
    await Promise.resolve();
    expect(feed.written()).toEqual([["m4850"], ["m4800"]]);
  });

  describe("a steered message", () => {
    const steering = new SteeredMessage(feed, () => context, arrived);

    it.each([true, false])("starts a new name row below a person's steer with only the last text shown: %s", async isLastTextOnly => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const reply = SteeredMessage.reply(MessageStatus.Completed, [
        SteeredMessage.command, SteeredMessage.text(2, "First part.", 8),
        new MessageDetail(3, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(20)), SteeredMessage.text(4, "Second part.", 36)
      ]);
      arrived.push(SteeredMessage.asked, reply, SteeredMessage.steer());
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("Second part.")).toBeDefined());

      const names = Required.of(steering.replyHost()).querySelectorAll(".nol-message-author:not(.steered-message *)");
      expect(names).toHaveLength(2);
      const first = names.item(0).getBoundingClientRect();
      const second = names.item(1).getBoundingClientRect();
      const ordinary = Required.of(feed.element().querySelector('[data-message-id="s0"] .nol-message-footer')).getBoundingClientRect();
      const steered = Required.of(steering.part(".nol-message-footer")).getBoundingClientRect();
      expect(first.left).toBeCloseTo(second.left, 1);
      expect(second.top - steered.top).toBeCloseTo(first.top - ordinary.top, 1);
      const times = [...Required.of(steering.replyHost()).querySelectorAll(".name-work .name-text")].map(t => t.textContent);
      expect(times).toEqual(["Worked for 11s", "Worked for 28s"]);
      expect(steering.shownParts(["First part."])).toEqual(["First part."]);
      expect(SteeredMessage.isAbove(names.item(0), steering.partOf("First part."))).toBe(true);
      expect(SteeredMessage.isAbove(steering.partOf("First part."), steering.steered())).toBe(true);
      expect(SteeredMessage.isAbove(steering.steered(), names.item(1))).toBe(true);
      expect(SteeredMessage.isAbove(names.item(1), steering.partOf("Second part."))).toBe(true);
    });

    it.each([true, false])("opens the three parts independently and copies only their own answers with last text only: %s", async isLastTextOnly => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const again = new Message("s3", "c3", 3, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "One more check.", { steeredInto: "s1" }, WakeChat.at(25))], null, WakeChat.at(25), null, WakeChat.at(25));
      const reply = SteeredMessage.reply(MessageStatus.Completed, [
        SteeredMessage.command, SteeredMessage.text(2, "First.", 8),
        new MessageDetail(3, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(15)), SteeredMessage.text(4, "Second.", 20),
        new MessageDetail(5, DetailKind.Command, "> ls\nnotes", { tool: "Bash" }, WakeChat.at(32)), SteeredMessage.text(6, "Third.", 36)
      ]);
      arrived.push(SteeredMessage.asked, reply, SteeredMessage.steer(), again);
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      const arrows = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(isLastTextOnly ? ".name-work .activity-toggle" : ".run-toggle")];
      const states = (): boolean[] => arrows().map(t => t.getAttribute("aria-expanded") === "true");
      await Wait.until(() => expect(states()).toEqual([false, false, false]));
      expect([...host.querySelectorAll(".name-work .name-text")].map(t => t.textContent)).toEqual(["Worked for 11s", "Worked for 13s", "Worked for 15s"]);
      const written = vi.spyOn(TestBed.inject(ClipboardWriter), "writeTextAsync").mockResolvedValue(true);
      const copies = [...host.querySelectorAll<HTMLElement>(".nol-message-copy:not(.steered-message *)")];
      expect(copies).toHaveLength(3);
      for (const [index, button] of copies.entries()) {
        button.click();
        await Wait.until(() => expect(written).toHaveBeenCalledTimes(index + 1));
      }
      expect(written.mock.calls.map(t => t[0])).toEqual(["First.", "Second.", "Third."]);
      for (const index of [1, 0, 2]) {
        Required.of(arrows()[index]).click();
        await Wait.until(() => expect(states()).toEqual([0, 1, 2].map(t => t === index)));
        Required.of(arrows()[index]).click();
        await Wait.until(() => expect(states()).toEqual([false, false, false]));
      }
    });

    it("dates each answer from its own steer when a later joined reply is compacting", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const at = (minute: number, seconds: number = 0): string => new Date(2026, 8, 10, 10, minute, seconds).toISOString();
      const from = (id: string, sequence: number, name: string, minute: number): Message =>
        new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Text, "Review the guide.", null, at(minute))], null, at(minute), null, at(minute), [], null, null, [],
          new MessageSender("chat-" + name, name, name));
      const steer = (id: string, sequence: number, target: string, minute: number, words: string): Message =>
        new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Text, words, { steeredInto: target }, at(minute))], null, at(minute), null, at(minute));
      const details = (start: number, minute: number, words: string): MessageDetail[] => [
        new MessageDetail(0, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, at(start, 10)),
        new MessageDetail(1, DetailKind.Command, "> ls\nnotes", { tool: "Bash" }, at(minute, 10)),
        new MessageDetail(2, DetailKind.Text, words, { answersPerson: true }, at(minute, 20))
      ];
      const first = steer("s2", 2, "s1", 14, "Check the build.");
      const second = steer("s4", 5, "s3", 23, "Check the links.");
      arrived.push(from("s0", 0, "Ada", 13),
        new Message("s1", "c3", 1, MessageAuthor.Provider, "s0", MessageStatus.Completed, details(13, 14, "The build passed."),
          SampleData.provenance, at(13), at(13), at(15)), first, from("later", 3, "Cy", 16),
        new Message("s3", "c3", 4, MessageAuthor.Provider, "later", MessageStatus.Running, details(16, 23, "The links work."),
          SampleData.provenance, at(16), at(16), null), second, from("s5", 6, "Bob", 24),
        new Message("s6", "c3", 7, MessageAuthor.Provider, "s5", MessageStatus.Pending, [], SampleData.provenance, at(24), null, null));
      await steering.openAsync();
      context.emit(EventName.ReplyCompactionStarted, new MessageIdParams("s3").toJson());
      const root = feed.element();
      await Wait.until(() => expect(root.innerText).toContain(Resources.compactingLabel));
      await Wait.until(() => expect(root.innerText).toContain("The links work."));
      expect([...root.querySelectorAll(".nol-message-author:not(.steered-message *)")].filter(t => t.getBoundingClientRect().height > 0)).toHaveLength(3);
      const arrows: HTMLElement[] = [];
      for (const [id, sent, words] of [["s1", first, "The build passed."], ["s3", second, "The links work."]] as const) {
        const host = Required.of(root.querySelector(`[data-message-id="${id}"]`));
        const row = Required.of(host.querySelector(":scope > nol-message"));
        const author = Required.of(row.querySelector(".nol-message-author"));
        const avatar = Required.of(row.querySelector(".nol-avatar"));
        const time = Required.of(row.querySelector(".nol-message-time"));
        const prompt = Required.of(host.querySelector(".steered-message"));
        const text = Required.of([...row.querySelectorAll(".nol-markdown-view")].find(t => t.textContent?.trim() === words));
        expect(time.getAttribute("datetime")).toBe(sent.createdAt);
        expect(time.textContent).toBe(prompt.querySelector(".nol-message-time")?.textContent);
        for (const part of [author, avatar, time]) {
          expect(part.getBoundingClientRect().height).toBeGreaterThan(0);
          expect(SteeredMessage.isAbove(prompt, part) && SteeredMessage.isAbove(part, text)).toBe(true);
        }
        arrows.push(Required.of(row.querySelector<HTMLElement>(".name-work .activity-toggle")));
      }
      const states = (): boolean[] => arrows.map(t => t.getAttribute("aria-expanded") === "true");
      expect(states()).toEqual([false, false]);
      for (const arrow of arrows) {
        arrow.click();
        await Wait.until(() => expect(states()).toEqual(arrows.map(t => t === arrow)));
        arrow.click();
        await Wait.until(() => expect(states()).toEqual([false, false]));
      }
    });

    it("shows the last text of a text-only part and opens the earlier text above the steer", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, [
        SteeredMessage.text(0, "Looking.", 2), SteeredMessage.text(1, "Found it.", 8), SteeredMessage.text(2, "Fixed it.", 36)
      ]), SteeredMessage.steer());
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("Fixed it.")).toBeDefined());
      const earlier = Required.of(steering.replyHost()?.querySelector(".earlier-section"));
      expect(steering.shownParts(["Looking.", "Found it."])).toEqual(["Found it."]);
      Required.of(earlier.querySelector<HTMLElement>(".name-work .activity-toggle")).click();
      await Wait.until(() => expect(steering.shownParts(["Looking.", "Found it."])).toEqual(["Looking.", "Found it."]));
    });

    it("keeps a textless part's last step behind its own arrow above the steered message", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, [
        SteeredMessage.command, SteeredMessage.text(2, "Second part.", 36)
      ]), SteeredMessage.steer());
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("Second part.")).toBeDefined());
      const earlier = Required.of(steering.replyHost()?.querySelector(".earlier-section"));
      const arrow = Required.of(earlier.querySelector<HTMLElement>(".name-work .activity-toggle"));
      expect(arrow.getAttribute("aria-expanded")).toBe("false");
      expect(earlier.querySelector(".nol-message-part-line .activity-label, .run-toggle")).toBeNull();
      arrow.click();
      await Wait.until(() => expect(SteeredMessage.isAbove(earlier.querySelector(".run-toggle"), steering.steered())).toBe(true));
    });

    it("leaves only the continuation active and gives the completed part its own Copy", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, SteeredMessage.ended.details), SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelectorAll(".name-work .activity-dot")).toHaveLength(1));
      expect(host.querySelectorAll(".earlier-section :is(.activity-dot, .cancel)")).toHaveLength(0);
      expect(host.querySelectorAll(".cancel")).toHaveLength(1);
      expect(host.querySelectorAll(".earlier-section .nol-message-copy:not(.steered-message *)")).toHaveLength(1);
      expect(host.querySelectorAll(".stats-button")).toHaveLength(0);
    });

    it.each([true, false])("joins the next reply and its Copy to the last part with last text only: %s", async isLastTextOnly => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer(), WakeChat.reply("s3", 3, "s0", "Follow-up.", 43, 5, []));
      await steering.openAsync();
      await Wait.until(() => expect(feed.element().textContent).toContain("Follow-up."));
      const host = Required.of(steering.replyHost());
      const copies = [...host.querySelectorAll<HTMLElement>(".nol-message-copy:not(.steered-message *)")];
      const written = vi.spyOn(TestBed.inject(ClipboardWriter), "writeTextAsync").mockResolvedValue(true);
      expect(copies).toHaveLength(2);
      Required.of(copies.at(-1)).click();
      await Wait.until(() => expect(written).toHaveBeenCalledTimes(1));
      expect(written.mock.calls[0]?.[0]).toBe("Second part.\n\nFollow-up.");
      expect(host.querySelectorAll(".stats-button")).toHaveLength(1);
      expect(host.querySelectorAll(".earlier-section .stats-button")).toHaveLength(0);
      expect(feed.element().querySelectorAll('[data-message-id="s3"] .nol-message-author')).toHaveLength(0);
    });

    it("stops the working reply that joined the last part of a finished steered reply", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Build" }, WakeChat.at(43));
      const plan = new MessageDetail(1, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Check the links.").toJson(), WakeChat.at(44));
      const follow = new Message("s3", "c3", 3, MessageAuthor.Provider, "s1", MessageStatus.Running, [wake, plan],
        SampleData.provenance, WakeChat.at(43), WakeChat.at(43), null);
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer(), follow);
      context.answer(MethodName.MessageCancel, () => follow.withStatus(MessageStatus.Cancelled, WakeChat.at(45)).toJson());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelector(".cancel")).not.toBeNull());
      expect(feed.element().querySelectorAll(".cancel")).toHaveLength(1);
      expect(host.querySelector(".earlier-section .cancel")).toBeNull();
      Required.of(host.querySelector<HTMLElement>(".cancel")).click();
      await Wait.until(() => expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(follow.id).toJson()));
    });

    it("places an urgent teammate message after the last detail without starting another part", async () => {
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.urgent("s1", 38));
      await steering.openAsync();
      await Wait.until(() => expect(steering.urgentRow()).not.toBeNull());
      expect(SteeredMessage.isAbove(steering.partOf("Second part."), steering.urgentRow())).toBe(true);
      expect(steering.replyHost()?.querySelector(".earlier-section")).toBeNull();
    });

    it.each([true, false])("keeps the joined group above the steer with last text only: %s", async isLastTextOnly => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const before = WakeChat.reply("before", 1, "s0", "Already here.", 0, 1, []);
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Build" }, WakeChat.at(1));
      const plan = new MessageDetail(2, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Check the links.").toJson(), WakeChat.at(6));
      const answer = new MessageDetail(3, DetailKind.Text, "First part.", { answersPerson: true }, WakeChat.at(8));
      const details = [wake, SteeredMessage.command, plan, answer];
      const reply = (status: MessageStatus): Message => new Message("s1", "c3", 2, MessageAuthor.Provider, "before", status, [...details],
        SampleData.provenance, WakeChat.at(1), WakeChat.at(1), status === MessageStatus.Running ? null : WakeChat.at(40));
      arrived.push(SteeredMessage.asked, before, reply(MessageStatus.Running));
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("First part.")).toBeDefined());
      await feed.settleAsync();
      const position = (): DOMRect => Required.of(steering.partOf("First part.")).getBoundingClientRect();
      const names = (): Element[] => [...feed.element().querySelectorAll(".nol-message-author:not(.steered-message *)")]
        .filter(t => t.getBoundingClientRect().height > 0 && SteeredMessage.isAbove(t, steering.partOf("First part.")));
      const initial = position();
      const stops = (): Element[] => [...feed.element().querySelectorAll(".cancel")].filter(t => t.getBoundingClientRect().width > 0);
      expect(stops()).toHaveLength(1);
      const count = names().length;
      const first = Required.of(feed.element().querySelector('[data-message-id="before"]'));
      const time = first.querySelector(".nol-message-time")?.textContent;
      if (isLastTextOnly)
        expect(first.querySelector(".name-text")?.textContent).toContain("1 task finished");
      await steering.updateAsync(SteeredMessage.steer().withSequence(3), EventName.MessageCreated);
      await feed.settleAsync();
      expect(names()).toHaveLength(count);
      expect(stops()).toHaveLength(1);
      expect(steering.replyHost()?.querySelector(".cancel")).toBe(stops()[0]);
      expect(first.querySelector(".nol-message-time")?.textContent).toBe(time);
      expect(Math.abs(position().top - initial.top)).toBeLessThan(1);
      expect(Math.abs(position().left - initial.left)).toBeLessThan(1);
      details.push(SteeredMessage.text(4, "Second part.", 36));
      await steering.updateAsync(reply(MessageStatus.Completed), EventName.MessageUpdated);
      await feed.settleAsync();
      if (isLastTextOnly) {
        expect(first.querySelector(".name-text")?.textContent).toContain("1 task finished");
        Required.of(first.querySelector<HTMLElement>(".name-work .activity-toggle")).click();
        await Wait.until(() => expect(steering.replyHost()?.querySelector(".earlier-section .run-toggle")).not.toBeNull());
      }
      const written = vi.spyOn(TestBed.inject(ClipboardWriter), "writeTextAsync").mockResolvedValue(true);
      Required.of(first.querySelector<HTMLElement>(".nol-message-copy")).click();
      await Wait.until(() => expect(written.mock.calls[0]?.[0]).toBe("Already here.\n\nFirst part."));
    });

    it("leaves a joined reply's visible answer out of the live step above it", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const before = WakeChat.reply("before", 1, "s0", "Already here.", 0, 1, [SteeredMessage.text(0, "Looking.", 0)]);
      const command = new MessageDetail(0, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "list" }, WakeChat.at(3));
      const result = new MessageDetail(1, DetailKind.Note, "file.txt", { toolUseId: "list", isError: false }, WakeChat.at(4));
      const answer = new MessageDetail(2, DetailKind.Text, "First part.", { answersPerson: true }, WakeChat.at(8));
      arrived.push(SteeredMessage.asked, before, new Message("s1", "c3", 2, MessageAuthor.Provider, "before", MessageStatus.Running,
        [command, result, answer], SampleData.provenance, WakeChat.at(1), WakeChat.at(1), null));
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("First part.")).toBeDefined());
      await feed.settleAsync();
      expect(feed.element().querySelectorAll(".activity-step-title")).toHaveLength(0);
      expect(feed.element().textContent?.split("First part.")).toHaveLength(2);
    });

    it("turns the last live sentence into an answer in one frame without moving the joined row above it", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const before = WakeChat.reply("before", 1, "s0", "Already here.", 0, 1, []);
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Build" }, WakeChat.at(1));
      const plan = new MessageDetail(2, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Check the links.").toJson(), WakeChat.at(6));
      const sentence = "I found two broken links.";
      arrived.push(SteeredMessage.asked, before, new Message("s1", "c3", 2, MessageAuthor.Provider, "before", MessageStatus.Running,
        [wake, SteeredMessage.command, plan, SteeredMessage.text(3, sentence, 8)], SampleData.provenance, WakeChat.at(1), WakeChat.at(1), null));
      await steering.openAsync();
      const live = (): HTMLElement | null => steering.replyHost()?.querySelector<HTMLElement>(".activity-step-title") ?? null;
      await Wait.until(() => expect(live()?.textContent).toContain(sentence));
      await feed.settleAsync();
      const places = new Set<string>();
      const heights: number[] = [];
      const centers: number[] = [];
      const states: string[] = [];
      const observe = (): Element | null => {
        const first = feed.element().querySelector('[data-message-id="before"]');
        const answer = steering.partOf(sentence);
        const step = live();
        const line = answer?.querySelector<HTMLElement>(".nol-markdown-paragraph") ?? step;
        const state = [step?.textContent?.trim(), answer?.textContent?.trim(), steering.steered()?.textContent?.includes("Keep it short.")].join("|");
        if (states.at(-1) !== state)
          states.push(state);
        const fixed = first?.querySelectorAll(".nol-message-author, .nol-markdown-view, .name-text");
        places.add([...fixed ?? []].map(t => {
          const box = t.getBoundingClientRect();
          return [box.left, box.top].join();
        }).join());
        const edges = VisibleText.edgesOf(Required.of(line));
        heights.push(edges.baseline - edges.capitals);
        centers.push((edges.baseline + edges.capitals) / 2);
        return first;
      };
      await feed.paintedAsync(async () => {
        await steering.updateAsync(SteeredMessage.steer().withSequence(3), EventName.MessageCreated);
        await feed.settleAsync();
      }, observe);
      expect(states).toEqual([sentence + "||", "|" + sentence + "|true"]);
      expect(places.size).toBe(1);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
      expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
    });

    it("keeps the continuation visible when the steered reply itself joined an earlier one", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const before = WakeChat.reply("before", 1, "s0", "Already here.", 0, 1, []);
      arrived.push(SteeredMessage.asked, before, SteeredMessage.ended.withSequence(2), SteeredMessage.steer().withSequence(3));
      await steering.openAsync();
      await Wait.until(() => expect(steering.steered()).not.toBeNull());
      const following = [...feed.element().querySelectorAll(".nol-message-author:not(.steered-message *)")]
        .filter(t => SteeredMessage.isAbove(steering.steered(), t) && t.getBoundingClientRect().height > 0);
      expect(following).toHaveLength(1);
      expect(SteeredMessage.isAbove(following[0], steering.partOf("Second part."))).toBe(true);
    });

    const joinedWake = (hasNote: boolean): Message => {
      const before = WakeChat.reply("before", 1, "s0", "Already here.", 0, 1, [])
        .withProvenance(SampleData.provenance.withUsage(new ReplyUsage(101, 21, null, null)));
      arrived.push(SteeredMessage.asked, before);
      if (hasNote)
        arrived.push(new Message("n2", "c3", 2, MessageAuthor.TeamRun, null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Note, "The build started.", { source: "laterVersion" }, WakeChat.at(1))],
          null, WakeChat.at(1), null, WakeChat.at(1)));
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Build" }, WakeChat.at(2));
      const plan = new MessageDetail(2, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Check the links.").toJson(), WakeChat.at(6));
      const answer = new MessageDetail(3, DetailKind.Text, "First part.", { answersPerson: true }, WakeChat.at(8));
      const reply = new Message("s1", "c3", arrived.length, MessageAuthor.Provider, "before", MessageStatus.Completed,
        [wake, SteeredMessage.command, plan, answer, SteeredMessage.text(4, "Second part.", 36)],
        SampleData.provenance.withUsage(new ReplyUsage(203, 42, null, null)),
        WakeChat.at(2), WakeChat.at(2), WakeChat.at(40));
      arrived.push(reply);
      return SteeredMessage.steer().withSequence(arrived.length);
    };

    it.each([5, 20])("shows a joined reply's running task only on the part where it started at %s seconds", async seconds => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const task = new BackgroundTask("b1", "c3", "s1", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(seconds), null, "");
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
      const steer = joinedWake(false);
      arrived.push(steer);
      await steering.openAsync();
      const first = Required.of(feed.element().querySelector('[data-message-id="before"]'));
      await Wait.until(() => expect(feed.element().querySelector(".nol-teamrun-running-tasks")).not.toBeNull());
      await feed.settleAsync();
      expect(feed.element().querySelectorAll(".nol-teamrun-running-tasks")).toHaveLength(1);
      const owner = seconds < 12 ? first : steering.replyHost();
      expect(owner?.querySelector(".nol-teamrun-running-tasks")?.textContent?.trim()).toBe("1 task running");
      if (seconds > 12)
        expect(first.querySelector(".name-text")?.textContent).toContain("Worked for");
    });

    it("keeps a task on each side of a joined steer and a later reply's task below it", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const task = (id: string, reply: string, seconds: number): BackgroundTask =>
        new BackgroundTask(id, "c3", reply, "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(seconds), null, "");
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task("b1", "s1", 5), task("b2", "s1", 20), task("b3", "later", 45)]));
      const steer = joinedWake(false);
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Check" }, WakeChat.at(42));
      arrived.push(steer, WakeChat.reply("later", 4, "s1", "Checked.", 42, 5, [wake]));
      await steering.openAsync();
      await Wait.until(() => expect(feed.element().textContent).toContain("Checked."));
      await feed.settleAsync();
      expect([...feed.element().querySelectorAll(".nol-teamrun-running-tasks")].map(t => t.textContent?.trim()))
        .toEqual(["1 task running", "2 tasks running"]);
    });

    it.each([5, 20])("keeps the time worked and the range of the work line above a steer while a task runs and after it, with a task at %s seconds", async seconds => {
      context.changeSetting(Resources.showLastTextOnlySetting, false);
      const steer = joinedWake(false);
      arrived[0] = WakeChat.sent("s0", 0, "Check the build.", 0, WakeChat.fromChat("c2", "alice", "Alice"));
      arrived.unshift(WakeChat.reply("head", 0, "asked", "I started the build.", 0, 1, []));
      arrived.push(steer);
      arrived.forEach((message, index) => arrived[index] = message.withSequence(index));
      clock.advance(180_000);
      await steering.openAsync();
      await feed.settleAsync();
      const line = (): Element => Required.of(feed.element().querySelector("nol-teamrun-work-line"));
      const time = (): string => Required.of(line().querySelector(".work-time")?.textContent);
      const label = (): string => Required.of(line().querySelector(".sent-toggle")?.textContent);
      const initial = [label(), time()];
      expect(label()).toMatch(/worked for/i);
      const task = new BackgroundTask("b1", "c3", "s1", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(seconds), null, "");
      context.emit(EventName.BackgroundTaskUpdated, task.toJson());
      await Wait.until(() => expect(BackgroundTaskStoreService.of(context).runningOf("c3")).toHaveLength(1));
      await feed.settleAsync();
      expect([label(), time()]).toEqual(initial);
      context.emit(EventName.BackgroundTaskUpdated, task.withEnd(BackgroundTaskStatus.Completed, 0, WakeChat.at(130)).toJson());
      await Wait.until(() => expect(BackgroundTaskStoreService.of(context).finishedOf("c3")).toHaveLength(1));
      await feed.settleAsync();
      expect([label(), time()]).toEqual(initial);
    });

    it("opens only the running tasks counted by each joined chip", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const tasks = [5, 20].map(seconds => new BackgroundTask("task" + seconds, "c3", "s1", "codex", "npm test",
        BackgroundTaskStatus.Running, null, WakeChat.at(seconds), null, ""));
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
      const steer = joinedWake(false);
      arrived.push(steer);
      await steering.openAsync();
      const buttons = (): HTMLButtonElement[] => [...feed.element().querySelectorAll<HTMLButtonElement>(".nol-teamrun-running-tasks button")];
      await Wait.until(() => expect(buttons()).toHaveLength(2));
      const store = BackgroundTaskStoreService.of(context);
      expect(buttons().map(button => {
        button.click();
        return store.asked();
      })).toEqual(tasks.map(task => new AskedTasks("c3", [task.id], task.id)));
    });

    it("reads earlier files for a joined group that crosses the first page before a steer", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const steer = joinedWake(false);
      const count = Resources.messagePageSize + 2;
      const earlier = Array.from({ length: count }, (_, i) => WakeChat.reply("past" + i, i + 1, "s0", "Earlier.", 0, 1, []));
      earlier[0] = Required.of(earlier[0]).withFiles([new FileChangeSummary("earlier.ts", "update", 1, 1, true)]);
      arrived.splice(1, 0, ...earlier);
      arrived.push(steer);
      arrived.forEach((reply, index) => arrived[index] = reply.withSequence(index));
      await steering.openAsync();
      await Wait.until(() => expect(feed.element().querySelector(".reply-files")).not.toBeNull());
      const card = Required.of(feed.element().querySelector(".reply-files"));
      expect(SteeredMessage.isAbove(steering.partOf("First part."), card)).toBe(true);
      expect(SteeredMessage.isAbove(card, steering.steered())).toBe(true);
      const toggle = Required.of(feed.element().querySelector<HTMLButtonElement>(".reply-files button.header"));
      if (toggle.getAttribute("aria-expanded") === "false")
        toggle.click();
      await Wait.until(() => expect(feed.element().querySelector(".reply-files .path")?.textContent).toContain("earlier.ts"));
    });

    it.each([
      new JoinedFilesCase(true, false, false),
      new JoinedFilesCase(false, false, false),
      new JoinedFilesCase(true, true, true),
      new JoinedFilesCase(true, true, false),
      new JoinedFilesCase(false, true, true),
      new JoinedFilesCase(false, true, false)
    ])("keeps the earlier files card still when steering a running reply (last text only $onlyLast, received $received, answered $answered)",
      async ({ onlyLast, received, answered }) => {
        context.changeSetting(Resources.showLastTextOnlySetting, onlyLast);
        const steer = joinedWake(false);
        arrived[1] = Required.of(arrived[1]).withFiles([new FileChangeSummary("before.ts", "update", 1, 1, true)]);
        const reply = Required.of(arrived[2]);
        const ending = answered ? { ending: "failed: The disk is full", reason: "The disk is full" } : {};
        const failed = [{ name: "Bob", status: MessageStatus.Failed, text: null, ...ending }];
        const wake = received ? new MessageDetail(0, DetailKind.Note, "Received.", { source: "wakeReceived", wakeChatId: "c2", wakeReplies: failed }, WakeChat.at(2))
          : Required.of(reply.details[0]);
        const running = reply.withStatus(MessageStatus.Running, null).withDetails([wake]);
        arrived[2] = running;
        await feed.showAsync("c3");
        const card = (): Element => Required.of(feed.element().querySelector(".reply-files"));
        await Wait.until(() => expect(card().checkVisibility()).toBe(true));
        await feed.settleAsync();
        const top = card().getBoundingClientRect().top;
        await steering.updateAsync(steer, EventName.MessageCreated);
        await Wait.until(() => expect(steering.steered()).not.toBeNull());
        await feed.settleAsync();
        const afterSteer = card().getBoundingClientRect().top;
        await steering.updateAsync(running.withDetails([wake, SteeredMessage.text(1, "After the steer.", 36)]), EventName.MessageUpdated);
        await Wait.until(() => expect(feed.element().textContent).toContain("After the steer."));
        await feed.settleAsync();
        const afterText = card().getBoundingClientRect().top;
        expect(Math.abs(afterSteer - top)).toBeLessThan(1);
        expect(Math.abs(afterText - top)).toBeLessThan(1);
        const cards = feed.element().querySelectorAll(".reply-files");
        expect(cards).toHaveLength(1);
        expect(cards[0]?.closest("[data-message-id]")?.getAttribute("data-message-id")).toBe("before");
        expect(SteeredMessage.isAbove(cards[0], steering.steered())).toBe(true);
        if (!onlyLast && received && !answered) {
          const line = feed.element().querySelector("nol-teamrun-wake-line");
          expect(SteeredMessage.isAbove(cards[0], line)).toBe(true);
          expect(SteeredMessage.isAbove(line, steering.steered())).toBe(true);
        }
      });

    it.each([true, false])("keeps each joined reply's files on its side of a steer with last text only: %s", async onlyLast => {
      context.changeSetting(Resources.showLastTextOnlySetting, onlyLast);
      const steer = joinedWake(false);
      for (const index of [1, 2]) {
        const reply = Required.of(arrived[index]);
        arrived[index] = reply.withFiles([new FileChangeSummary(reply.id + ".ts", "update", 1, 1, true)]);
      }
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("First part.")).toBeDefined());
      await feed.settleAsync();
      const top = (): number => Required.of(steering.partOf("First part.")).getBoundingClientRect().top;
      const before = top();
      await steering.updateAsync(steer, EventName.MessageCreated);
      await feed.settleAsync();
      expect(Math.abs(top() - before)).toBeLessThan(1);
      const cards = [...feed.element().querySelectorAll(".reply-files")];
      expect(cards).toHaveLength(2);
      expect(SteeredMessage.isAbove(cards[0], steering.steered())).toBe(true);
      expect(SteeredMessage.isAbove(steering.steered(), cards[1])).toBe(true);
      for (const card of cards) {
        const toggle = Required.of(card.querySelector<HTMLButtonElement>("button.header"));
        if (toggle.getAttribute("aria-expanded") === "false")
          toggle.click();
      }
      await Wait.until(() => expect([...feed.element().querySelectorAll(".reply-files .path")].map(t => t.textContent?.trim()))
        .toEqual(["before.ts", "s1.ts"]));
    });

    it("counts the joined reply's usage only in the last part's stats", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const steer = joinedWake(false);
      arrived.push(steer);
      await steering.openAsync();
      const inputs: string[] = [];
      for (const id of ["before", "s1"]) {
        const button = Required.of(feed.element().querySelector<HTMLElement>(`[data-message-id="${id}"] .stats-button`));
        button.click();
        await Wait.until(() => expect(document.querySelector(".stats-rows")).not.toBeNull());
        const row = [...document.querySelectorAll(".stats-rows .stats-row")].find(t => t.querySelector("dt")?.textContent === Resources.tokensInLabel);
        inputs.push(Required.of(row).querySelector("dd")?.textContent?.trim() ?? String.empty);
        button.click();
        await Wait.until(() => expect(document.querySelector(".stats-rows")).toBeNull());
      }
      expect(inputs).toEqual(["101", "203"]);
    });

    it.each([true, false])("keeps a joined answer after a note line still across a steer with last text only: %s", async onlyLast => {
      context.changeSetting(Resources.showLastTextOnlySetting, onlyLast);
      const steer = joinedWake(true);
      await steering.openAsync();
      await Wait.until(() => expect(steering.partOf("First part.")).toBeDefined());
      await feed.settleAsync();
      const top = (): number => Required.of(steering.partOf("First part.")).getBoundingClientRect().top;
      const before = top();
      await steering.updateAsync(steer, EventName.MessageCreated);
      await feed.settleAsync();
      expect(feed.element().textContent).toContain("The build started.");
      expect(steering.replyHost()?.querySelector(".earlier-section .nol-message-author:not(.steered-message *)")).toBeNull();
      expect(Math.abs(top() - before)).toBeLessThan(1);
    });

    it("keeps a task that began before the steer beside the first name only", async () => {
      const running = new BackgroundTask("b1", "c3", "s1", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(5), null, "");
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelectorAll(".nol-teamrun-running-tasks")).toHaveLength(1));
      expect(host.querySelector(".earlier-section .nol-teamrun-running-tasks")?.textContent?.trim()).toBe("1 task running");
      expect(host.querySelector(".earlier-section .name-text")?.textContent).toBe("Worked for 11s");
    });

    it("keeps a running agent and command above a steer and one reply Stop below it", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const agent = new SubAgent("a1", "Explore", "Search the code", null, SubAgentStatus.Running, true, null, null, null);
      const details = [
        new MessageDetail(0, DetailKind.SubAgent, "Search the code", agent.toJson(), WakeChat.at(2)),
        new MessageDetail(1, DetailKind.Command, "> npm test", { itemType: "commandExecution", status: "inProgress" }, WakeChat.at(4)),
        SteeredMessage.text(2, "Checking.", 16),
        new MessageDetail(3, DetailKind.Command, "> ls", { tool: "Bash" }, WakeChat.at(17), 0)
      ];
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, details), SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      const earlier = Required.of(host.querySelector<HTMLElement>(".earlier-section"));
      const checkAgent = (): void => {
        expect(host.querySelectorAll(".nol-teamrun-running-tasks")).toHaveLength(1);
        expect(earlier.querySelector(".nol-teamrun-running-tasks")?.textContent?.trim()).toBe("1 agent running");
        expect(earlier.querySelector(".cancel")).toBeNull();
        expect(host.querySelectorAll(".cancel")).toHaveLength(1);
        expect(SteeredMessage.isAbove(steering.steered(), host.querySelector(".cancel"))).toBe(true);
      };
      await Wait.until(checkAgent);
      Required.of(earlier.querySelector<HTMLElement>(".name-work .activity-toggle")).click();
      await Wait.until(() => expect(earlier.querySelector(".run-toggle")).not.toBeNull());
      Required.of(earlier.querySelector<HTMLElement>(".run-toggle")).click();
      const command = (): Element | null => earlier.querySelector('.call[data-step="1"]');
      await Wait.until(() => expect(command()?.querySelector(".running-dot")).toBeInstanceOf(HTMLElement));
      expect(earlier.textContent).not.toContain("Stopped");
      details[1] = new MessageDetail(1, DetailKind.Command, "> npm test", { itemType: "commandExecution", status: "completed" }, WakeChat.at(4));
      await steering.updateAsync(SteeredMessage.reply(MessageStatus.Completed, details), EventName.MessageUpdated);
      await Wait.until(() => expect(command()?.querySelector(".running-dot")).toBeNull());
      checkAgent();
      expect([host.querySelector(":scope > nol-message .name-text"), earlier.querySelector(".name-text")?.textContent])
        .toEqual([null, expect.stringContaining("Worked for")]);
      expect(command()).not.toBeNull();
      expect(earlier.textContent).not.toContain("Stopped");
      const cancel = vi.spyOn(feed.store(), "cancel").mockResolvedValue(true);
      Required.of(host.querySelector<HTMLElement>(".cancel")).click();
      expect(cancel).toHaveBeenCalledExactlyOnceWith("s1");
    });

    it.each([false, true])("keeps an opened command body when a steer arrives with last text only: %s", async isLastTextOnly => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const details = [
        new MessageDetail(0, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b0" }, WakeChat.at(2)),
        new MessageDetail(1, DetailKind.Note, "file.txt", { toolUseId: "b0", isError: false }, WakeChat.at(3)),
        SteeredMessage.text(2, "Found it.", 6)
      ];
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, details));
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      if (isLastTextOnly)
        Required.of(host.querySelector<HTMLElement>(".name-work .activity-toggle")).click();
      await Wait.until(() => expect(host.querySelector(".run-toggle")).not.toBeNull());
      Required.of(host.querySelector<HTMLElement>(".run-toggle")).click();
      await Wait.until(() => expect(host.textContent).toContain("file.txt"));
      await feed.settleAsync();

      await steering.updateAsync(SteeredMessage.steer(), EventName.MessageCreated);
      await feed.settleAsync();
      const first = Required.of(host.querySelector(".earlier-section"));
      expect(first.querySelector(".run-toggle")?.getAttribute("aria-expanded")).toBe("true");
      expect(first.textContent).toContain("file.txt");
    });

    it.each([true, false])("keeps independent shell output per part when the steer arrives before completion: %s", async isEarly => {
      context.changeSetting(Resources.showLastTextOnlySetting, false);
      const fakes = new FakeInlineTerminals();
      const starter = new FakeRunStarter();
      starter.sessions = ["session-1", "session-1"];
      const terminals = ChatTerminals.provide(context, feed.store(), null,
        () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
      try {
        const first = SteeredMessage.text(0, "```bash\nls\n```", 3);
        const last = SteeredMessage.text(1, "```bash\npwd\n```", 16);
        const completed = SteeredMessage.reply(MessageStatus.Completed, [first, last]);
        arrived.push(SteeredMessage.asked, isEarly ? SteeredMessage.reply(MessageStatus.Running, [first]) : completed);
        await steering.openAsync();
        const host = Required.of(steering.replyHost());
        const runs = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".nol-code-block-run")];
        const outputs = (): Element[] => [...host.querySelectorAll("nol-teamrun-inline-terminal")];
        const runFirstAsync = async (): Promise<void> => {
          await Wait.until(() => expect(runs()).toHaveLength(2), MarkdownWait.coldImport);
          Required.of(runs()[0]).click();
          await Wait.until(() => expect(outputs()).toHaveLength(1));
        };
        if (!isEarly)
          await runFirstAsync();
        await steering.updateAsync(SteeredMessage.steer(), EventName.MessageCreated);
        if (isEarly) {
          await Wait.until(() => expect(host.querySelector(".earlier-section .nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);
          expect(runs()).toHaveLength(0);
          await steering.updateAsync(completed, EventName.MessageUpdated);
          await runFirstAsync();
        }
        await Wait.until(() => expect(host.querySelector(".earlier-section nol-teamrun-inline-terminal")).not.toBeNull());
        await Wait.until(() => expect(runs()).toHaveLength(2));
        await feed.settleAsync();
        expect(outputs()).toHaveLength(1);
        expect(outputs()[0]?.closest(".earlier-section")).not.toBeNull();

        Required.of(runs()[1]).click();
        await Wait.until(() => expect(starter.runs).toHaveLength(2));
        await Wait.until(() => expect(outputs().map(t => t.closest(".earlier-section"))).toEqual([null]));
      } finally {
        await terminals.removeAsync();
      }
    });

    it("keeps the text in view while a steer arrives and either name opens or closes", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const text = Array.from({ length: 70 }, (_, index) => `Paragraph ${index}.`).join("\n\n");
      const reply = SteeredMessage.reply(MessageStatus.Running, [new MessageDetail(0, DetailKind.Text, text, { answersPerson: true }, WakeChat.at(2)), SteeredMessage.command]);
      arrived.push(SteeredMessage.asked, reply);
      await steering.openAsync();
      const original = Required.of(steering.replyHost()?.querySelector<HTMLElement>(".name-work .activity-toggle"));
      original.click();
      const reading = (): Element | undefined => [...Required.of(steering.replyHost()).querySelectorAll("p")].find(t => t.textContent?.trim() === "Paragraph 30.");
      await Wait.until(() => expect(reading()).toBeDefined());
      await feed.settleAsync();
      const view = Required.of(feed.viewport());
      view.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      view.scrollTop += feed.insideOf(reading()) - 100;
      await Wait.until(() => expect(Math.abs(feed.insideOf(reading()) - 100)).toBeLessThan(1));
      await feed.settleAsync();
      const top = feed.insideOf(reading());
      expect(top).toBeGreaterThan(0);
      expect(top).toBeLessThan(view.clientHeight);
      await steering.updateAsync(SteeredMessage.steer(), EventName.MessageCreated);
      await feed.settleAsync();
      expect(Math.abs(feed.insideOf(reading()) - top)).toBeLessThan(1);
      await steering.updateAsync(SteeredMessage.reply(MessageStatus.Completed, [...reply.details,
        new MessageDetail(2, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(20)), SteeredMessage.text(3, "Done.", 36)]), EventName.MessageUpdated);
      await feed.settleAsync();
      const arrows = Required.of(steering.replyHost()).querySelectorAll<HTMLElement>(".name-work .activity-toggle");
      expect(arrows).toHaveLength(2);
      expect([...arrows].map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
      for (const arrow of arrows)
        for (const opened of arrow === arrows.item(0) ? [false, true] : [true, false]) {
          arrow.click();
          await feed.settleAsync();
          expect(arrow.getAttribute("aria-expanded")).toBe(String(opened));
          expect(Math.abs(feed.insideOf(reading()) - top)).toBeLessThan(1);
        }
    });

    it("shows inside the running reply where it went in, at the reply's end and then before the part written after it, and not as its own row", async () => {
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, [SteeredMessage.text(0, "First part.", 2), SteeredMessage.command]));
      await steering.openAsync();

      await steering.updateAsync(SteeredMessage.steer(), EventName.MessageCreated);
      await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));
      expect(steering.steered()?.classList.contains("nol-message-column")).toBe(true);
      expect([SteeredMessage.isAbove(steering.partOf("First part."), steering.steered()),
        SteeredMessage.isAbove(steering.steered(), steering.replyHost()?.querySelector(".nol-message-footer:not(.steered-message *, .earlier-section *)"))]).toEqual([true, true]);
      expect([steering.ownRow("s1"), steering.ownRow("s2")]).toEqual([steering.replyHost(), null]);
      expect([...feed.element().querySelectorAll(".nol-markdown-view")].filter(t => t.textContent?.trim() === "Keep it short." && t.getClientRects().length > 0))
        .toHaveLength(1);

      await steering.updateAsync(SteeredMessage.reply(MessageStatus.Running, [SteeredMessage.text(0, "First part.", 2), SteeredMessage.command,
        SteeredMessage.text(2, "Second part.", 36)]), EventName.MessageUpdated);
      await Wait.until(() => expect(steering.partOf("Second part.")).toBeDefined());
      expect([SteeredMessage.isAbove(steering.steered(), steering.partOf("Second part.")),
        SteeredMessage.isAbove(steering.partOf("Second part."), steering.replyHost()?.querySelector(".nol-message-footer:not(.steered-message *, .earlier-section *)"))])
        .toEqual([true, true]);
    });

    it("shows inside the ended reply after the chat opens again, with its file, between its steps and the part written after it, with the next message below the reply", async () => {
      const file = new MessageAttachment("notes.txt", "text/plain", 12, "D:/data/attachments/c3/notes.txt");
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer([file]), SteeredMessage.thanks);
      await steering.openAsync();

      await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));
      expect(steering.steered()?.textContent).toContain("notes.txt");
      const thanksRow = feed.element().querySelector('nol-teamrun-history-message[data-message-id="s3"]');
      expect([SteeredMessage.isAbove(steering.steered(), steering.partOf("Second part.")),
        SteeredMessage.isAbove(steering.partOf("Second part."), steering.replyHost()?.querySelector(".nol-message-footer:not(.steered-message *, .earlier-section *)")),
        SteeredMessage.isAbove(steering.replyHost(), thanksRow)])
        .toEqual([true, true, true]);
      expect([steering.ownRow("s1"), steering.ownRow("s2")]).toEqual([steering.replyHost(), null]);
    });

    it("shows an urgent message from another chat where the reply read it, not where it was sent, as a line with its sender and Urgent, and hides the reply that waited for it", async () => {
      const late = new Message("s4", "c3", 4, MessageAuthor.User, null, MessageStatus.Completed, [SteeredMessage.text(0, "Thanks.", 50)], null, WakeChat.at(50), null,
        WakeChat.at(50));
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.urgent("s1", 12), SteeredMessage.readElsewhere(), late);
      await steering.openAsync();

      await Wait.until(() => expect(steering.urgentRow()).not.toBeNull());
      const row = steering.urgentRow();
      expect([SteeredMessage.isAbove(steering.partOf("First part."), row), SteeredMessage.isAbove(row, steering.partOf("Second part."))]).toEqual([true, true]);
      expect(steering.replyHost()?.querySelectorAll(".nol-message-author")).toHaveLength(1);
      expect([row?.querySelector(".reply-urgent")?.textContent?.trim(), row?.textContent?.includes("Bob")]).toEqual([`${Resources.timeJoint}${Resources.urgentChip}`, true]);
      expect(feed.element().querySelector('nol-teamrun-history-message[data-message-id="s3"]')).toBeNull();
      expect(feed.element().textContent).not.toContain("The running reply read this message.");

      const written = vi.spyOn(TestBed.inject(ClipboardWriter), "writeTextAsync").mockResolvedValue(true);
      steering.replyHost()?.querySelector<HTMLElement>(".nol-message-copy:not(.steered-message *)")?.click();
      await Wait.until(() => expect(written).toHaveBeenCalledTimes(1));
      expect(written.mock.calls[0]?.[0]).toContain("Second part.");
      expect(written.mock.calls[0]?.[0]).not.toContain("The running reply read this message.");
    });

    it("takes no space with its own row, so the gap after its reply is the one between any two rows", async () => {
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer(), SteeredMessage.thanks);
      await steering.openAsync();

      await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));
      const between = steering.messageBox("s1").top - steering.messageBox("s0").bottom;
      expect(between).toBeGreaterThanOrEqual(0);
      expect(Math.abs(steering.messageBox("s3").top - steering.messageBox("s1").bottom - between)).toBeLessThan(0.5);
    });

    it("keeps a person's Copy and Rewind on it, Rewind before Copy, and shows its image as a preview, not as a file", async () => {
      const shot = new MessageAttachment("shot.png", "image/png", 2048, "D:/data/attachments/c3/shot.png");
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer([shot]), SteeredMessage.thanks);
      await steering.openAsync();

      await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));
      expect([steering.part(".nol-message-copy")?.getAttribute("aria-label"), steering.part(".nol-teamrun-rewind")?.getAttribute("aria-label")])
        .toEqual(["Copy message", Resources.rewindLabel]);
      expect([steering.partBox(".nol-message-copy").width > 0, steering.partBox(".nol-teamrun-rewind").right <= steering.partBox(".nol-message-copy").left])
        .toEqual([true, true]);
      await Wait.until(() => expect(steering.partBox("nol-teamrun-image-preview").height).toBeGreaterThan(0));
      expect(steering.part(".nol-message-attachment")).toBeNull();
    });

    it.each([true, false])("lists files from both parts once under the final part, with stored summaries: %s", async hasSummaries => {
      const edit = (sequence: number, path: string, seconds: number): MessageDetail =>
        new MessageDetail(sequence, DetailKind.FileChange, "Changed files", { changes: [{ path, kind: "update", diff: "@@ -1 +1 @@\n-old\n+new" }] }, WakeChat.at(seconds));
      const reply = SteeredMessage.reply(MessageStatus.Completed, [
        edit(0, "first.ts", 2), SteeredMessage.text(1, "First.", 6), edit(2, "last.ts", 18), SteeredMessage.text(3, "Last.", 20)
      ]);
      const paths = ["first.ts", "last.ts"];
      arrived.push(SteeredMessage.asked, reply.withFiles(hasSummaries ? paths.map(t => new FileChangeSummary(t, "update", 1, 1, true)) : null),
        SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelectorAll(".reply-files")).toHaveLength(1));
      expect(host.querySelector(".earlier-section .reply-files")).toBeNull();
      const toggle = Required.of(host.querySelector<HTMLButtonElement>(".reply-files button.header"));
      if (toggle.getAttribute("aria-expanded") === "false")
        toggle.click();
      await Wait.until(() => expect([...host.querySelectorAll(".reply-files .path")].map(t => t.textContent?.trim())).toEqual(paths));
    });

    it("shows each question and a pending permission only where it was asked across two steers", async () => {
      const question = (id: string, seconds: number): Approval => new Approval(id, "s1", ApprovalKind.Question, "AskUserQuestion", "Which name?", null,
        SampleData.approval.options, ApprovalStatus.Pending, null, WakeChat.at(seconds), null,
        [new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
      const permission = new Approval("p1", "s1", ApprovalKind.Permission, "files.read", "Read the folder?",
        new PermissionPayload("files", null, PermissionRisk.Medium, []).toJson(),
        SampleData.approval.options, ApprovalStatus.Pending, null, WakeChat.at(32), null);
      const answered = question("q1", 4).withDecision("yes", WakeChat.at(8), [new QuestionAnswer("name", [], "Atlas")]);
      context.answer(MethodName.ApprovalList, () => [answered, question("q2", 18), permission].map(t => t.toJson()));
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, [
        SteeredMessage.text(0, "First.", 2), SteeredMessage.text(1, "Second.", 15), SteeredMessage.text(2, "Third.", 30)
      ]), SteeredMessage.steer(), SteeredMessage.said("s3", 3, "Check again.", 25));
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      const ids = (part: Element): (string | null)[] => [...part.querySelectorAll("[data-nol-teamrun-approval]")].map(t => t.getAttribute("data-nol-teamrun-approval"));
      await Wait.until(() => expect(ids(host)).toEqual(["q1", "q2", "p1"]));
      expect([...host.querySelectorAll(".earlier-section")].map(ids)).toEqual([["q1"], ["q2"]]);
    });

    it("keeps Show stats on the final part after the panel opens", async () => {
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      Required.of(host.querySelector<HTMLElement>(".stats-button")).click();
      await Wait.until(() => expect(document.querySelectorAll("nol-teamrun-reply-stats")).toHaveLength(1));
      await feed.settleAsync();
      expect(host.querySelector(".earlier-section .stats-button")).toBeNull();
      expect(host.querySelectorAll(".stats-button")).toHaveLength(1);
      expect(document.querySelectorAll("nol-teamrun-reply-stats")).toHaveLength(1);
    });

    it.each(["switching chats", "scrolling away"])("restores each part's opened commands and question draft after %s", async action => {
      context.changeSetting(Resources.showLastTextOnlySetting, false);
      const question = (id: string, seconds: number): Approval => new Approval(id, "s1", ApprovalKind.Question, "AskUserQuestion", "Which name?", null,
        SampleData.approval.options, ApprovalStatus.Pending, null, WakeChat.at(seconds), null,
        [new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
      context.answer(MethodName.ApprovalList, () => [question("q1", 6), question("q2", 24)].map(t => t.toJson()));
      const count = action === "scrolling away" ? 80 : 0;
      for (let index = 0; index < count; index++)
        arrived.push(WakeChat.asked("earlier-" + index, index, "Earlier message " + index, index - count));
      arrived.push(SteeredMessage.asked.withSequence(count), SteeredMessage.reply(MessageStatus.Running, [SteeredMessage.command,
        new MessageDetail(2, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(20)), SteeredMessage.text(3, "Done.", 36)]).withSequence(count + 1),
        SteeredMessage.steer().withSequence(count + 2));
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      const runs = (): HTMLElement[] => [...Required.of(steering.replyHost()).querySelectorAll<HTMLElement>(".run-toggle")];
      const drafts = (): HTMLInputElement[] => [...Required.of(steering.replyHost()).querySelectorAll<HTMLInputElement>(".nol-teamrun-question-other")];
      await Wait.until(() => expect(drafts()).toHaveLength(2));
      expect(runs()).toHaveLength(2);
      for (const run of runs())
        run.click();
      for (const [index, field] of drafts().entries())
        Object.assign(field, { value: index === 0 ? "Atlas" : "Orion" }).dispatchEvent(new Event("input"));
      await feed.settleAsync();
      expect(runs().map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
      if (action === "scrolling away") {
        feed.list().reveal(0, VirtualListAlign.Start);
        await Wait.until(() => expect(host.isConnected).toBe(false), { timeout: HistoryView.revealLimit });
        feed.list().reveal(count + 1, VirtualListAlign.Start);
        await Wait.until(() => expect(steering.replyHost()).not.toBeNull(), { timeout: HistoryView.revealLimit });
      }
      else {
        await feed.showAsync("c2");
        await Wait.until(() => expect(host.isConnected).toBe(false));
        await steering.openAsync();
      }
      await Wait.until(() => expect(drafts().map(t => t.value)).toEqual(["Atlas", "Orion"]));
      expect(runs().map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
    });

    it("still offers to move a live command above a steer to the background", async () => {
      const provider = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      context.answer(MethodName.ProviderKindList, () => [provider.toJson()]);
      context.changeSetting(Resources.showLastTextOnlySetting, false);
      const build = new MessageDetail(0, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "tool-1", movable: true }, WakeChat.at(2));
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, [build, SteeredMessage.text(1, "Checking.", 16)]), SteeredMessage.steer());
      await steering.openAsync();
      context.emit(EventName.ProviderKindsChanged, null);
      const first = Required.of(steering.replyHost()?.querySelector(".earlier-section"));
      const toggle = first.querySelector<HTMLElement>(".run-toggle");
      if (toggle?.getAttribute("aria-expanded") === "false")
        toggle.click();
      await Wait.until(() => expect(first.querySelector(".step-move")).not.toBeNull());
    });

    it("waits for the whole reply to end before marking an unanswered send above the steer as unsent", async () => {
      const details = [SendSteps.call(0, "teamrun_send_message", { chat_id: "c9", text: "@Bob check the release" }, WakeChat.at(3)),
        SteeredMessage.text(1, "Checking.", 16)];
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, details), SteeredMessage.steer());
      await steering.openAsync();
      await feed.settleAsync();
      const errors = (): NodeListOf<Element> => Required.of(steering.replyHost()).querySelectorAll(".earlier-section .reply-error-text");
      expect(errors()).toHaveLength(0);
      await steering.updateAsync(SteeredMessage.reply(MessageStatus.Completed, details), EventName.MessageUpdated);
      await Wait.until(() => expect(errors()).toHaveLength(1));
    });

    it("keeps the current checklist step above the steer until the reply ends", async () => {
      const plan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.InProgress, "Reading the code")], null);
      const details = [new MessageDetail(0, DetailKind.Plan, "Plan", plan.toJson(), WakeChat.at(4)), SteeredMessage.text(1, "Checking.", 16)];
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, details), SteeredMessage.steer());
      await steering.openAsync();
      const earlier = Required.of(steering.replyHost()?.querySelector(".earlier-section"));
      Required.of(earlier.querySelector<HTMLElement>(".reply-plan .header")).click();
      await Wait.until(() => expect(earlier.querySelector(".nol-plan-spinner")).not.toBeNull());
      await steering.updateAsync(SteeredMessage.reply(MessageStatus.Completed, details), EventName.MessageUpdated);
      await Wait.until(() => expect(earlier.querySelector(".nol-plan-spinner")).toBeNull());
      expect(earlier.textContent).toContain("Read the code");
    });

    it.each([true, false])("flashes only the part holding the linked plan, before the steer: %s", async isEarlier => {
      const plan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Completed, null)], null);
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, [SteeredMessage.text(0, "First.", 2),
        new MessageDetail(1, DetailKind.Plan, "Plan", plan.toJson(), WakeChat.at(isEarlier ? 4 : 20)), SteeredMessage.text(2, "Last.", 36)]), SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelector(".reply-plan")).not.toBeNull());
      feed.store().showPlan(new MessageFocus("c3", "s1", 1, true));
      await Wait.until(() => {
        fixture.detectChanges();
        expect(feed.flashing()).toEqual([host.querySelector(isEarlier ? ".earlier-section > nol-message" : ":scope > nol-message")]);
      });
    });

    it.each(["step", "text"])("opens and flashes only the earlier part for a %s hit", async kind => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const details = [
        SteeredMessage.text(0, "Finding links.", 2), SteeredMessage.command, SteeredMessage.text(2, "Found two.", 8),
        new MessageDetail(3, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(16)), SteeredMessage.text(4, "Fixed.", 20)
      ];
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, details), SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      const arrows = (): (string | null)[] => [...host.querySelectorAll(".name-work .activity-toggle")].map(t => t.getAttribute("aria-expanded"));
      await Wait.until(() => expect(arrows()).toEqual(["false", "false"]));

      feed.store().focusMessage(new MessageFocus("c3", "s1", 1, false, kind === "step" ? 1 : null, kind === "text" ? "Finding links" : null));
      await Wait.until(() => {
        fixture.detectChanges();
        expect(arrows()).toEqual(["true", "false"]);
        expect(feed.flashing()).toEqual([host.querySelector(".earlier-section > nol-message")]);
      });
      expect(steering.shownParts(["Finding links."])).toEqual(["Finding links."]);
    });

    it("counts a task that woke a reply only above the steer", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const wake = new MessageDetail(0, DetailKind.Note, "Finished.", { source: "wake", command: "Build" }, WakeChat.at(1));
      arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, [
        wake, SteeredMessage.command, SteeredMessage.text(2, "Done.", 8), SteeredMessage.text(3, "Checked.", 18)
      ]), SteeredMessage.steer());
      await steering.openAsync();
      const host = Required.of(steering.replyHost());
      await Wait.until(() => expect(host.querySelector(".earlier-section .name-text")?.textContent).toContain("1 task finished"));
      expect([...host.querySelectorAll(".name-text")].filter(t => t.textContent?.includes("1 task finished"))).toHaveLength(1);
    });

    it("flashes inside the reply it went into, in view, when a search hit or a focus names it, and not its hidden row", async () => {
      arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer(), SteeredMessage.thanks);
      await steering.openAsync();
      await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));

      feed.store().focusMessage(new MessageFocus("c3", "s2", 2));
      await Wait.until(() => {
        fixture.detectChanges();
        expect(feed.flashing()).toEqual([steering.steered()]);
      });
      const view = feed.viewport()?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
      const shown = steering.steered()?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
      expect([shown.top >= view.top - 0.5, shown.bottom <= view.bottom + 0.5]).toEqual([true, true]);
    });

    describe("with only a reply's last text shown", () => {
      const command = (sequence: number, seconds: number): MessageDetail =>
        new MessageDetail(sequence, DetailKind.Command, "> pwd\n/work", { tool: "Bash" }, WakeChat.at(seconds));
      const ran = [new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b1" }, WakeChat.at(5)),
        new MessageDetail(2, DetailKind.Note, "file.txt", { toolUseId: "b1", isError: false }, WakeChat.at(6))];
      const texts = ["First part.", "Yes, short.", "Second part.", "Yes, in blue.", "Last part."];
      const [first, short, second, blue, last] = [SteeredMessage.text(0, "First part.", 2), SteeredMessage.text(3, "Yes, short.", 16), SteeredMessage.text(5, "Second part.", 24),
        SteeredMessage.text(6, "Yes, in blue.", 32), SteeredMessage.text(8, "Last part.", 38)];
      const other = SteeredMessage.said("s3", 3, "And in blue?", 28);
      const openNameAsync = async (): Promise<void> => {
        for (const arrow of feed.element().querySelectorAll<HTMLElement>(".name-work .activity-toggle"))
          arrow.click();
        await fixture.whenStable();
        fixture.detectChanges();
      };

      beforeEach(() => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
      });

      it("keeps each answer to a person's message under it while the reply runs and after it ends, beside each part's last text, and folds the rest", async () => {
        arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Running, [first, ...ran]));
        await steering.openAsync();
        await steering.updateAsync(SteeredMessage.steer(), EventName.MessageCreated);
        await Wait.until(() => expect(steering.steered()?.textContent).toContain("Keep it short."));
        const before = steering.shownParts(texts);

        await steering.updateAsync(SteeredMessage.reply(MessageStatus.Running, [first, ...ran, short]), EventName.MessageUpdated);
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["First part.", "Yes, short."]));
        const liveSteps = (): readonly string[] => [...feed.element().querySelectorAll(".activity-step-title")].map(t => t.textContent.trim());
        expect([SteeredMessage.isAbove(steering.steered(), steering.partOf("Yes, short.")), liveSteps()]).toEqual([true, []]);

        await steering.updateAsync(SteeredMessage.reply(MessageStatus.Running, [first, ...ran, short, command(4, 20), second]), EventName.MessageUpdated);
        await Wait.until(() => expect(liveSteps()).toEqual(["Second part."]));
        await steering.updateAsync(other, EventName.MessageCreated);
        await steering.updateAsync(SteeredMessage.reply(MessageStatus.Running, [first, ...ran, short, command(4, 20), second, blue, command(7, 34)]),
          EventName.MessageUpdated);
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["First part.", "Yes, short.", "Second part.", "Yes, in blue."]));

        await steering.updateAsync(SteeredMessage.reply(MessageStatus.Completed, [first, ...ran, short, command(4, 20), second, blue, command(7, 34), last]),
          EventName.MessageUpdated);
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["First part.", "Yes, short.", "Second part.", "Yes, in blue.", "Last part."]));
        expect(before).toEqual(["First part."]);

        await openNameAsync();
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(texts));
      });

      it("shows an answer once when two messages went in before it or when it's also the reply's last text, after the chat opens again", async () => {
        arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, [first, ...ran, SteeredMessage.text(3, "Yes, short.", 36)]),
          SteeredMessage.steer(), other);
        await steering.openAsync();

        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["First part.", "Yes, short."]));
        expect([...steering.replyHost()?.querySelectorAll(".nol-markdown-view") ?? []].filter(t => t.textContent?.trim() === "Yes, short." && t.checkVisibility())).toHaveLength(1);
      });

      it("skips a text that counts as empty for the answer, and keeps no text for another teammate's urgent message", async () => {
        context.changeSetting(Resources.emptyRepliesSetting, ["."]);
        const details = [first, ...ran, SteeredMessage.text(3, ".", 16), command(4, 20), second, blue, command(7, 34), last];
        arrived.push(SteeredMessage.asked, SteeredMessage.reply(MessageStatus.Completed, details), SteeredMessage.steer());
        await steering.openAsync();
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["First part.", "Second part.", "Last part."]));

        await steering.updateAsync(SteeredMessage.urgent("s1", 12), EventName.MessageUpdated);
        await Wait.until(() => expect(steering.shownParts(texts)).toEqual(["Last part."]));
      });
    });
  });

  it("draws a note line in the reply before it across the message steered into that reply, and shows that reply when a search hit names the note", async () => {
    const steering = new SteeredMessage(feed, () => context, arrived);
    arrived.push(SteeredMessage.asked, SteeredMessage.ended, SteeredMessage.steer(), new Message("n3", "c3", 3, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "The lake detour is marked.", { source: "laterVersion" }, SampleData.timestamp)], null, SampleData.timestamp, null, SampleData.timestamp));
    await steering.openAsync();
    const line = (): HTMLElement | null => steering.replyHost()?.querySelector<HTMLElement>("nol-teamrun-usage-hand-off-line") ?? null;
    await Wait.until(() => expect([steering.steered()?.textContent.includes("Keep it short."), line()?.textContent?.includes("The lake detour is marked.")]).toEqual([true, true]));
    const reveal = vi.spyOn(VirtualListComponent.prototype, "reveal");

    feed.store().focusMessage(new MessageFocus("c3", "n3", 3));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(reveal.mock.calls[0]?.[0]).toBe(1);
    });
    expect(feed.element().querySelectorAll("nol-teamrun-usage-hand-off-line").length).toBe(1);
  });

  describe("a message that arrives in a chat on screen", () => {
    const incoming = new ArrivingMessage(feed);

    it("shows its header and its whole text first, then its slots after a paint, each part once, with the feed at its end at each part and the row's height settled after the last part", async () => {
      const view = await incoming.openShownAsync();
      const { held } = ArrivingMessage.holdSlots();
      const { states, texts } = incoming.record();

      context.emit(EventName.MessageCreated, ArrivingMessage.arriving([ArrivingMessage.runningStep, SampleData.detail(1, DetailKind.Text, "Message 5000")]).toJson());
      await Wait.until(() => expect(ArrivingMessage.partsOf(incoming.slot())).toBe("1 1 0"));
      const text = await incoming.measureAsync(view);
      held.shift()?.();
      await Wait.until(() => expect(ArrivingMessage.partsOf(incoming.slot())).toBe("1 1 1"));
      const whole = await incoming.measureAsync(view);
      for (let frame = 0; frame < 5; frame++)
        await HistoryView.renderedFrameAsync();
      const after = await incoming.measureAsync(view);

      expect({
        states: states.filter(t => !t.startsWith("0 ")),
        growsAtLastPart: text.height < whole.height,
        atEnd: [text.atEnd, whole.atEnd, after.atEnd],
        settled: after.height - whole.height,
        texts: [...texts],
        shown: incoming.textsOf(),
        waiting: held.length
      }).toEqual({ states: ["1 1 0", "1 1 1"], growsAtLastPart: true, atEnd: [true, true, true], settled: 0, texts: ["Message 5000"], shown: ["Message 5000"], waiting: 0 });
    });

    it("keeps a change that comes before its slots show, showing it once", async () => {
      await incoming.openShownAsync();
      const { held } = ArrivingMessage.holdSlots();

      context.emit(EventName.MessageCreated, ArrivingMessage.arriving([ArrivingMessage.runningStep, SampleData.detail(1, DetailKind.Text, "Message 5000")]).toJson());
      await Wait.until(() => expect(ArrivingMessage.partsOf(incoming.slot())).toBe("1 1 0"));
      context.emit(EventName.MessageUpdated, ArrivingMessage.arriving([ArrivingMessage.runningStep, SampleData.detail(1, DetailKind.Text, "Message 5000, changed")]).toJson());
      await feed.settleAsync();
      held.shift()?.();
      await Wait.until(() => expect(ArrivingMessage.partsOf(incoming.slot())).toBe("1 1 1"));

      await Wait.until(() => expect(incoming.textsOf()).toEqual(["Message 5000, changed"]));
    });

    it("stops waiting to show its slots when the chat closes first", async () => {
      await incoming.openShownAsync();
      const { held, stopped } = ArrivingMessage.holdSlots();

      context.emit(EventName.MessageCreated, ArrivingMessage.arriving([SampleData.detail(0, DetailKind.Text, "Message 5000")]).toJson());
      await Wait.until(() => expect(ArrivingMessage.partsOf(incoming.slot())).toBe("1 1 0"));
      const before = stopped.length;
      fixture.destroy();

      expect([held.length, before, stopped]).toEqual([1, 0, [1]]);
    });

    it("shows a row read from the history whole when it first renders", async () => {
      const partial: string[] = [];
      feed.observe(new MutationObserver(records => {
        for (const added of records.flatMap(t => [...t.addedNodes]))
          if (added instanceof HTMLElement)
            for (const row of [added, ...added.querySelectorAll<HTMLElement>("nol-teamrun-history-message")].filter(t => t.matches("nol-teamrun-history-message")))
              if (Object.isNull(row.querySelector("nol-markdown-view")))
                partial.push(row.closest("[data-nol-row]")?.getAttribute("data-nol-row") ?? "?");
      }), { childList: true, subtree: true });

      await incoming.openShownAsync();

      expect([partial, feed.element().querySelectorAll("nol-teamrun-history-message").length > 0]).toEqual([[], true]);
    });
  });

  describe("a chat left and opened again", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 400;
    const picture = canvas.toDataURL("image/png");
    const leaving = new LeftChat(feed, () => context, arrived);

    it.each([
      { kind: "a code block", conversationId: "left-code", text: `Here it is:\n\n\`\`\`ts\n${codeLines.slice(0, 8).join("\n")}\n\`\`\``, isImage: false,
        isSettled: (row: HTMLElement) => !Object.isNull(row.querySelector("pre")) },
      { kind: "a long code block", conversationId: "left-long-code", text: `Here it is:\n\n\`\`\`ts\n${codeLines.join("\n")}\n\`\`\``, isImage: false,
        isSettled: (row: HTMLElement) => !Object.isNull(row.querySelector("pre")) },
      { kind: "math", conversationId: "left-math", text: "The area is\n\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$", isImage: false,
        isSettled: (row: HTMLElement) => !Object.isNull(row.querySelector(".katex")) },
      { kind: "an image", conversationId: "left-image", text: "Here it is:", isImage: true,
        isSettled: (row: HTMLElement) => row.querySelector<HTMLImageElement>(".nol-teamrun-image-frame img")?.naturalWidth === 300 }
    ])("shows the end of a reply that ended in $kind and came while the chat was left at its end, measured once the reply's height settles", { timeout: 2 * HistoryView.revealLimit }, async ({ conversationId, text, isImage, isSettled }) => {
      const stored = `D:\\TeamRun\\images\\${conversationId}-11.png`;
      const read = new DeferredResponse();
      context.answer(MethodName.WrittenImageRead, () => read.promise);
      await leaving.reopenAsync(conversationId);
      await Wait.until(() => expect(feed.slotOf(10)).not.toBeNull());
      await feed.settleAsync();
      await leaving.leaveAsync(conversationId);
      leaving.answer(conversationId, [SampleData.detail(0, DetailKind.Text, text), ...isImage ? [new MessageDetail(1, DetailKind.Note, "Generated image (completed): astra.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "astra.png", revisedPrompt: "Astra", failure: null, imageData: null, mediaType: "image/png", storedPath: stored },
        SampleData.timestamp)] : []]);

      await leaving.reopenAsync(conversationId);
      await Wait.until(() => expect(feed.slotOf(11)).not.toBeNull());
      await feed.settleAsync();
      const shown = isImage ? Wait.settled(feed.decodedImageAsync(() => feed.slotOf(11)), "The image's decode", { timeout: HistoryView.revealLimit }) : Promise.resolve(null);
      read.resolve(new AttachmentContent("astra.png", "image/png", 4, picture.slice(picture.indexOf(",") + 1)).toJson());
      await shown;
      await Wait.until(() => expect(isSettled(feed.slotOf(11) ?? feed.element())).toBe(true));
      await feed.settleAsync();

      const view = feed.viewport();
      const end = feed.slotOf(11)?.getBoundingClientRect().bottom ?? Number.NaN;
      expect(Math.abs(end - (view?.getBoundingClientRect().bottom ?? Number.NaN))).toBeLessThan(1);
      expect((view?.scrollHeight ?? 0) - (view?.scrollTop ?? 0) - (view?.clientHeight ?? 0)).toBeLessThanOrEqual(1);
    });

    it("opens a chat left scrolled up inside its long last reply at the place it was left, not at its end", async () => {
      await leaving.reopenAsync("left-inside");
      await Wait.until(() => expect(feed.slotOf(10)).not.toBeNull());
      await feed.settleAsync();
      leaving.answer("left-inside", [SampleData.detail(0, DetailKind.Text, Array.from({ length: 60 }, (_, index) => `Paragraph ${index}`).join("\n\n"))]);
      await Wait.until(() => expect(feed.slotOf(11)?.textContent).toContain("Paragraph 59"));
      await feed.settleAsync();
      const view = feed.viewport();
      view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      if (!Object.isNull(view))
        view.scrollTop += feed.insideOf(feed.slotOf(11)) + 200;
      await Wait.until(() => expect(Math.abs(feed.insideOf(feed.slotOf(11)) + 200)).toBeLessThan(1));
      await feed.settleAsync();
      const before = feed.insideOf(feed.slotOf(11));
      await leaving.leaveAsync("left-inside");

      await leaving.reopenAsync("left-inside");
      await Wait.until(() => expect(feed.slotOf(11)?.textContent).toContain("Paragraph 59"));
      await feed.settleAsync();

      expect(Math.abs(before + 200)).toBeLessThan(1);
      expect(Math.abs(feed.insideOf(feed.slotOf(11)) - before)).toBeLessThan(1);
      expect((feed.viewport()?.scrollHeight ?? 0) - (feed.viewport()?.scrollTop ?? 0) - (feed.viewport()?.clientHeight ?? 0)).toBeGreaterThan(200);
    });

    it("shows the reply a Plans view plan asks for in the kit's flash across its row, behind its text, moving nothing, then scrolls the least that shows the plan deep in it, unlike a search hit", { timeout: 2 * HistoryView.revealLimit }, async () => {
      const plan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Pending, null)], null);
      await leaving.reopenAsync("left-plan");
      await feed.settleAsync();
      expect(feed.slotOf(10)).not.toBeNull();
      leaving.answer("left-plan", [SampleData.detail(0, DetailKind.Text, LeftChat.paragraphs(0)), new MessageDetail(1, DetailKind.Plan, "Plan", plan.toJson(), SampleData.timestamp),
        SampleData.detail(2, DetailKind.Text, LeftChat.paragraphs(60))]);
      await feed.settleAsync();
      expect(feed.slotOf(11)?.textContent).toContain("Paragraph 119");
      const view = Required.of(feed.viewport());

      const scrolled = feed.rowRevealedAsync();
      feed.store().focusMessage(new MessageFocus("left-plan", "left-plan-11", 11));
      await Wait.settled(scrolled, "The row reveal", { timeout: HistoryView.revealLimit });
      await feed.settleAsync();
      expect(Math.abs(feed.insideOf(feed.slotOf(11)) - Resources.jumpMarkRoom)).toBeLessThan(1);
      expect(feed.boxOf(feed.planCardOf(11)).top).toBeGreaterThan(view.getBoundingClientRect().bottom);
      view.scrollTop = 0;
      view.dispatchEvent(new Event("scroll"));
      await feed.settleAsync();
      clock.advance(Resources.flashMilliseconds);
      fixture.detectChanges();

      const revealed = feed.partRevealedAsync();
      feed.store().showPlan(new MessageFocus("left-plan", "left-plan-11", 11, true));
      await Wait.settled(revealed, "The part reveal", { timeout: HistoryView.revealLimit });
      await feed.settleAsync();
      feed.expectInView(feed.boxOf(feed.planCardOf(11)));
      expect(Math.abs(feed.boxOf(feed.planCardOf(11)).bottom - view.getBoundingClientRect().bottom)).toBeLessThan(1);
      expect(feed.flashing()).toEqual([feed.slotOf(11)?.querySelector("nol-message")]);
      expect([feed.store().focus(), feed.store().planFocus()?.messageId]).toEqual([null, "left-plan-11"]);

      const message = Required.of(feed.slotOf(11)?.querySelector<HTMLElement>("nol-message"));
      const main = Required.of(message.querySelector<HTMLElement>(".nol-message-main"));
      const during = KitMessage.partOffsetsOf(message);
      expect([getComputedStyle(message).animationName, getComputedStyle(message, "::after").animationName.endsWith("nol-teamrun-jump-mark"),
        getComputedStyle(main, "::before").content]).toEqual(["none", true, "none"]);
      expect(message.getBoundingClientRect().left).toBeGreaterThanOrEqual(view.getBoundingClientRect().left + view.clientLeft);
      expect(message.getBoundingClientRect().right).toBeLessThanOrEqual(view.getBoundingClientRect().left + view.clientLeft + view.clientWidth);
      expect(main.getBoundingClientRect().left).toBeGreaterThanOrEqual(message.getBoundingClientRect().left);
      clock.advance(Resources.flashMilliseconds);
      fixture.detectChanges();
      await feed.settleAsync();
      expect(feed.flashing()).toEqual([]);
      expect(KitMessage.partOffsetsOf(message)).toEqual(during);
    });

    it.each([
      { place: "more than the list's follow distance from the end, at the view's bottom edge", after: 40, aligned: true, reader: false },
      { place: "near the end, wherever the list's follow of its end leaves it", after: 0, aligned: false, reader: false },
      { place: "and leaves the view where the reader scrolls it right after", after: 16, aligned: false, reader: true }
    ])("opens the activity and the row of the sub-agent the Sub-agents view asks for, then shows the row deep in the reply $place", { timeout: 2 * HistoryView.revealLimit }, async ({ after, aligned, reader }) => {
      const followDistance = 120;
      const agent = new SubAgent("ta", "Explore", "Find where plans are stored", "Haiku 5.5", SubAgentStatus.Completed, false, 14, 38200, 72000, "They're in the store.");
      const closing = ["Done.", ...Array.from({ length: after }, (_, index) => `Finding ${index + 1}.`)].join("\n\n");
      await leaving.reopenAsync("left-agent");
      await feed.settleAsync();
      expect(feed.slotOf(10)).not.toBeNull();
      leaving.answer("left-agent", [SampleData.detail(0, DetailKind.Text, "Looking."), ...Array.from({ length: 60 }, (_, index) => ReplyHistoryHost.command(index + 1)),
        new MessageDetail(61, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp), SampleData.detail(62, DetailKind.Text, closing)]);
      await feed.settleAsync();
      expect(feed.slotOf(11)?.textContent).toContain("Done.");
      const view = Required.of(feed.viewport());

      const revealed = feed.partRevealedAsync();
      feed.store().showSubAgent(new MessageFocus("left-agent", "left-agent-11", 11, false, 61));
      await Wait.settled(revealed, "The part reveal", { timeout: HistoryView.revealLimit });
      await feed.settleAsync();
      expect(feed.subAgentRowOf(11)?.querySelector("[aria-expanded='true']")).not.toBeNull();
      expect([...(feed.slotOf(11)?.querySelectorAll(".run-toggle") ?? [])].map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
      expect([...(feed.slotOf(11)?.querySelectorAll("p") ?? [])].some(t => t.textContent?.trim() === "Looking." && Object.isNull(t.closest("nol-teamrun-activity-block"))))
        .toBe(true);
      feed.expectInView(feed.boxOf(feed.subAgentRowOf(11)));
      const readerTop = view.scrollTop - 200;
      if (reader) {
        view.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
        view.scrollTop = readerTop;
      }
      await feed.settleAsync();

      if (reader)
        expect(Math.abs(view.scrollTop - readerTop)).toBeLessThan(1);
      else
        feed.expectInView(feed.boxOf(feed.subAgentRowOf(11)));
      if (aligned) {
        expect(Math.abs(feed.boxOf(feed.subAgentRowOf(11)).bottom - view.getBoundingClientRect().bottom)).toBeLessThan(1);
        expect(view.scrollHeight - view.scrollTop - view.clientHeight).toBeGreaterThan(followDistance);
      }
      expect(feed.flashing()).toEqual([feed.slotOf(11)?.querySelector("nol-message")]);
      expect([feed.store().focus(), feed.store().subAgentFocus()?.step]).toEqual([null, 61]);
      expect(feed.slotOf(11)?.querySelectorAll(`${Resources.subAgentStepSelector}`)).toHaveLength(1);
    });

    it("opens a chat left scrolled up where it was left, though a reply came while it was away", async () => {
      feed.element().style.height = "250px";
      await leaving.reopenAsync("left-up");
      await Wait.until(() => expect(feed.slotOf(10)).not.toBeNull());
      await feed.settleAsync();
      const view = feed.viewport();
      view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      if (!Object.isNull(view))
        view.scrollTop += (feed.offsetOf(3) ?? Number.NaN) + 40;
      await Wait.until(() => expect(Math.abs((feed.offsetOf(3) ?? Number.NaN) + 40)).toBeLessThan(1));
      await feed.settleAsync();
      const before = feed.offsetOf(3);
      expect(view?.scrollTop).toBeGreaterThan(200);
      expect(feed.fromEnd()).toBeGreaterThan(200);
      await leaving.leaveAsync("left-up");
      leaving.answer("left-up", [SampleData.detail(0, DetailKind.Text, "Message 11")]);

      await leaving.reopenAsync("left-up");
      await Wait.until(() => expect(feed.store().history()?.length()).toBe(12));
      await Wait.until(() => expect(feed.rowOf(3)).toBeDefined());
      await feed.settleAsync();

      expect(Math.abs((before ?? Number.NaN) + 40)).toBeLessThan(1);
      expect(Math.abs((feed.offsetOf(3) ?? Number.NaN) - (before ?? Number.NaN))).toBeLessThan(1);
      expect(feed.viewport()?.scrollTop).toBeGreaterThan(200);
      expect(feed.fromEnd()).toBeGreaterThan(200);
    });

    describe("a working reply's latest step line", () => {
      const steps = new StepLine(feed, leaving, () => context);

      it("keeps a reader at the feed's end at the end as only a reply's last text is turned on and off while it works", async () => {
        await steps.workOnAsync("left-step-end", [StepLine.text, StepLine.step], "Paragraph 29");
        await Wait.until(() => expect(feed.fromEnd()).toBeLessThanOrEqual(1));

        context.changeSetting(Resources.showLastTextOnlySetting, true);
        await Wait.until(() => expect(steps.paragraph("Paragraph 29")).toBeUndefined());
        await Wait.until(() => expect(feed.fromEnd()).toBeLessThanOrEqual(1));
        await feed.settleAsync();

        context.changeSetting(Resources.showLastTextOnlySetting, false);
        await Wait.until(() => expect(steps.paragraph("Paragraph 29")).toBeDefined());
        await Wait.until(() => expect(feed.fromEnd()).toBeLessThanOrEqual(1));
      });

      it("keeps a reader at the feed's end at the end, and the reply's height, as its text gives its line to its next step, and as its answer comes, and the list's height follows the reply's, with only a reply's last text shown", async () => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        await steps.workOnAsync("left-step-end", [StepLine.text], "Paragraph 0");
        const height = steps.heightOf();
        expect([feed.fromEnd() <= 1, steps.paragraph("Paragraph 0"), steps.stepTitle()]).toEqual([true, undefined, "Paragraph 0"]);

        await steps.appearAsync("left-step-end");
        await steps.titledAsync("Running a command");
        await feed.settleAsync();

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(Math.abs(steps.heightOf() - height)).toBeLessThan(1);
        const shownScroll = steps.scrollHeight();

        await steps.finishAsync("left-step-end");

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(steps.heightOf()).toBeGreaterThan(height);
        expect(steps.paragraph("Answer 29")).toBeDefined();
        expect(Math.abs((steps.scrollHeight() - shownScroll) - (steps.heightOf() - height))).toBeLessThan(1);
      });

      it("keeps a reader at the feed's end at the end as the line and the run after the text appear, and as the line goes, and the list's height follows the reply's", async () => {
        await steps.workAsync("left-step-end");
        const height = steps.heightOf();
        const scrolled = steps.scrollHeight();
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);

        await steps.appearAsync("left-step-end");

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(steps.heightOf()).toBeGreaterThan(height);
        expect(steps.paragraph("Paragraph 29")).toBeDefined();
        expect(Math.abs((steps.scrollHeight() - scrolled) - (steps.heightOf() - height))).toBeLessThan(1);
        const shownHeight = steps.heightOf();
        const shownScroll = steps.scrollHeight();

        await steps.finishAsync("left-step-end");

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(Math.abs((steps.scrollHeight() - shownScroll) - (steps.heightOf() - shownHeight))).toBeLessThan(1);
      });

      it("keeps everything above a working reply and its height in place in every painted frame as its texts and steps take turns in its live step line, and shows its answer once as it ends, with only a reply's last text shown", async () => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        const turns = [StepLine.step, SampleData.detail(2, DetailKind.Text, "The build passed."), new MessageDetail(3, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t10" },
          SampleData.timestamp), SampleData.detail(4, DetailKind.Text, "The tests passed.")];
        await steps.workOnAsync("left-step-end", [SampleData.detail(0, DetailKind.Text, "Looking at the build.")], "Looking at the build.");
        const height = steps.heightOf();
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);

        const moved = await steps.paintedAsync(() => (feed.slotOf(10)?.getBoundingClientRect().top ?? Number.NaN) - steps.viewTop(), async () => {
          for (const turn of turns) {
            context.emit(EventName.DetailAppended, new DetailEventPayload("left-step-end-11", turn).toJson());
            await steps.titledAsync(turn.kind === DetailKind.Command ? "Running a command" : turn.text);
            await feed.settleAsync();
            expect([ReplyTexts.outsideSteps(Required.of(feed.slotOf(11))), Math.abs(steps.heightOf() - height) < 1]).toEqual([[], true]);
          }
        });
        expect(moved).toEqual([0]);

        context.emit(EventName.MessageUpdated, StepLine.replyOf("left-step-end", MessageStatus.Completed,
          [SampleData.detail(0, DetailKind.Text, "Looking at the build."), ...turns]).toJson());
        await Wait.until(() => expect(ReplyTexts.outsideSteps(Required.of(feed.slotOf(11)))).toEqual(["The tests passed."]));
        await feed.settleAsync();
        expect([feed.slotOf(11)?.querySelector(".activity-step"), feed.slotOf(11)?.textContent?.includes("The build passed."), feed.fromEnd() <= 1])
          .toEqual([null, false, true]);
      });

      it.each([{ place: "at the feed's end", isAtEnd: true, id: "left-step-end" }, { place: "on a paragraph of it, scrolled up", isAtEnd: false, id: "left-step-inside" }])(
        "moves nothing in any painted frame as a waiting line comes under a reply's text, goes into a collapsed line of its own once its request is answered, shows the footer and goes, with the reader $place", async ({ isAtEnd, id }) => {
          const ask = SampleData.approval;
          const asking = (status: ApprovalStatus, option: string | null, decidedAt: string | null): JsonObject =>
            new Approval("ap9", "r9", ask.kind, ask.nativeKind, ask.summary, null, ask.options, status, option, ask.createdAt, decidedAt).toJson();
          const line = (): HTMLElement | null => Required.of(feed.slotOf(11)).querySelector<HTMLElement>("nol-teamrun-waiting-line");
          const says = (words: string): Promise<void> => Wait.until(() => expect(line()?.textContent).toContain(words));
          const counted = (): string | undefined => [...feed.element().querySelectorAll("nol-teamrun-work-line .work-count")].at(-1)?.textContent.trim();
          await steps.workAsync(id);
          context.emit(EventName.MessageUpdated, StepLine.replyOf(id, MessageStatus.Completed, [StepLine.text]).toJson());
          context.emit(EventName.ApprovalCreated, asking(ApprovalStatus.Pending, null, null));
          await Wait.until(() => expect(feed.store().pendingApprovalsOf("r9")).toHaveLength(1));
          await feed.settleAsync();
          if (!isAtEnd)
            await steps.readUpAsync(() => steps.paragraph("Paragraph 4"));
          const part = (): Element | null => isAtEnd ? null : steps.paragraph("Paragraph 4") ?? null;
          const last = (): number => steps.paragraph("Paragraph 29")?.getBoundingClientRect().top ?? Number.NaN;

          const came = await feed.paintedAsync(async () => {
            leaving.create(new Message("n12", id, 12, MessageAuthor.TeamRun, null, MessageStatus.Completed,
              [new MessageDetail(0, DetailKind.Note, "Bob waits.", { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }, SampleData.timestamp)],
              null, SampleData.timestamp, null, SampleData.timestamp));
            await says(`${Resources.waitingGlyph}Bob${Resources.waitingLineWaits}`);
            await feed.settleAsync();
          }, part);
          const message = Required.of(Required.of(feed.slotOf(11)).querySelector(".nol-message"));
          const waiting = steps.scrollHeight();
          const changed = await steps.paintedAsync(last, async () => {
            context.emit(EventName.ApprovalUpdated, asking(ApprovalStatus.Approved, "yes", SampleData.timestamp));
            await Wait.until(() => expect([line(), counted()]).toEqual([null, "1 request allowed"]));
            await feed.settleAsync();
            for (const words of isAtEnd ? ["Paragraph 28", "Paragraph 29"] : ["Paragraph 5", "Paragraph 4"])
              await userEvent.hover(Required.of(steps.paragraph(words)));
            const footer = Required.of(message.querySelector(".nol-message-footer"));
            await Wait.until(() => expect(getComputedStyle(footer).opacity).toBe("1"));
            await feed.settleAsync();
            await userEvent.unhover(message);
          });
          const shrunk = waiting - steps.scrollHeight();
          const went = await feed.paintedAsync(async () => {
            context.emit(EventName.ChatRewound, new ChatRewoundPayload(id, 12).toJson());
            await Wait.until(() => expect(counted()).not.toBe("1 request allowed"));
            await feed.settleAsync();
          }, part);

          expect(shrunk).toBeGreaterThan(0);
          expect([came.places.length, came.heights.length, new Set([0, ...changed]), went.places.length, went.heights.length])
            .toEqual([1, 2, new Set(isAtEnd ? [0, Math.round(shrunk)] : [0]), 1, 2]);
          expect(went.heights.at(-1)).toBe(came.heights[0]);
          expect(went.places).toEqual(came.places);
        });

      it.each([{ place: "at the feed's end", isAtEnd: true, id: "left-step-end" }, { place: "on a paragraph, scrolled up", isAtEnd: false, id: "left-step-inside" }])(
        "moves nothing in any painted frame as a queued reply becomes a hand-off line under the reply before it and the next teammate's reply comes, with the reader $place",
        async ({ isAtEnd, id }) => {
          const at = SampleData.timestamp;
          const queued = (messageId: string, sequence: number): Message => new Message(messageId, id, sequence, MessageAuthor.Provider, `${id}-10`, MessageStatus.Pending, [],
            SampleData.provenance, at, null, null);
          const reply = (): HTMLElement => Required.of(feed.slotOf(11));
          await steps.workAsync(id);
          context.emit(EventName.MessageUpdated, StepLine.replyOf(id, MessageStatus.Completed, [StepLine.text]).toJson());
          leaving.create(queued("r12", 12));
          await Wait.until(() => expect(feed.store().isWorking(id)).toBe(true));
          await feed.settleAsync();
          if (!isAtEnd)
            await steps.readUpAsync(() => steps.paragraph("Paragraph 4"));
          const part = (): Element | null => isAtEnd ? null : steps.paragraph("Paragraph 4") ?? null;

          const became = await feed.paintedAsync(async () => {
            context.emit(EventName.MessageUpdated, queued("r12", 12).withUsageHandOff("Bob handed off to Rita: out of usage", true, at).toJson());
            await Wait.until(() => expect(reply().querySelectorAll("nol-teamrun-usage-hand-off-line")).toHaveLength(1));
            await feed.settleAsync();
          }, part);
          const followed = await feed.paintedAsync(async () => {
            leaving.create(queued("r13", 13));
            await Wait.until(() => expect(feed.store().isWorking(id)).toBe(true));
            await feed.settleAsync();
          }, part);

          expect([became.places.length, became.heights.length, followed.places.length, followed.heights.length]).toEqual([1, 2, 1, 2]);
          expect([reply().querySelectorAll(".activity-dot").length, feed.slotOf(13)?.getBoundingClientRect().height]).toEqual([1, 0]);
          expect(followed.places).toEqual(became.places);
          expect(SteeredMessage.isAbove(reply().querySelector("nol-teamrun-usage-hand-off-line"), Required.of(reply().querySelector(".nol-message-footer")))).toBe(true);
          expect(feed.element().querySelectorAll("nol-teamrun-usage-hand-off-line")).toHaveLength(1);
        });

      it.each([{ place: "at the feed's end", isAtEnd: true, id: "left-step-end" }, { place: "on a paragraph, scrolled up", isAtEnd: false, id: "left-step-inside" }])(
        "moves nothing in any painted frame as an empty running reply to a finished task ends on its closed line, the note after it on its own row, with the reader $place",
        async ({ isAtEnd, id }) => {
          const at = SampleData.timestamp;
          const wake = { wakeTask: { kind: "command", name: "Run the tests", ending: "exited with code 0", text: "3 passed" } };
          const woken = (status: MessageStatus, endedAt: string | null): Message => new Message("r13", id, 13, MessageAuthor.Provider, "w12", status,
            [new MessageDetail(0, DetailKind.Note, "Woken when a command ended.", { source: "wakeReceived", ...wake }, at)], SampleData.provenance, at, at, endedAt);
          await steps.workAsync(id);
          context.emit(EventName.MessageUpdated, StepLine.replyOf(id, MessageStatus.Completed, [StepLine.text]).toJson());
          leaving.create(new Message("w12", id, 12, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Woken.",
            { source: "chatWake", wakeId: "wake-12", wakeSourceMessageId: `${id}-10`, wakeReplyId: "r13", ...wake }, at)], null, at, null, at));
          leaving.create(woken(MessageStatus.Running, null));
          leaving.create(new Message("n14", id, 14, MessageAuthor.TeamRun, null, MessageStatus.Completed,
            [new MessageDetail(0, DetailKind.Note, "Bob waits.", { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }, at)], null, at, null, at));
          if (isAtEnd)
            await Wait.until(() => expect(ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-live .work-words"))
              .toEqual(["Thinking…"]));
          await feed.settleAsync();
          if (!isAtEnd)
            await steps.readUpAsync(() => steps.paragraph("Paragraph 4"));

          const checked = await feed.paintedAsync(async () => {
            context.emit(EventName.MessageUpdated, woken(MessageStatus.Completed, at).toJson());
            await Wait.until(() => expect(feed.store().isWorking(id)).toBe(false));
            if (isAtEnd)
              await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-line-work")).toHaveLength(0));
            await feed.settleAsync();
          }, () => isAtEnd ? null : steps.paragraph("Paragraph 4") ?? null);

          expect([checked.places.length, feed.element().querySelectorAll("nol-teamrun-line-work").length]).toEqual([1, 0]);
          if (!isAtEnd)
            return;
          const line = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));
          const note = [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-waiting-line.note-row")].find(t => t.textContent.includes("Bob waited"));
          const holder = note?.closest("nol-teamrun-work-line, nol-teamrun-history-message") ?? null;
          expect([SteeredMessage.isAbove(line, Required.of(note)), holder]).toEqual([true, null]);
          Required.of(line.querySelector<HTMLElement>(".work-open")).click();
          await Wait.until(() => expect(ReplyRows.textOf(line, ".work-text > span:first-child")).toContain("Run the tests"));
        });

      it("keeps the text a reader is on where it was in every painted frame as the line moves below their view, at the reply's end", async () => {
        await steps.workAsync("left-step-inside");
        const inside = await steps.readAsync(() => steps.paragraph("Paragraph 4"), StepLine.upFromEnd);

        const moved = await steps.paintedAsync(() => inside.read(), () => steps.appearAsync("left-step-inside"));

        expect(feed.slotOf(11)?.querySelector(".activity-step")?.getBoundingClientRect().top).toBeGreaterThan(steps.viewBottom());
        expect(moved).toEqual([0]);
      });

      it("keeps the text a reader is on where it was in every painted frame as the line goes from below their view", async () => {
        const id = "left-step-goes";
        await steps.workOnAsync(id, [StepLine.step, StepLine.answer], "Answer 29");
        const inside = await steps.readAsync(() => steps.paragraph("Answer 4"));
        expect(feed.slotOf(11)?.querySelector(".activity-step")?.getBoundingClientRect().top).toBeGreaterThan(steps.viewBottom());

        const moved = await steps.paintedAsync(() => inside.read(), async () => {
          context.emit(EventName.MessageUpdated, StepLine.replyOf(id, MessageStatus.Completed, [StepLine.step, StepLine.answer]).toJson());
          await Wait.until(() => expect(feed.slotOf(11)?.querySelector(".activity-step")).toBeNull());
          await feed.settleAsync();
        });

        expect(moved).toEqual([0]);
      });

      it("keeps the edited file a reader is on where it was in every painted frame as the line goes from below their view, with only a reply's last text shown", async () => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        const id = "left-step-goes";
        await steps.workOnAsync(id, StepLine.edits, "Edited");
        feed.slotOf(11)?.querySelector<HTMLButtonElement>("nol-teamrun-edited-files button.header")?.click();
        await Wait.until(() => expect(feed.slotOf(11)?.querySelector("nol-teamrun-edited-files button.more")).not.toBeNull());
        feed.slotOf(11)?.querySelector<HTMLButtonElement>("nol-teamrun-edited-files button.more")?.click();
        await Wait.until(() => expect(feed.slotOf(11)?.querySelectorAll("nol-teamrun-edited-files .path")).toHaveLength(60));
        await feed.settleAsync();
        const inside = await steps.readAsync(() => steps.editedFile("file-30.ts"));
        expect(feed.slotOf(11)?.querySelector(".activity-step")?.getBoundingClientRect().top).toBeGreaterThan(steps.viewBottom());

        const moved = await steps.paintedAsync(() => inside.read(), async () => {
          context.emit(EventName.MessageUpdated, StepLine.replyOf(id, MessageStatus.Completed, StepLine.edits).toJson());
          await Wait.until(() => expect(feed.slotOf(11)?.querySelector(".activity-step")).toBeNull());
          await feed.settleAsync();
        });

        expect([moved, Object.isUndefined(steps.editedFile("file-30.ts"))]).toEqual([[0], false]);
      });

      it("keeps a block taller than the view where the reader is on it in every painted frame as the line moves below it, at the reply's end", async () => {
        const id = "left-step-tall";
        const tall = SampleData.detail(0, DetailKind.Text, "word ".repeat(20_000).trimEnd());
        await steps.workOnAsync(id, [tall], "word word");
        const inside = await steps.readAsync(() => [...(feed.slotOf(11)?.querySelectorAll("p") ?? [])].find(t => t.textContent?.startsWith("word")), -200);

        const moved = await steps.paintedAsync(() => inside.read(), () => steps.appearAsync(id));

        expect(feed.slotOf(11)?.querySelector(".activity-step")?.getBoundingClientRect().top).toBeGreaterThan(steps.viewBottom());
        expect(moved).toEqual([0]);
      });

      it("keeps the row a reader is on where it was in every painted frame as a working reply's text gives its line to its next step while they are scrolled up, with only a reply's last text shown", async () => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        const id = "left-step-later";
        await steps.workOnAsync(id, [StepLine.text], "Paragraph 0");
        const inside = await steps.readAsync(() => feed.slotOf(1) ?? undefined);
        expect(feed.fromEnd()).toBeGreaterThan(120);

        const moved = await steps.paintedAsync(() => inside.read(), () => steps.appearAsync(id));
        expect(moved).toEqual([0]);
        await steps.titledAsync("Running a command");
        expect(steps.paragraph("Paragraph 4")).toBeUndefined();

        await steps.backToEndAsync();
        expect([steps.paragraph("Paragraph 4"), feed.fromEnd() <= 1]).toEqual([undefined, true]);
      });

      it("keeps the row a reader is on where it was in every painted frame when a working reply ends while they are scrolled up, showing its answer and leaving its earlier text folded, with only a reply's last text shown", async () => {
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        const id = "left-step-ended";
        await steps.workOnAsync(id, [StepLine.text], "Paragraph 0");
        const inside = await steps.readAsync(() => feed.slotOf(1) ?? undefined);
        expect(feed.fromEnd()).toBeGreaterThan(120);
        await steps.appearAsync(id);

        const moved = await steps.paintedAsync(() => inside.read(), () => steps.finishAsync(id));
        expect(moved).toEqual([0]);
        expect([Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Answer 29"))]).toEqual([true, false]);

        await steps.backToEndAsync();
        expect([Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Answer 29")), feed.fromEnd() <= 1])
          .toEqual([true, false, true]);
      });

      it("folds and unfolds a finished reply at once while the reader is scrolled up, and keeps the reply's top exactly where it was, when only a reply's last text is turned on and off", async () => {
        const id = "left-step-ended";
        const at = SampleData.timestamp;
        await steps.workAsync(id);
        await steps.appearAsync(id);
        await steps.finishAsync(id);
        context.changeSetting(Resources.showLastTextOnlySetting, false);
        await Wait.until(() => expect(steps.paragraph("Paragraph 4")).toBeDefined());
        const reply = await steps.readAsync(() => feed.slotOf(11) ?? undefined);
        leaving.create(new Message("u12", id, 12, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Go on.")], null, at, null, at));
        leaving.create(new Message("r13", id, 13, MessageAuthor.Provider, "u12", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, LeftChat.paragraphs(100))],
          SampleData.provenance, at, at, at));
        await Wait.until(() => expect(feed.fromEnd()).toBeGreaterThan(Required.of(feed.viewport()).clientHeight));
        await feed.settleAsync();
        expect(Math.round(reply.read() - 40) || 0).toBe(0);

        for (const isOn of [true, false, true]) {
          expect(feed.fromEnd()).toBeGreaterThan(1);
          context.changeSetting(Resources.showLastTextOnlySetting, isOn);
          await Wait.until(() => expect(Object.isUndefined(steps.paragraph("Paragraph 4"))).toBe(isOn));
          await feed.settleAsync();
          expect([feed.slotOf(11)?.querySelectorAll(".run-toggle").length, feed.slotOf(11)?.querySelector(".activity-toggle")?.getAttribute("aria-expanded"),
            Math.round(reply.read() - 40) || 0]).toEqual(isOn ? [0, "false", 0] : [1, undefined, 0]);
        }
      });

      it("keeps a working reply's text shown and the paragraph a reader is on where it was in every painted frame as its next step starts while they are scrolled up, and draws no run for the step still running, only its live step line, once they are back", async () => {
        const id = "left-step-later";
        await steps.workAsync(id);
        const inside = await steps.readUpAsync(() => steps.paragraph("Paragraph 4"));

        const moved = await steps.paintedAsync(() => inside.read(), () => steps.appearAsync(id));
        const scrolledUp = [Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Paragraph 29")), steps.runsOpen()];

        await steps.backToEndAsync();
        await feed.settleAsync();
        expect(moved).toEqual([0]);
        expect(scrolledUp).toEqual([false, false, []]);
        expect([Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Paragraph 29")), steps.runsOpen()])
          .toEqual([false, false, []]);
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(feed.slotOf(11)?.querySelector(".activity-step")).not.toBeNull();
      });

      it("keeps a reply's text shown and the paragraph a reader is on where it was in every painted frame when the reply ends while they are scrolled up, and opens no run once they are back", async () => {
        const id = "left-step-ended";
        await steps.workAsync(id);
        const inside = await steps.readUpAsync(() => steps.paragraph("Paragraph 4"));
        await steps.appearAsync(id);

        const moved = await steps.paintedAsync(() => inside.onScreen(), () => steps.finishAsync(id));
        expect(moved).toEqual([0]);
        expect(Math.abs(inside.read() - StepLine.upFromEnd)).toBeLessThan(1);
        expect([Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Answer 29"))]).toEqual([false, false]);

        await steps.backToEndAsync();
        await feed.settleAsync();
        expect([Object.isUndefined(steps.paragraph("Paragraph 4")), Object.isUndefined(steps.paragraph("Answer 29"))]).toEqual([false, false]);
        expect(steps.runsOpen()).toEqual(["false"]);
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
      });

      it("keeps a reader on an earlier message where they were as the line appears and goes", async () => {
        await steps.workAsync("left-step-above");
        const view = feed.viewport();
        view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
        if (!Object.isNull(view))
          view.scrollTop += feed.insideOf(feed.slotOf(10));
        await Wait.until(() => expect(Math.abs(feed.insideOf(feed.slotOf(10)))).toBeLessThan(1));
        await feed.settleAsync();
        const before = feed.insideOf(feed.slotOf(10));

        await steps.appearAsync("left-step-above");
        expect(Math.abs(feed.insideOf(feed.slotOf(10)) - before)).toBeLessThan(1);

        await steps.finishAsync("left-step-above");
        expect(Math.abs(feed.insideOf(feed.slotOf(10)) - before)).toBeLessThan(1);
      });
    });

    describe("a working reply whose middle text a background sub-agent's reply leaves", () => {
      const cutting = new CutText(feed, leaving, () => context);

      it("keeps a reader at its end at the end, with no block left for the emptied text of its opened name, with only a reply's last text shown", async () => {
        await cutting.workAsync("left-cut-end");
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        await feed.settleAsync();
        feed.slotOf(11)?.querySelector<HTMLButtonElement>(".activity-toggle")?.click();
        await fixture.whenStable();
        fixture.detectChanges();
        await Wait.until(() => expect(cutting.views()).toBe(3));
        await Wait.until(() => expect(feed.slotOf(11)?.textContent).toContain("The todo's first line."));
        await feed.settleAsync();
        const view = feed.viewport();
        view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
        if (!Object.isNull(view))
          view.scrollTop = view.scrollHeight;
        await Wait.until(() => expect(feed.fromEnd()).toBeLessThanOrEqual(1));
        await feed.settleAsync();
        const height = feed.slotOf(11)?.getBoundingClientRect().height ?? Number.NaN;
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(cutting.views()).toBe(3);

        await cutting.cutAsync("left-cut-end");

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(cutting.views()).toBe(2);
        expect(feed.slotOf(11)?.getBoundingClientRect().height ?? Number.NaN).toBeLessThan(height - 8);
      });

      it("keeps a reader at its end at the end, with no block left for the emptied text between its open steps", async () => {
        await cutting.workAsync("left-cut-end");
        feed.slotOf(11)?.querySelector<HTMLButtonElement>(".run-toggle")?.click();
        await fixture.whenStable();
        fixture.detectChanges();
        await Wait.until(() => expect(cutting.views()).toBe(3));
        await Wait.until(() => expect(feed.slotOf(11)?.querySelector("nol-teamrun-activity-block")?.textContent).toContain("Running a command"));
        await feed.settleAsync();
        const view = feed.viewport();
        view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
        if (!Object.isNull(view))
          view.scrollTop = view.scrollHeight;
        await Wait.until(() => expect(feed.fromEnd()).toBeLessThanOrEqual(1));
        await feed.settleAsync();
        const height = feed.slotOf(11)?.getBoundingClientRect().height ?? Number.NaN;
        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(cutting.views()).toBe(3);

        await cutting.cutAsync("left-cut-end");

        expect(feed.fromEnd()).toBeLessThanOrEqual(1);
        expect(cutting.views()).toBe(2);
        const row = Required.of(feed.slotOf(11)?.querySelector("nol-teamrun-activity-block .call-row")).getBoundingClientRect().height;
        expect(feed.slotOf(11)?.getBoundingClientRect().height ?? Number.NaN).toBeLessThan(height + row - 8);
      });

      it("keeps a reader reading above the emptied text where they were", async () => {
        await cutting.workAsync("left-cut-above");
        const view = feed.viewport();
        view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
        if (!Object.isNull(view))
          view.scrollTop += feed.insideOf(feed.slotOf(11)) + 200;
        await Wait.until(() => expect(Math.abs(feed.insideOf(feed.slotOf(11)) + 200)).toBeLessThan(1));
        await feed.settleAsync();
        const before = feed.insideOf(feed.slotOf(11));

        await cutting.cutAsync("left-cut-above");

        expect(Math.abs(before + 200)).toBeLessThan(1);
        expect(Math.abs(feed.insideOf(feed.slotOf(11)) - before)).toBeLessThan(1);
        expect(feed.fromEnd()).toBeGreaterThan(200);
      });
    });
  });

  it("shows the reply a plan in the Plans view asks for from far outside the rendered rows with the kit's flash, then scrolls the least that shows its plan block once the reply is measured", { timeout: 2 * HistoryView.revealLimit }, async () => {
    fixture.componentRef.setInput("chatId", far.id);
    await feed.openAsync(far.id);
    await feed.settleAsync();
    expect(feed.rowOf(399)).not.toBeUndefined();
    const view = Required.of(feed.viewport());
    expect(feed.slotOf(5)).toBeNull();

    const revealed = feed.partRevealedAsync();
    feed.store().showPlan(new MessageFocus(far.id, "far-5", 5, true));
    await Wait.settled(revealed, "The part reveal", { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    feed.expectInView(feed.boxOf(feed.planCardOf(5)));
    expect(Math.abs(feed.boxOf(feed.planCardOf(5)).bottom - view.getBoundingClientRect().bottom)).toBeLessThan(1);
    expect(feed.slotOf(5)?.getBoundingClientRect().top).toBeLessThan(view.getBoundingClientRect().top);
    expect(feed.flashing()).toEqual([feed.slotOf(5)?.querySelector("nol-message")]);
    expect([feed.store().focus(), feed.store().planFocus()?.messageId]).toEqual([null, "far-5"]);
  });

  it("opens the activity and the row of the sub-agent the Sub-agents view asks for from far outside the rendered rows, then shows the row deep in the reply at the view's bottom edge once the reply is measured", { timeout: 2 * HistoryView.revealLimit }, async () => {
    fixture.componentRef.setInput("chatId", farAgent.id);
    await feed.openAsync(farAgent.id);
    await feed.settleAsync();
    expect(feed.rowOf(399)).not.toBeUndefined();
    const view = Required.of(feed.viewport());
    expect(feed.slotOf(5)).toBeNull();

    const revealed = feed.partRevealedAsync();
    feed.store().showSubAgent(new MessageFocus(farAgent.id, "far-agent-5", 5, false, 61));
    await Wait.settled(revealed, "The part reveal", { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    expect(feed.subAgentRowOf(5)?.querySelector("[aria-expanded='true']")).not.toBeNull();
    expect(feed.boxOf(feed.subAgentRowOf(5)).top).toBeGreaterThanOrEqual(view.getBoundingClientRect().top - 0.5);
    expect(Math.abs(feed.boxOf(feed.subAgentRowOf(5)).bottom - view.getBoundingClientRect().bottom)).toBeLessThan(1);
    expect(feed.slotOf(5)?.getBoundingClientRect().top).toBeLessThan(view.getBoundingClientRect().top);
    expect(feed.flashing()).toEqual([feed.slotOf(5)?.querySelector("nol-message")]);
    expect([feed.store().focus(), feed.store().subAgentFocus()?.step]).toEqual([null, 61]);
  });

  it("flashes the reply a plan in the Plans view asks for, for the kit's 1.6 s from when it renders, and scrolls the least that shows its plan block, though its page answers after the flash's length", { timeout: 2 * HistoryView.revealLimit }, async () => {
    fixture.componentRef.setInput("chatId", far.id);
    await feed.openAsync(far.id);
    await feed.settleAsync();
    const view = Required.of(feed.viewport());
    let isHeld = true;
    const pages: (() => void)[] = [];
    context.answer(MethodName.MessagePage, parameters => {
      if (!isHeld)
        return listed.pageOf(parameters);
      const page = new DeferredResponse();
      pages.push(() => page.resolve(listed.pageOf(parameters)));

      return page.promise;
    });

    feed.store().showPlan(new MessageFocus(far.id, "far-5", 5, true));
    await Wait.until(() => expect(pages.length).toBeGreaterThan(0), { timeout: HistoryView.revealLimit });
    clock.advance(Resources.flashMilliseconds);
    fixture.detectChanges();
    await feed.settleAsync();
    expect([feed.slotOf(5)?.querySelector("nol-teamrun-history-message") ?? null, feed.flashing()]).toEqual([null, []]);
    const revealed = feed.partRevealedAsync();
    const rendered = clock.now();
    isHeld = false;
    pages.forEach(t => t());
    await Wait.settled(revealed, "The part reveal", { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    expect(feed.boxOf(feed.planCardOf(5)).top).toBeGreaterThanOrEqual(view.getBoundingClientRect().top - 0.5);
    expect(Math.abs(feed.boxOf(feed.planCardOf(5)).bottom - view.getBoundingClientRect().bottom)).toBeLessThan(1);
    expect(feed.slotOf(5)?.getBoundingClientRect().top).toBeLessThan(view.getBoundingClientRect().top);
    expect([feed.flashing(), feed.flashStartOf(5)]).toEqual([[feed.slotOf(5)?.querySelector("nol-message")], rendered]);
    clock.advance(Resources.flashMilliseconds - 1);
    fixture.detectChanges();
    expect(feed.flashing()).toHaveLength(1);
    clock.advance(1);
    fixture.detectChanges();
    expect([feed.flashing(), feed.flashStartOf(5)]).toEqual([[], null]);
  });

  it.each([
    {
      away: "scrolls the list away",
      leave: async (): Promise<void> => {
        const view = Required.of(feed.viewport());
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: 400, bubbles: true }));
        view.scrollTop = view.scrollHeight;
        view.dispatchEvent(new Event("scroll"));
        await feed.settleAsync();
      },
      back: (): Promise<void> => feed.settleAsync()
    },
    {
      away: "opens another chat",
      leave: async (): Promise<void> => {
        fixture.componentRef.setInput("chatId", "c1");
        await feed.settleAsync();
      },
      back: async (): Promise<void> => {
        fixture.componentRef.setInput("chatId", far.id);
        await feed.settleAsync();
      }
    }
  ])("doesn't flash or reveal the part of a far reply the Plans view asked for when the person $away before its page answers, and comes back to it later", { timeout: 2 * HistoryView.revealLimit }, async ({ leave, back }) => {
    fixture.componentRef.setInput("chatId", far.id);
    await feed.openAsync(far.id);
    await feed.settleAsync();
    let isHeld = true;
    const pages: (() => void)[] = [];
    context.answer(MethodName.MessagePage, parameters => {
      if (!isHeld)
        return listed.pageOf(parameters);
      const page = new DeferredResponse();
      pages.push(() => page.resolve(listed.pageOf(parameters)));

      return page.promise;
    });
    const parts = vi.spyOn(fixture.componentInstance, "revealPart");

    feed.store().showPlan(new MessageFocus(far.id, "far-5", 5, true));
    await Wait.until(() => expect(pages.length).toBeGreaterThan(0), { timeout: HistoryView.revealLimit });
    await leave();
    isHeld = false;
    pages.forEach(t => t());
    await feed.settleAsync();
    await back();
    feed.list().reveal(5, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.slotOf(5)?.querySelector("nol-teamrun-history-message")).not.toBeNull(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    expect([feed.flashing(), feed.flashStartOf(5), parts.mock.calls.length]).toEqual([[], null, 0]);
  });

  it("shows the first message when the scrollbar is put at the top, reading only the rows there, each read taking two frames", { timeout: 2 * HistoryView.revealLimit }, async () => {
    context.answer(MethodName.MessagePage, async t => {
      await HistoryView.renderedFrameAsync();
      await HistoryView.renderedFrameAsync();

      return listed.pageOf(t);
    });
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await feed.settleAsync();
    const height = feed.viewport()?.scrollHeight;

    const trace = feed.trace();
    const view = feed.viewport();
    view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    if (!Object.isNull(view))
      view.scrollTop = 0;

    await Wait.until(() => expect(feed.earliestShown()).toBe(0), { timeout: HistoryView.revealLimit }).catch((error: unknown) => {
      throw new Error(`${String(error)}\n${trace.text()}\nEnded with message ${feed.earliestShown()} first shown, the reads ${JSON.stringify(feed.reads())}, the viewport at ${feed.viewport()?.scrollTop} of ${feed.viewport()?.scrollHeight} px.`);
    });
    expect(height).toBeGreaterThan(4_000 * Resources.historyEstimate);
    expect(feed.reads()).toContain(50);
    expect(feed.reads().filter(t => !Object.isNull(t) && t < 4_700).every(t => (t ?? 0) <= 300)).toBe(true);
  });

  it("loads and shows its own conversation once the store has loaded, before and without its being selected", async () => {
    await Wait.until(() => expect(feed.store().loaded()).toBe(true));
    await fixture.whenStable();
    fixture.detectChanges();
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await feed.settleAsync();
    expect(feed.store().selectedConversationId()).toBeNull();
    const trace = feed.trace();

    await feed.openAsync("c2");

    if (Object.isUndefined(feed.rowOf(4_999))) {
      const shown = feed.shownRows();
      const later: string[] = [];
      for (let frame = 1; frame <= 5; frame++) {
        await HistoryView.renderedFrameAsync();
        later.push(`frame ${frame}: ${Object.isUndefined(feed.rowOf(4_999)) ? "missing" : "shown"}`);
      }
      throw new Error(`Row 4,999 wasn't shown right after another conversation was selected.\nRows shown: ${shown}\n${trace.text()}\nAfterwards: ${later.join(", ")}`);
    }
    expect(feed.rowOf(4_999)).toBeDefined();
    expect(feed.element().textContent).not.toContain("Other 1");
    expect(context.parametersOf(MethodName.MessagePage)).toEqual(new MessagePageParams("c1", null, null, Resources.joinedRepliesReach, false, true).toJson());
  });

  it("follows its own conversation's streaming reply and reads its own history while another tab's conversation is selected", async () => {
    feed.store().rememberPosition("c1", new ReadingPosition("m4900", 4_900, 0));
    await feed.openAsync("c1");
    await Wait.until(() => feed.expectAtTop(4_900));

    await feed.openAsync("c2");
    await feed.settleAsync();
    expect(feed.store().history()?.length()).toBe(3);
    feed.expectAtTop(4_900);
    expect(feed.element().querySelector("[role=feed]")?.getAttribute("aria-busy")).toBe("false");
    const remembered = vi.spyOn(feed.store(), "rememberPosition");
    const elsewhere = new MessageFocus("c2", "n1", 1);
    feed.list().positionChange.emit(new VirtualListPosition(4_803, "m4803", 0));
    feed.store().focusMessage(elsewhere);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(remembered).toHaveBeenLastCalledWith("c1", new ReadingPosition("m4803", 4_803, 0));
    expect(feed.store().focus()).toBe(elsewhere);
    expect(feed.element().textContent).not.toContain("Other 1");

    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null);
    context.emit(EventName.MessageCreated, reply.toJson());
    context.emit(EventName.DetailAppended, new DetailEventPayload("m5000", SampleData.detail(0, DetailKind.Text, "Message 5000 streams in")).toJson());
    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.element().textContent).toContain("Message 5000 streams in"));
    expect(feed.element().querySelector("[role=feed]")?.getAttribute("aria-busy")).toBe("true");
    expect(feed.store().selectedConversationId()).toBe("c2");
    expect(feed.store().history()?.length()).toBe(3);

    await feed.openAsync("c1");
    expect(feed.store().history()?.length()).toBe(5_001);
  });

  it("shows both conversations side by side after a restart, though only one is selected", async () => {
    const beside = TestBed.createComponent(HistoryComponent);
    beside.componentRef.setInput("chatId", "c2");
    (beside.nativeElement as HTMLElement).style.height = "600px";
    beside.detectChanges();

    await feed.openAsync("c2");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await Wait.until(() => {
      beside.detectChanges();
      expect((beside.nativeElement as HTMLElement).textContent).toContain("Other 1");
    });

    expect(feed.store().selectedConversationId()).toBe("c2");
    expect(feed.element().textContent).not.toContain("Other 1");
    beside.destroy();
  });

  it("lets its window go when it closes, unless the selection holds it", async () => {
    await feed.openAsync("c2");
    await Wait.until(() => expect(feed.store().isHistoryLoaded("c1")).toBe(true));

    fixture.destroy();

    expect(feed.store().isHistoryLoaded("c1")).toBe(false);
    expect(feed.store().historyOf("c1")).toBeNull();
    expect(feed.store().history()?.length()).toBe(3);
  });

  it("follows new and changed messages, and marks the feed busy while a reply works", async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Running, [SampleData.detail(0, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);

    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    expect(feed.element().querySelector("[role=feed]")?.getAttribute("aria-busy")).toBe("true");
  });

  it("keeps a working reply's end at the view's bottom in every painted frame and as each batch grows it, six frames (100 ms) apart, its height never shrinking and its top never sliding back down past a pixel", { timeout: 2 * HistoryView.revealLimit }, async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const text = ["Message 5000", ...Array.from({ length: 40 }, (_, index) => `Line ${index} of a working reply, long enough to wrap once the view is narrow.`)].join("\n\n");
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Running, [SampleData.detail(0, DetailKind.Text, text.slice(0, 80))],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    await feed.settleAsync();
    const view = PartReads.elementOf(feed.viewport());
    const samples = new ReplyEndSamples(feed, view);

    try {
      for (let length = 400; length < text.length + 400; length += 400) {
        samples.shown = Math.min(length, text.length);
        context.emit(EventName.DetailUpdated, new DetailEventPayload("m5000", SampleData.detail(0, DetailKind.Text, text.slice(0, length))).toJson());
        for (let frame = 0; frame < 6; frame++) {
          await HistoryView.renderedFrameAsync();
          samples.measure(`frame ${frame + 1}`);
        }
      }
      await Wait.until(() => expect(samples.row().textContent).toContain(text.slice(text.lastIndexOf("\n") + 1)), { timeout: HistoryView.revealLimit });
      await feed.settleAsync();
    }
    finally {
      samples.stop();
    }

    expect(samples.resizes).toBeGreaterThan(3);
    expect(samples.offEnd().slice(0, 12)).toEqual([]);
    expect(samples.shrinks()).toEqual([]);
    expect(samples.slides(), "the reply's height is fractional, so the scroll position settles up to 1 px on either side of the view's end").toEqual([]);
  });

  it("keeps the top of the feed's last reply where it was when the reader opens its activity, and the reply grows downward, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    vi.spyOn(Date, "now").mockReturnValue(clock.now());
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    await feed.settleAsync();
    const top = Required.of(feed.offsetOf(5_000));
    const height = Required.of(feed.rowOf(5_000)).getBoundingClientRect().height;

    Required.of(Required.of(feed.rowOf(5_000)).querySelector<HTMLElement>(".activity-toggle")).click();
    await feed.settleAsync();

    expect(Required.of(feed.rowOf(5_000)).querySelector(".activity-toggle")?.getAttribute("aria-expanded")).toBe("true");
    expect(Required.of(feed.rowOf(5_000)).getBoundingClientRect().height).toBeGreaterThan(height + 8);
    expect(Math.abs(Required.of(feed.offsetOf(5_000)) - top)).toBeLessThan(1);
  });

  it("keeps the top of the feed's last reply where it was when the reader opens a run of its steps, and the reply grows downward", async () => {
    vi.spyOn(Date, "now").mockReturnValue(clock.now());
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    await feed.settleAsync();
    const top = Required.of(feed.offsetOf(5_000));
    const height = Required.of(feed.rowOf(5_000)).getBoundingClientRect().height;

    Required.of(feed.rowOf(5_000)).querySelector<HTMLElement>(".run-toggle")?.click();
    await feed.settleAsync();

    expect(Required.of(feed.rowOf(5_000)).querySelector(".run-toggle")?.getAttribute("aria-expanded")).toBe("true");
    expect(Required.of(feed.rowOf(5_000)).getBoundingClientRect().height).toBeGreaterThan(height + 8);
    expect(Math.abs(Required.of(feed.offsetOf(5_000)) - top)).toBeLessThan(1);
  });

  it("keeps the top of the feed's last reply where it was when the reader opens a file's diff from its expand button, and the reply grows downward", async () => {
    vi.spyOn(Date, "now").mockReturnValue(clock.now());
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const edit = { tool: "Edit", input: { file_path: "/srv/repo/a.ts", old_string: "one\ntwo", new_string: "three\nfour" } };
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.FileChange, "Edit: /srv/repo/a.ts", edit, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)?.querySelector("nol-teamrun-edited-files")).not.toBeNull());
    await feed.settleAsync();
    const folded = Required.of(feed.rowOf(5_000)).getBoundingClientRect().height;
    PartReads.one(Required.of(feed.rowOf(5_000)), "nol-teamrun-edited-files button.header").click();
    await feed.settleAsync();
    expect(Required.of(feed.rowOf(5_000)).getBoundingClientRect().height).toBeGreaterThan(folded + 8);
    const top = Required.of(feed.offsetOf(5_000));
    const height = Required.of(feed.rowOf(5_000)).getBoundingClientRect().height;
    const expand = Required.of(Required.of(feed.rowOf(5_000)).querySelector<HTMLButtonElement>("nol-teamrun-edited-files button[aria-label=\"Expand diff\"]"));

    expand.click();
    await feed.settleAsync();

    expect(expand.getAttribute("aria-expanded")).toBe("true");
    expect(Required.of(feed.rowOf(5_000)).querySelector("nol-teamrun-edited-files .diff")).not.toBeNull();
    expect(Required.of(feed.rowOf(5_000)).getBoundingClientRect().height).toBeGreaterThan(height + 8);
    expect(Math.abs(Required.of(feed.offsetOf(5_000)) - top)).toBeLessThan(1);
  });

  it("keeps the top of the feed's last reply in place in every painted frame as the reader opens its edited files card and a file's diff, the feed only growing", async () => {
    vi.spyOn(Date, "now").mockReturnValue(clock.now());
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const edit = { tool: "Edit", input: { file_path: "/srv/repo/a.ts", old_string: "one\ntwo", new_string: "three\nfour" } };
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.FileChange, "Edit: /srv/repo/a.ts", edit, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)?.querySelector("nol-teamrun-edited-files")).not.toBeNull());
    await feed.settleAsync();
    const replyRow = (): Element | null => feed.rowOf(5_000) ?? null;

    const card = await feed.paintedAsync(async () => {
      PartReads.one(Required.of(feed.rowOf(5_000)), "nol-teamrun-edited-files button.header").click();
      await feed.settleAsync();
    }, replyRow);
    const diff = await feed.paintedAsync(async () => {
      Required.of(Required.of(feed.rowOf(5_000)).querySelector<HTMLButtonElement>("nol-teamrun-edited-files button[aria-label=\"Expand diff\"]")).click();
      await feed.settleAsync();
    }, replyRow);

    expect([card.places, diff.places]).toEqual([[card.places[0]], [card.places[0]]]);
    expect([card.heights.length, diff.heights.length, Required.of(card.heights[1]) > Required.of(card.heights[0]), Required.of(diff.heights[1]) > Required.of(diff.heights[0])])
      .toEqual([2, 2, true, true]);
  });

  it("reveals the message the store focuses, such as a search hit, flashes it on its own shape for 1.6 s from the time it was found, and clears the focus", { timeout: 2 * HistoryView.revealLimit }, async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());

    const trace = feed.trace();
    const found = clock.now();
    await feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m4000", "Message 4000", SampleData.timestamp, 4_000));
    await Wait.until(() => {
      expect(Math.abs((feed.offsetOf(4_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1);
      expect(feed.flashing()).toHaveLength(1);
    }, { timeout: HistoryView.revealLimit }).catch((error: unknown) => {
      throw new Error(`${String(error)}\n${trace.text()}\nEnded with the hit at ${feed.offsetOf(4_000)} px, the viewport at ${feed.viewport()?.scrollTop} of ${feed.viewport()?.scrollHeight} px.`);
    });
    expect(feed.store().focus()).toBeNull();
    const hit = feed.rowOf(4_000)?.querySelector("nol-message");
    expect([feed.flashing(), feed.flashStartOf(4_000)]).toEqual([[hit], found]);

    clock.advance(Resources.flashMilliseconds - 1);
    fixture.detectChanges();
    expect([feed.flashing(), feed.flashStartOf(4_000)]).toEqual([[hit], found]);
    clock.advance(1);
    fixture.detectChanges();
    expect([feed.flashing(), feed.flashStartOf(4_000)]).toEqual([[], null]);
  });

  it("keeps a revealed message at the top when the rows just above it arrive after it has shown, and their measures move it up", { timeout: 2 * HistoryView.revealLimit }, async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const pages = new Map<number | null, () => void>();
    context.answer(MethodName.MessagePage, parameters => {
      const page = new DeferredResponse();
      pages.set(MessagePageParams.fromJson(parameters).beforeSequence, () => page.resolve(listed.pageOf(parameters)));

      return page.promise;
    });

    const trace = feed.trace();
    await feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m4000", "Message 4000", SampleData.timestamp, 4_000));
    await Wait.until(() => expect([...pages.keys()]).toEqual(expect.arrayContaining([3_950, 4_000, 4_050, 4_100])), { timeout: HistoryView.revealLimit });
    for (const before of [4_050, 4_100, 3_950])
      pages.get(before)?.();
    await Wait.until(() => expect(feed.rowOf(4_000)).toBeDefined(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect(feed.rowOf(3_999)).toBeUndefined();
    const placed = feed.viewport()?.scrollTop ?? Number.NaN;
    pages.get(4_000)?.();
    await Wait.until(() => expect(feed.rowOf(3_999)).toBeDefined(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    await Wait.until(() => expect(Math.abs((feed.offsetOf(4_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1),
      { timeout: HistoryView.revealLimit }).catch((error: unknown) => {
      throw new Error(`${String(error)}\n${trace.text()}\nEnded with the hit at ${feed.offsetOf(4_000)} px, the viewport at ${feed.viewport()?.scrollTop} of ${feed.viewport()?.scrollHeight} px.`);
    });
    expect(Math.abs((feed.viewport()?.scrollTop ?? Number.NaN) - placed)).toBeGreaterThanOrEqual(1);
  });

  it("goes on with a found message's flash from the time it was found when it comes back mid-flash, and doesn't flash it again after the flash's time", { timeout: 3 * HistoryView.revealLimit }, async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());

    const found = clock.now();
    await trip.findAsync();
    feed.list().reveal(4_030, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.rowOf(4_000)).toBeUndefined(), { timeout: HistoryView.revealLimit });
    clock.advance(800);
    feed.list().reveal(4_000, VirtualListAlign.Start);
    await Wait.until(() => feed.expectAtTop(4_000), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect([feed.flashing(), feed.flashStartOf(4_000)]).toEqual([[feed.rowOf(4_000)?.querySelector("nol-message")], found]);
    clock.advance(Resources.flashMilliseconds - 800);
    fixture.detectChanges();
    expect(feed.flashing()).toEqual([]);

    await trip.findAsync();
    feed.list().reveal(4_030, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.rowOf(4_000)).toBeUndefined(), { timeout: HistoryView.revealLimit });
    clock.advance(Resources.flashMilliseconds);
    feed.list().reveal(4_000, VirtualListAlign.Start);
    await Wait.until(() => feed.expectAtTop(4_000), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect(feed.flashing()).toEqual([]);

    await trip.findAsync();
    feed.element().style.display = "none";
    await feed.settleAsync();
    clock.advance(Resources.flashMilliseconds);
    feed.element().style.display = String.empty;
    await feed.settleAsync();
    expect(feed.rowOf(4_000)).toBeDefined();
    expect(feed.flashing()).toEqual([]);
  });

  it("keeps a pending question's pick and typed text while its row is off the screen, and forgets them once the question closes while it's away", { timeout: 3 * HistoryView.revealLimit }, async () => {
    const asking = new Approval("q1", "m5000", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
        new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.AwaitingApproval, [SampleData.detail(0, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    const question = new QuestionRowFixture(() => feed.store(), () => feed.rowOf(5_000), "c1", "m5000", "q1");
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    arrived.push(reply);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(question.card()).not.toBeNull());

    question.field(".nol-choice-row input").click();
    Object.assign(question.field(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
    await fixture.whenStable();
    expect([question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([true, "Atlas"]);
    await trip.awayAsync();
    expect(question.draft()).not.toBeNull();
    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(question.card()).not.toBeNull(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect([question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([true, "Atlas"]);

    await trip.awayAsync();
    expect(question.draft()).not.toBeNull();
    context.emit(EventName.ApprovalUpdated, asking.withCancellation(SampleData.timestamp).toJson());
    await fixture.whenStable();
    expect(question.draft()).toBeNull();
  });

  it("keeps a pending question's pick and typed text while its row is away, when the rows above arrive before the rows between them and it", { timeout: 3 * HistoryView.revealLimit }, async () => {
    const between = new DeferredResponse();
    context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).beforeSequence === 4_950 ? between.promise : listed.pageOf(t));
    const asking = new Approval("q1", "m5000", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
        new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.AwaitingApproval, [SampleData.detail(0, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    const question = new QuestionRowFixture(() => feed.store(), () => feed.rowOf(5_000), "c1", "m5000", "q1");
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await Wait.until(() => expect(feed.reads()).toContain(4_950));
    arrived.push(reply);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(question.card()).not.toBeNull());
    question.field(".nol-choice-row input").click();
    Object.assign(question.field(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
    await fixture.whenStable();

    feed.list().reveal(4_860, VirtualListAlign.Start);
    await Wait.until(() => expect([feed.store().history()?.find("m4850")?.sequence, Object.isUndefined(feed.rowOf(4_860))]).toEqual([4_850, false]),
      { timeout: HistoryView.revealLimit });
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeUndefined());
    expect([feed.store().messageIndex().some(t => t.id === "m5000"), feed.rowOf(5_000)]).toEqual([true, undefined]);
    expect(question.draft()).not.toBeNull();
    between.resolve(listed.pageOf(new MessagePageParams("c1", 4_950, null, 50).toJson()));
    await Wait.until(() => expect(feed.store().history()?.find("m4900")?.sequence).toBe(4_900));
    expect(question.draft()).not.toBeNull();

    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(question.card()).not.toBeNull(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect([question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([true, "Atlas"]);
  });

  it("offers Approve plan on the newest reply once scrolled back after the rows above arrived before the rows between them and it, and takes it away once a later message comes", { timeout: 3 * HistoryView.revealLimit }, async () => {
    const between = new DeferredResponse();
    context
      .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).beforeSequence === 4_950 ? between.promise : listed.pageOf(t))
      .answer(MethodName.ChatSetPlanFirst, () => SampleData.conversation.withPlanFirst(true).toJson());
    const planned = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "Message 5000"), new MessageDetail(1, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "Tidy the cache first.", false, false).toJson(), SampleData.timestamp)],
      new Provenance("a1", SampleData.provenance.requested.withPlanFirst(true), SampleData.provenance.observed, "s1", false), SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp);
    const later = new Message("m5001", "c1", 5_001, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Message 5001")], null,
      SampleData.timestamp, null, SampleData.timestamp);
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await Wait.until(() => expect(feed.reads()).toContain(4_950));
    await feed.store().setPlanFirst("c1", true);
    arrived.push(planned);
    context.emit(EventName.MessageCreated, planned.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)?.querySelector("nol-teamrun-plan-card .approve") ?? null).not.toBeNull());

    feed.list().reveal(4_860, VirtualListAlign.Start);
    await Wait.until(() => expect([feed.store().history()?.find("m4850")?.sequence, Object.isUndefined(feed.rowOf(4_860))]).toEqual([4_850, false]),
      { timeout: HistoryView.revealLimit });
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeUndefined());
    expect([feed.store().messageIndex().some(t => t.id === "m5000"), feed.rowOf(5_000)]).toEqual([true, undefined]);
    between.resolve(listed.pageOf(new MessagePageParams("c1", 4_950, null, 50).toJson()));
    await Wait.until(() => expect(feed.store().history()?.find("m4900")?.sequence).toBe(4_900));
    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect(feed.rowOf(5_000)?.querySelector("nol-teamrun-plan-card .approve")?.textContent?.trim()).toBe(Resources.approvePlanLabel);

    arrived.push(later);
    context.emit(EventName.MessageCreated, later.toJson());
    await Wait.until(() => expect(feed.rowOf(5_001)).toBeDefined(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect([!Object.isUndefined(feed.rowOf(5_000)), Object.isNull(feed.rowOf(5_000)?.querySelector("nol-teamrun-plan-card") ?? null), feed.rowOf(5_000)?.querySelector("nol-teamrun-plan-card .approve") ?? null])
      .toEqual([true, false, null]);
  });

  it("keeps a pending question's pick and typed text through a far jump and back, and forgets them once the question closes while it's far away", { timeout: 3 * HistoryView.revealLimit }, async () => {
    const asking = new Approval("q1", "m5000", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
        new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.AwaitingApproval, [SampleData.detail(0, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    const question = new QuestionRowFixture(() => feed.store(), () => feed.rowOf(5_000), "c1", "m5000", "q1");
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    arrived.push(reply);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(question.card()).not.toBeNull());

    question.field(".nol-choice-row input").click();
    Object.assign(question.field(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
    await fixture.whenStable();
    await trip.farAwayAsync(5_000);
    expect(question.draft()).not.toBeNull();
    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(question.card()).not.toBeNull(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();
    expect([question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([true, "Atlas"]);

    await trip.farAwayAsync(5_000);
    expect(question.draft()).not.toBeNull();
    context.emit(EventName.ApprovalUpdated, asking.withCancellation(SampleData.timestamp).toJson());
    await fixture.whenStable();
    expect(question.draft()).toBeNull();
  });

  it("keeps the pick and typed text of a question answered from the manager's line through a far jump and back, and forgets them once it closes",
    { timeout: 3 * HistoryView.revealLimit }, async () => {
      const asking = new Approval("q1", "r9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null,
        [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
          new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
      const line = new Message("m5000", "c1", 5_000, MessageAuthor.TeamRun, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Note, "Bob waits.", { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" },
          SampleData.timestamp)],
        null, SampleData.timestamp, null, SampleData.timestamp);
      const shown = (): HTMLElement | null => feed.element().querySelector<HTMLElement>("[data-nol-row] nol-teamrun-waiting-line");
      const question = new QuestionRowFixture(() => feed.store(), () => shown() ?? undefined, "c1", "m5000", "q1");
      const toggleAsync = async (): Promise<HTMLElement> => {
        await Wait.until(() => expect(shown()?.querySelector(".nol-teamrun-answer-toggle") ?? null).not.toBeNull(),
          { timeout: HistoryView.revealLimit });
        return Required.of(shown()?.querySelector<HTMLElement>(".nol-teamrun-answer-toggle"));
      };
      await feed.openAsync("c1");
      await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
      arrived.push(line);
      context.emit(EventName.MessageCreated, line.toJson());
      context.emit(EventName.ApprovalCreated, asking.toJson());
      (await toggleAsync()).click();
      await Wait.until(() => expect(question.card()).not.toBeNull());

      question.field(".nol-choice-row input").click();
      Object.assign(question.field(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
      await fixture.whenStable();
      await trip.farAwayAsync(5_000);
      await Wait.until(() => expect(shown()).toBeNull());
      feed.list().reveal(5_000, VirtualListAlign.Start);
      expect((await toggleAsync()).getAttribute("aria-expanded")).toBe("true");
      expect([question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([true, "Atlas"]);

      await trip.farAwayAsync(5_000);
      await Wait.until(() => expect(shown()).toBeNull());
      expect(feed.store().waitingControls.draftOf("q1")).not.toBeNull();
      context.emit(EventName.ApprovalUpdated, asking.withCancellation(SampleData.timestamp).toJson());
      await fixture.whenStable();
      expect(feed.store().waitingControls.draftOf("q1")).toBeNull();
    });

  it("keeps a far jump on its row when a message the page doesn't hold changes before the list has drawn the jump", { timeout: 2 * HistoryView.revealLimit }, async () => {
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    const apart = Required.of(all.find(t => t.id === "m4700"));
    expect(feed.store().history()?.heldAt(apart.sequence)).toBeNull();

    feed.list().reveal(4_000, VirtualListAlign.Start);
    context.emit(EventName.MessageUpdated, apart.toJson());
    fixture.detectChanges();

    await Wait.until(() => feed.expectAtTop(4_000), { timeout: HistoryView.revealLimit });
  });

  it("keeps the pick and typed text of a question that arrives after a far jump and back, through the next far jump and back", { timeout: 4 * HistoryView.revealLimit }, async () => {
    const asking = new Approval("q1", "m5000", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
        new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
    const reply = new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.AwaitingApproval, [SampleData.detail(0, DetailKind.Text, "Message 5000")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
    const question = new QuestionRowFixture(() => feed.store(), () => feed.rowOf(5_000), "c1", "m5000", "q1");
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined());
    await trip.farAwayAsync(4_999);
    feed.list().reveal(4_999, VirtualListAlign.Start);
    await Wait.until(() => expect(feed.rowOf(4_999)).toBeDefined(), { timeout: HistoryView.revealLimit });
    const indexed = feed.store().messageIndex().some(t => t.id === "m4999");
    arrived.push(reply);
    context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(feed.rowOf(5_000)).toBeDefined());
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(question.card()).not.toBeNull());

    question.field(".nol-choice-row input").click();
    Object.assign(question.field(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
    await fixture.whenStable();
    await trip.farAwayAsync(4_999);
    feed.list().reveal(5_000, VirtualListAlign.Start);
    await Wait.until(() => expect(question.card()).not.toBeNull(), { timeout: HistoryView.revealLimit });
    await feed.settleAsync();

    expect([indexed, question.field(".nol-choice-row input").checked, question.field(".nol-teamrun-question-other").value]).toEqual([false, true, "Atlas"]);
  });

  it("asks for the first message in the messages' column, its first 18px line 2rem down, while its conversation has none, and shows the first that comes", async () => {
    fixture.componentRef.setInput("chatId", "c3");
    await feed.openAsync("c3");
    await Wait.until(() => expect(feed.element().querySelector(".empty")).not.toBeNull());
    const text = feed.element().querySelector<HTMLElement>(".empty");
    const host = feed.element().getBoundingClientRect();
    const side = Math.max(AppearanceFixture.measureLook("space-3") * 2 + AppearanceFixture.measureLook("avatar"),
      (host.width - AppearanceFixture.toPixels(Resources.columnWidth)) / 2);

    expect(text?.textContent?.trim()).toBe(Resources.emptyHistoryText);
    expect(feed.element().querySelector("nol-virtual-list")).toBeNull();
    AppearanceFixture.expectPixels((text?.getBoundingClientRect().left ?? Number.NaN) - host.left, side);
    AppearanceFixture.expectPixels(host.right - (text?.getBoundingClientRect().right ?? Number.NaN), side);
    AppearanceFixture.expectPixels((text?.getBoundingClientRect().top ?? Number.NaN) + Number.parseFloat(getComputedStyle(text!).paddingTop) - host.top,
      AppearanceFixture.measureLook("space-2") + AppearanceFixture.measureLook("space-6"));
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(text!).lineHeight), 18);

    context.emit(EventName.MessageCreated, new Message("e0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Message 0")],
      null, SampleData.timestamp, null, SampleData.timestamp).toJson());
    await Wait.until(() => expect(feed.rowOf(0)).toBeDefined());
    expect(feed.element().querySelector(".empty")).toBeNull();
  });

  it("shows an image Codex generated in a reply saved before, from the copy TeamRun stored, reading only that copy and sending nothing", { timeout: 2 * HistoryView.revealLimit }, async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const url = canvas.toDataURL("image/png");
    const stored = "D:\\TeamRun\\images\\r1-0.png";
    const saved = "C:\\Users\\owner\\.codex\\generated_images\\astra.png";
    const reply = new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, `Generated image (completed): ${saved}`,
      { itemType: "imageGeneration", status: "completed", savedPath: saved, revisedPrompt: "Astra", failure: null, imageData: null, mediaType: "image/png", storedPath: stored },
      SampleData.timestamp)], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    const question = new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Draw Astra.")], null,
      SampleData.timestamp, null, SampleData.timestamp);
    context
      .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage([question, reply], false, false, 2).toJson() : listed.pageOf(t))
      .answer(MethodName.WrittenImageRead, () => new AttachmentContent("r1-0.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());

    fixture.componentRef.setInput("chatId", "c3");
    await feed.openAsync("c3");
    expect((await Wait.settled(feed.decodedImageAsync(() => feed.element()), "The image's decode", { timeout: HistoryView.revealLimit })).naturalWidth)
      .toBe(48);

    expect(feed.element().querySelector(".nol-teamrun-image-frame")?.getAttribute("aria-label")).toBe("astra.png");
    expect(context.parametersOf(MethodName.WrittenImageRead)).toEqual(new WrittenImageReadParams("c3", "r1", stored).toJson());
    expect(context.count(MethodName.WrittenImageRead)).toBe(1);
    expect(context.count(MethodName.MessageSend)).toBe(0);
  });

  it("waits out a chat's late measurements frame by frame as each round draws more rows, where a second's wait gives up while they're held", async () => {
    const native = ResizeObserver;
    const late: (() => void)[] = [];
    let isHeld = true;
    vi.stubGlobal("ResizeObserver", class extends native {
      public constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          if (isHeld)
            late.push(() => callback(entries, observer));
          else
            requestAnimationFrame(() => callback(entries, observer));
        });
      }
    });
    const at = SampleData.timestamp;
    const messages = Array.from({ length: 60 }, (_, index) => new Message(`q${index}`, "c3", index, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, `Run ${index}.`)], null, at, null, at));
    context.answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 60).toJson() : listed.pageOf(t));
    fixture.destroy();
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.componentRef.setInput("chatId", "c3");
    feed.element().style.height = "600px";
    fixture.detectChanges();
    await feed.openAsync("c3");
    for (let frame = 0; frame < 10; frame++)
      await HistoryView.renderedFrameAsync();
    await fixture.whenStable();
    const held = feed.shape();
    const heldRows = feed.element().querySelectorAll("[data-nol-row]").length;

    await expect(Wait.until(() => expect(feed.shape()).not.toBe(held))).rejects.toThrow();
    isHeld = false;
    for (const deliver of late.splice(0))
      requestAnimationFrame(deliver);
    await feed.settleAsync();
    const settled = feed.shape();
    await HistoryView.renderedFrameAsync();
    await fixture.whenStable();

    expect(feed.element().querySelectorAll("[data-nol-row]").length).toBeGreaterThan(heldRows);
    expect(feed.shape()).toBe(settled);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    const rows = new ReplyRows(feed);

    beforeEach(async () => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      await EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors);
    });

    afterEach(async () => {
      await EmulatedMediaFixture.resetAsync();
    });

    it("offers Open a folder under an empty chat's text while no folder is open, on the text's start edge, and drops it once one opens", async () => {
      context.answer(MethodName.ProjectForget, () => null).answer(MethodName.ProjectOpen, () => SampleData.project.toJson());
      context.chosenFolder = SampleData.project.rootPath;
      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      expect(rows.openFolderButton()).toBeNull();

      await feed.store().forgetProject(SampleData.project.id);
      await Wait.until(() => expect(rows.openFolderButton()).not.toBeNull());
      const text = Required.of(feed.element().querySelector(".nol-teamrun-history-empty-text")).getBoundingClientRect();
      const shown = Required.of(rows.openFolderButton()).getBoundingClientRect();
      const empty = Required.of(feed.element().querySelector(".empty")).getBoundingClientRect();

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(rows.openFolderButton()?.textContent?.trim()).toBe(Resources.openFolderLabel);
      AppearanceFixture.expectPixels(shown.left, text.left);
      AppearanceFixture.expectPixels(shown.top - text.bottom, AppearanceFixture.measureLook("space-4"));
      expect([shown.width > 0, shown.right <= empty.right + 0.5, feed.element().scrollWidth <= feed.element().clientWidth]).toEqual([true, true, true]);
      const own = new Chat("c3", null, "Scratch", SampleData.timestamp, SampleData.timestamp, false, null, null, false, "/data/chats/c3");
      context.answer(MethodName.ChatFolderAttach, t => own.withAttachedFolder(ChatFolderAttachParams.fromJson(t).folder, SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderDetach, () => own.toJson());
      await feed.store().attachFolder("c3", "/work/site");
      await Wait.until(() => expect(rows.openFolderButton()).toBeNull());
      expect(feed.element().querySelector(".nol-teamrun-history-empty-text")?.textContent?.trim()).toBe(Resources.emptyHistoryText);
      await feed.store().detachFolder("c3", "/work/site");
      await Wait.until(() => expect(rows.openFolderButton()).not.toBeNull());

      Required.of(rows.openFolderButton()).click();
      await Wait.until(() => expect(context.parametersOf(MethodName.ProjectOpen)).toEqual({ rootPath: SampleData.project.rootPath }));
      await Wait.until(() => expect(rows.openFolderButton()).toBeNull());
      expect(feed.element().querySelector(".nol-teamrun-history-empty-text")?.textContent?.trim()).toBe(Resources.emptyHistoryText);
    });

    it("puts the note that a hand-off chain stopped in the reply's own row, a block gap below its footer, on its text's left edge, and the next reply on a name row of its own", async () => {
      fixture.componentRef.setInput("chatId", "c4");
      await feed.openAsync("c4");
      await Wait.until(() => expect(rows.replyOf("Done.")).toBeDefined());
      await feed.settleAsync();
      const [first, middle, last] = ["@Bob yours", "@Carol yours", "Done."].map(t => rows.replyOf(t));
      const note = Required.of(first?.querySelector<HTMLElement>(".hand-off-note"));
      const text = Required.of(first?.querySelector<HTMLElement>(".nol-markdown-view"));
      const footer = Required.of(first?.querySelector<HTMLElement>(".nol-message-footer"));

      expect([KitMessage.isContinuation(middle), Object.isUndefined(last)]).toEqual([false, false]);
      expect([SteeredMessage.isAbove(text, footer), SteeredMessage.isAbove(footer, note),
        note.getBoundingClientRect().bottom <= Required.of(first).getBoundingClientRect().bottom + 0.5])
        .toEqual([true, true, true]);
      AppearanceFixture.expectPixels(note.getBoundingClientRect().top - footer.getBoundingClientRect().bottom,
        AppearanceFixture.measureLook("message-block-gap"));
      AppearanceFixture.expectPixels(note.getBoundingClientRect().left, text.getBoundingClientRect().left);
    });

    it("leaves twice space-3 from a reply's hand-off note to the person's next message bubble", async () => {
      const at = SampleData.timestamp;
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Update the guide.")], null, at, null, at),
        new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Next I'll update the guide's screenshots."),
          new MessageDetail(1, DetailKind.Note, "Handed the guide to Dan.", { source: "handOff" }, at)], SampleData.provenance, at, at, at),
        new Message("q2", "c3", 2, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Thanks, ship it.")], null, at, null, at)];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll(".hand-off-note")).toHaveLength(1));
      await feed.settleAsync();
      const note = Required.of(feed.element().querySelector<HTMLElement>(".hand-off-note")).getBoundingClientRect();
      const bubble = Required.of([...feed.element().querySelectorAll<HTMLElement>(".nol-message-bubble .nol-message-content")].at(-1)).getBoundingClientRect();
      const probe = Required.of(feed.element().querySelector<HTMLElement>(".end-notes")).appendChild(document.createElement("div"));
      probe.style.width = "var(--nol-space-3)";
      const space = probe.getBoundingClientRect().width;
      probe.remove();

      AppearanceFixture.expectPixels(bubble.top - note.bottom, space * 2);
    });

    it("draws a reply that ran no turn at a usage limit as one muted line with its glyph in place of the reply, on the reply column's edges", async () => {
      const at = SampleData.timestamp;
      const handedOff = "Bob handed off to Rita: out of usage";
      const noOneLeft = "Bob is out of usage, and no teammate it hands off to has usage left. Nothing more runs until you send again.";
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at),
        HistorySamples.usageReply("r1", 1, handedOff, true),
        new Message("r2", "c3", 2, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Capped it.")], SampleData.provenance, at, at, at),
        new Message("q3", "c3", 3, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Try again.")], null, at, null, at),
        HistorySamples.usageReply("r4", 4, noOneLeft, false)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 5).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect([rows.usageLines().length, rows.replyOf("Capped it.")]).toEqual([2, expect.anything()]));
      await feed.settleAsync();
      const reply = ReplyRows.bounds(rows.replyOf("Capped it."));
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.color = "CanvasText";
      const muted = forcedColors === "active" ? getComputedStyle(probe).color : AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted");
      probe.remove();

      expect(rows.usageLines().map(t => [t.querySelector("[role='note'] > .nol-teamrun-usage-hand-off-glyph")?.textContent?.trim(),
        t.querySelector("[role='note'] > .nol-teamrun-usage-hand-off-text")?.textContent?.trim()]))
        .toEqual([[Resources.usageHandedOffGlyph, handedOff], [Resources.usageStoppedGlyph, noOneLeft]]);
      expect(feed.element().querySelectorAll("nol-teamrun-history-message").length).toBe(3);
      for (const line of rows.usageLines()) {
        const glyph = ReplyRows.rectOf(line, "glyph");
        const text = ReplyRows.rectOf(line, "text");
        const shown = line.querySelector<HTMLElement>(".nol-teamrun-usage-hand-off-text") ?? line;
        const style = getComputedStyle(shown);
        expect(document.getElementById(line.closest("[role='article']")?.getAttribute("aria-labelledby") ?? "")).toBe(shown);
        AppearanceFixture.expectPixels(glyph.left, reply.left);
        AppearanceFixture.expectPixels(glyph.width, AppearanceFixture.measureLook("icon"));
        AppearanceFixture.expectPixels(text.left - glyph.right, AppearanceFixture.measureLook("space-2"));
        AppearanceFixture.expectPixels(text.top, glyph.top);
        AppearanceFixture.expectPixels(Number.parseFloat(style.fontSize), AppearanceFixture.measureLook("text-label"));
        AppearanceFixture.expectPixels(Number.parseFloat(style.lineHeight), AppearanceFixture.measureLook("line-label"));
        expect(text.right).toBeLessThanOrEqual(reply.right + 0.5);
        expect([style.color, getComputedStyle(line.querySelector(".nol-teamrun-usage-hand-off-glyph") ?? line).color]).toEqual([muted, muted]);
      }
    });

    it("draws a session reset as one muted line between two rules on the reply column's edges, in place of a message, with the messages around it as they were", async () => {
      const at = SampleData.timestamp;
      const reset = { source: "sessionReset", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null };
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at),
        new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Capped it.")], SampleData.provenance, at, at, at),
        new Message("n2", "c3", 2, MessageAuthor.TeamRun, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, "Context reset for Bob.", reset, at)], null, at, null, at),
        new Message("q3", "c3", 3, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Start over.")], null, at, null, at),
        new Message("r4", "c3", 4, MessageAuthor.Provider, "q3", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Started over.")], SampleData.provenance, at, at, at)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 5).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect([rows.sessionResetLines().length, rows.replyOf("Started over.")]).toEqual([1, expect.anything()]));
      await feed.settleAsync();
      const reply = ReplyRows.bounds(rows.replyOf("Capped it."));
      const line = Required.of(Required.of(rows.sessionResetLines()[0]).querySelector<HTMLElement>(".nol-teamrun-session-reset-line"));
      const text = Required.of(line.querySelector<HTMLElement>(".nol-teamrun-session-reset-text"));
      const bounds = line.getBoundingClientRect();
      const before = getComputedStyle(line, "::before");
      const after = getComputedStyle(line, "::after");
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.color = "CanvasText";
      const quiet = forcedColors === "active" ? getComputedStyle(probe).color : TokenColor.read("--nol-teamrun-quiet", feed.element());
      probe.remove();

      expect(text.textContent?.trim().startsWith("Bob's context reset by you · ")).toBe(true);
      expect([feed.element().querySelectorAll("nol-teamrun-history-message").length, getComputedStyle(text).color]).toEqual([4, quiet]);
      AppearanceFixture.expectPixels(bounds.left, reply.left);
      AppearanceFixture.expectPixels(bounds.right, reply.right);
      for (const rule of [before, after])
        expect([rule.borderTopStyle, Number.parseFloat(rule.borderTopWidth) > 0]).toEqual(["solid", true]);
    });

    it("draws a teammate's model and effort set for the chat as one muted note line, labelling its row, in place of a message, with the messages around it as they were", async () => {
      const at = SampleData.timestamp;
      const settings = { source: "memberSettings", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null,
        settings: { model: "opus", effort: "high", speed: null } };
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at),
        new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Capped it.")], SampleData.provenance, at, at, at),
        new Message("n2", "c3", 2, MessageAuthor.TeamRun, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, "Bob's model set.", settings, at)], null, at, null, at),
        new Message("q3", "c3", 3, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Try again.")], null, at, null, at),
        new Message("r4", "c3", 4, MessageAuthor.Provider, "q3", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Tried again.")], SampleData.provenance, at, at, at)];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 5).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect([feed.element().querySelectorAll("nol-teamrun-member-settings-line").length, rows.replyOf("Tried again.")])
        .toEqual([1, expect.anything()]));
      await feed.settleAsync();
      const line = Required.of(Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-member-settings-line"))
        .querySelector<HTMLElement>(".nol-teamrun-member-settings-line"));
      const text = Required.of(line.querySelector<HTMLElement>(".nol-teamrun-member-settings-text"));

      expect([line.getAttribute("role"), text.textContent?.trim().startsWith("You set Bob's model opus, effort High for this chat · ")])
        .toEqual(["note", true]);
      expect(document.getElementById(Required.of(Required.of(line.closest("[role='article']")).getAttribute("aria-labelledby")))).toBe(text);
      expect([feed.element().querySelectorAll("nol-teamrun-history-message").length, rows.sessionResetLines().length]).toEqual([4, 0]);
    });

    it("draws a teammate's wait for the person, and a TeamRun note of a source it doesn't know, as muted note lines that label their rows, never as messages", async () => {
      const at = SampleData.timestamp;
      const note = (id: string, sequence: number, text: string, payload: JsonObject): Message => new Message(id, "c3", sequence, MessageAuthor.TeamRun, null,
        MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, text, payload, at)], null, at, null, at);
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at),
        note("n1", 1, "Bob waits for the person's answer in chat \"Second\" (c2); later replies there go ahead.", { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }),
        note("n2", 2, "The lake detour is marked.", { source: "laterVersion" }),
        new Message("r3", "c3", 3, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Capped it.")], SampleData.provenance, at, at, at)];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 4).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect([feed.element().querySelectorAll("nol-teamrun-waiting-line").length, rows.usageLines().length, rows.replyOf("Capped it.")])
        .toEqual([1, 1, expect.anything()]));
      await feed.settleAsync();
      const reply = ReplyRows.bounds(rows.replyOf("Capped it."));
      const texts = [".nol-teamrun-waiting-text", ".nol-teamrun-usage-hand-off-text"].map(t => Required.of(feed.element().querySelector<HTMLElement>(t)));

      const words = texts.map(t => t.textContent?.replaceAll(/\s+/gu, " ").trim());
      expect([words[0]?.startsWith(`Bob${Resources.waitingLineWaited}`), words[0]?.endsWith(" · Second"), words[1]?.split(" · ")[0]])
        .toEqual([true, true, "The lake detour is marked."]);
      expect(texts.map(t => document.getElementById(Required.of(Required.of(t.closest("[role='article']")).getAttribute("aria-labelledby"))))).toEqual(texts);
      for (const glyph of [".nol-teamrun-waiting-glyph", ".nol-teamrun-usage-hand-off-glyph"])
        AppearanceFixture.expectPixels(Required.of(feed.element().querySelector(glyph)).getBoundingClientRect().left, reply.left);
      expect([feed.element().querySelectorAll("nol-teamrun-history-message").length, feed.element().textContent?.includes("No text")]).toEqual([2, false]);
    });

    it("draws a chat's wake that brought a reply as a closed line opened to its message, with no avatar and no wake row", async () => {
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      const at = SampleData.timestamp;
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask Bob.")], null, at, null, at),
        HistorySamples.chatWake("w1", 1, "r2"),
        new Message("r2", "c3", 2, MessageAuthor.Provider, "w1", MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, `Received a message from "Second".`,
          { source: "wakeReceived", ...HistorySamples.wakeView }, at), SampleData.detail(1, DetailKind.Text, "Thanks, Bob.")], SampleData.provenance, at, at, at),
        HistorySamples.chatWake("w3", 3, null)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 4).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("Thanks, Bob.")).toBeDefined());
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(2));
      await feed.settleAsync();
      const lines = [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line")];

      expect([rows.wakeLines().length, [...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id"))])
        .toEqual([0, ["q0", "r2"]]);
      expect(lines.map(t => [ReplyRows.textOf(t, ".sent-toggle").map(u => u.replaceAll(/\s+/gu, " ")),
        ReplyRows.textOf(t, ".work-text").map(u => u.replaceAll(/\s+/gu, " ")),
        t.querySelectorAll(".nol-avatar, .nol-message-author").length]))
        .toEqual([[["1 message from Bob"], ["From Bob · Done."], 0], [["1 message from Bob"], ["From Bob · Done."], 0]]);
      expect(rows.replyOf("Thanks, Bob.")?.querySelector("nol-teamrun-wake-line, .wake-line")).toBeNull();
      expect(feed.element().textContent).not.toMatch(/has ended|teamrun_list_messages|\(c2\)|n9/);
    });

    it("opens a chat at its end and keeps it there in every painted frame when its messages from other chats show open", async () => {
      const at = SampleData.timestamp;
      const done = Array.from({ length: 6 }, (_, i) => `Paragraph ${i} of what Bob did.`).join("\n\n");
      const messages = Array.from({ length: 8 }, (_, i) => [
        new Message(`q${i}`, "c3", 2 * i, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Ask Bob ${i}.`)], null, at, null, at),
        HistorySamples.chatWakeOf(`w${i}`, 2 * i + 1, [{ name: "Bob", status: MessageStatus.Completed, text: done }])]).flat();
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 16).toJson() : listed.pageOf(t));
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      await feed.openAsync("c1");
      await feed.settleAsync();

      const opened = await feed.paintedAsync(async () => {
        fixture.componentRef.setInput("chatId", "c3");
        await feed.openAsync("c3");
        await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entries").length).toBeGreaterThan(1)
          , MarkdownWait.coldImport);
        await feed.settleAsync();
      });

      expect([opened.places, opened.resizedRows]).toEqual([[0], []]);
    });

    it("keeps a chat at its end in every painted frame as its messages from other chats open, and as they fold again", async () => {
      const at = SampleData.timestamp;
      const done = Array.from({ length: 6 }, (_, i) => `Paragraph ${i} of what Bob did.`).join("\n\n");
      const messages = Array.from({ length: 8 }, (_, i) => [
        new Message(`q${i}`, "c3", 2 * i, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Ask Bob ${i}.`)], null, at, null, at),
        HistorySamples.chatWakeOf(`w${i}`, 2 * i + 1, [{ name: "Bob", status: MessageStatus.Completed, text: done }])]).flat();
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 16).toJson() : listed.pageOf(t));
      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line").length).toBeGreaterThan(1));
      await feed.settleAsync();
      expect(feed.fromEnd()).toBeLessThanOrEqual(1);
      const opened = (): number => feed.element().querySelectorAll("nol-teamrun-work-line .work-entries").length;

      const opening = await feed.paintedAsync(async () => {
        context.changeSetting(Resources.otherChatMessagesSetting, "Open");
        await Wait.until(() => expect(opened()).toBeGreaterThan(1), MarkdownWait.coldImport);
        await feed.settleAsync();
      });
      const folding = await feed.paintedAsync(async () => {
        context.changeSetting(Resources.otherChatMessagesSetting, "Folded");
        await Wait.until(() => expect(opened()).toBe(0));
        await feed.settleAsync();
      });

      expect([opening.places, folding.places]).toEqual([[0], [0]]);
      const grown = opening.heights;
      const shrunk = folding.heights;
      expect([grown.every((t, index) => index === 0 || t > Required.of(grown[index - 1])), shrunk.every((t, index) => index === 0 || t < Required.of(shrunk[index - 1]))])
        .toEqual([true, true]);
      expect([Required.of(grown.at(-1)) > Required.of(grown[0]), shrunk.at(-1)]).toEqual([true, grown[0]]);
    });

    it("draws a chat's wake as a closed line above the reply it started when the message the wake answers isn't in the chat, and reads every row", async () => {
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      const at = SampleData.timestamp;
      const messages = [HistorySamples.chatWake("w0", 0, "r1"),
        new Message("r1", "c3", 1, MessageAuthor.Provider, "w0", MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, `Received a message from "Second".`,
          { source: "wakeReceived", ...HistorySamples.wakeView }, at), SampleData.detail(1, DetailKind.Text, "Thanks, Bob.")], SampleData.provenance, at, at, at)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 2).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("Thanks, Bob.")).toBeDefined());
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(1));
      await feed.settleAsync();

      expect([ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-text")
        .map(t => t.replaceAll(/\s+/gu, " ")),
        [...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id")), feed.element().textContent])
        .toEqual([["From Bob · Done."], ["r1"], expect.not.stringContaining("couldn't load")]);
    });

    it("lists each reply of a mixed chat's wake as its own entry of one line, a failed or interrupted one saying so", async () => {
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      const at = SampleData.timestamp;
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at),
        HistorySamples.chatWakeOf("w1", 1, [{ name: "Bob", status: MessageStatus.Completed, text: "The login fix is in." }, { name: "Carol", status: MessageStatus.Failed, text: null },
          { name: "Dave", status: MessageStatus.Interrupted, text: "Half of the tests ran." }]),
        HistorySamples.chatWakeOf("w2", 2, [{ name: "Alice", status: MessageStatus.Completed, text: "Reviewed." }])];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(4));
      await feed.settleAsync();
      const lines = [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line")];

      expect([rows.wakeLines().length, lines.map(t => [ReplyRows.textOf(t, ".sent-toggle").map(u => u.replaceAll(/\s+/gu, " ")),
        ReplyRows.textOf(t, ".work-text").map(u => u.replaceAll(/\s+/gu, " "))])]).toEqual([0, [[["4 messages from Bob, Carol, Dave, Alice"], [
        "From Bob · The login fix is in.", "Carol · Failed", "Dave · Interrupted", "From Alice · Reviewed."]]]]);
    });

    it("shows a wake whose only reply failed without text as a line that says why, above the folded reply it started", async () => {
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      const at = SampleData.timestamp;
      const failed = [{ name: "Bob", status: MessageStatus.Failed, text: null, ending: "failed: The disk is full", reason: "The disk is full" }];
      const wake = new Message("w1", "c3", 1, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Woken.",
        { source: "chatWake", wakeId: "w1-wake", wakeSourceMessageId: "q0", wakeReplyId: "r2", wakeChatId: "c2", wakeReplies: failed }, at)], null, at, null, at, [], null, null, [],
      new MessageSender("c2", "bob", "Bob"));
      const reply = new Message("r2", "c3", 2, MessageAuthor.Provider, "w1", MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, "Received a message from \"Notes\".",
        { source: "wakeReceived", wakeChatId: "c2", wakeReplies: failed }, at), SampleData.detail(1, DetailKind.Text, "I'll ask Bob again.")], SampleData.provenance, at, at, at);
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at), wake, reply];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(1));
      await feed.settleAsync();

      expect([rows.wakeLines().length, ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-text").map(t => t.replaceAll(/\s+/gu, " "))])
        .toEqual([0, ["Bob · Failed: The disk is full"]]);
      expect(feed.element().textContent).toContain("I'll ask Bob again.");
    });

    it("shows one stop of several replies as one row that opens to the messages they were for", async () => {
      const at = SampleData.timestamp;
      const stopped = ["Fix the login", "Run the tests", "Ship it"].map((t, index) => ({ name: "Bob", status: MessageStatus.Cancelled, text: null, ending: "was stopped by the person",
        stop: "s1", stoppedBy: null, asked: t, ...index === 0 ? {} : { unread: true } }));
      const wake = new Message("w1", "c3", 1, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Woken.",
        { source: "chatWake", wakeId: "w1-wake", wakeSourceMessageId: "q0", wakeChatId: "c2", wakeReplies: stopped }, at)], null, at, null, at, [], null, null, [],
      new MessageSender("c2", "bob", "Bob"));
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at), wake];
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 2).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line button.work-row")).toHaveLength(1));
      const closed = ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-text").map(t => t.replaceAll(/\s+/gu, " "));
      feed.element().querySelector<HTMLElement>("nol-teamrun-work-line button.work-row")?.click();

      await Wait.until(() => expect([...feed.element().querySelectorAll(".work-message li")].map(t => t.textContent?.trim()))
        .toEqual(["Fix the login", "Run the tests (not read)", "Ship it (not read)"]), MarkdownWait.coldImport);
      expect(closed).toEqual(["Bob · 3 replies stopped by you"]);
      expect(feed.element().querySelector(".work-message p")?.textContent?.trim()).toBe("3 replies stopped by you");
    });

    it("opens the line and flashes only the entry whose reply holds a search hit's words, among a wake's several replies, until the flash ends", async () => {
      const at = SampleData.timestamp;
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at),
        HistorySamples.chatWakeOf("w1", 1, [{ name: "Bob", status: MessageStatus.Completed, text: "The login fix is in." },
          { name: "Carol", status: MessageStatus.Completed, text: "Tests pass." }, { name: "Dave", status: MessageStatus.Completed, text: "Docs updated." }])];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 2).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line")).toHaveLength(1));
      await feed.settleAsync();
      const opened = (): (string | null)[] => [...feed.element().querySelectorAll(".work-open")].map(t => t.getAttribute("aria-expanded"));
      const flashing = (): boolean[] => [...feed.element().querySelectorAll(".work-entry")].map(t => t.classList.contains("work-entry-flashing"));
      expect([opened(), flashing()]).toEqual([["false"], []]);

      await feed.store().showMessage(new ChatSearchHit("c3", "p1", "Team", "w1", "Tests pass.", at, 1), "tests pass");

      await Wait.until(() => expect([opened(), flashing()]).toEqual([["true"], [false, true, false]]));
      const style = getComputedStyle(Required.of(feed.element().querySelectorAll(".work-entry")[1]), "::after");
      expect([ReplyRows.textOf(Required.of(feed.element().querySelector<HTMLElement>(".work-entry-flashing")), ".work-text")
        .map(t => t.replaceAll(/\s+/gu, " ")),
        style.animationName.endsWith("nol-teamrun-jump-mark"), style.animationDuration]).toEqual([["From Carol · Tests pass."], true, "1.6s"]);
      clock.advance(Resources.flashMilliseconds - 1);
      fixture.detectChanges();
      expect(flashing()).toEqual([false, true, false]);
      clock.advance(1);
      fixture.detectChanges();
      expect([opened(), flashing()]).toEqual([["true"], [false, false, false]]);
    });

    it("opens a wake's line to one entry per reply, each a row high and a row's gap below the one before", async () => {
      const at = SampleData.timestamp;
      const messages = [
        new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null,
          at),
        HistorySamples.chatWakeOf("w1", 1, [{ name: "Bob", status: MessageStatus.Completed, text: "The login fix is in." },
          { name: "Carol", status: MessageStatus.Completed, text: "Tests pass." }, { name: "Dave", status: MessageStatus.Completed, text: "Docs updated." }])];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
          ? new MessagePage(messages, false, false, 2).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line")).toHaveLength(1));
      await feed.settleAsync();
      Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-open")).click();
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(3));
      await feed.settleAsync();
      const entries = [...feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")].map(t => t.getBoundingClientRect());

      for (const entry of entries)
        AppearanceFixture.expectPixels(entry.height, AppearanceFixture.measureLook("row-height"));
      for (const [index, entry] of entries.slice(1).entries())
        AppearanceFixture.expectPixels(entry.top - Required.of(entries[index]).bottom, AppearanceFixture.measureLook("row-gap"));
    });

    it("sets a person's message a space-2 less a half space under a wake's line, and gives the line and every reply no gap of its own", async () => {
      const at = SampleData.timestamp;
      const sentOn = (id: string, sequence: number, asked: string): Message => new Message(id, "c3", sequence, MessageAuthor.Provider, asked,
        MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Sending it on."),
          SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "@Bob check it" }),
          SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))], SampleData.provenance, at, at, at);
      const asked = (id: string, sequence: number): Message => new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at);
      const messages = [asked("q0", 0), sentOn("r1", 1, "q0"),
        HistorySamples.chatWakeOf("w2", 2, [{ name: "Bob", status: MessageStatus.Completed, text: "Done." }]), asked("q3", 3),
        sentOn("r4", 4, "q3"), asked("q5", 5)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
          ? new MessagePage(messages, false, false, 6).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(5));
      await feed.settleAsync();
      const padding = (selector: string): number => Number.parseFloat(getComputedStyle(Required.of(feed.element().querySelector<HTMLElement>(selector)))
        .paddingBlockStart);

      AppearanceFixture.expectPixels(padding('nol-teamrun-history-message[data-message-id="q3"]'),
        AppearanceFixture.measureLook("space-2") - AppearanceFixture.measureLook("space-half"));
      for (const selector of ["nol-teamrun-work-line", ...["r1", "r4", "q5"].map(t => `nol-teamrun-history-message[data-message-id="${t}"]`)])
        AppearanceFixture.expectPixels(padding(selector), 0);
    });

    it("sets a reply a space-1 under the note line before it, and gives a note row of its own its note-row padding", async () => {
      const at = SampleData.timestamp;
      const note = (sequence: number, payload: JsonObject): Message => new Message(`n${sequence}`, "c3", sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Note, "The lake detour is marked.", payload, at)], null, at, null, at);
      const replied = (sequence: number): Message => new Message(`r${sequence}`, "c3", sequence, MessageAuthor.Provider, "q0", MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, "Capped it.")], SampleData.provenance, at, at, at);
      const asked = (sequence: number): Message => new Message(`q${sequence}`, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at);
      const payloads: readonly JsonObject[] = [{ source: "sessionReset", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null },
        { source: "memberSettings", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null, settings: { model: "opus", effort: "high", speed: null } },
        { source: "sessionCompacted", teammateName: "Bob" }, { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }, { source: "laterVersion" }];
      const notes = [HistorySamples.usageReply("n1", 1, "Bob handed off to Rita: out of usage", true), ...payloads.map((t, index) => note(3 * index + 4, t))];
      const messages = [...notes.flatMap((t, index) => [asked(3 * index), t, replied(3 * index + 2)]), asked(18),
        note(19, { source: "laterVersion" }), note(20, { source: "laterVersion" })];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 21).toJson() : listed.pageOf(t));
      feed.element().style.height = "3000px";

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-history-message").length).toBe(13), MarkdownWait.coldImport);
      await feed.settleAsync();
      const probe = feed.element().appendChild(document.createElement("div"));
      probe.style.paddingBlockStart = "var(--nol-teamrun-part-gap)";
      const partGap = Number.parseFloat(getComputedStyle(probe).paddingBlockStart);
      probe.remove();
      const [space2, half, line] = ["space-2", "space-half", "line-label"].map(t => AppearanceFixture.measureLook(t));
      const noteRows = [...feed.element().querySelectorAll<HTMLElement>(".note-row")];

      for (const index of [0, 1, 2, 3, 4, 5])
        AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(Required.of(feed.element()
          .querySelector<HTMLElement>(`nol-teamrun-history-message[data-message-id="r${3 * index + 2}"]`))).paddingBlockStart),
          AppearanceFixture.measureLook("space-1"));
      expect(noteRows.map(t => t.classList.contains("after-work"))).toEqual([false, false, false, false, false]);
      for (const row of noteRows)
        AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(row).paddingBlockStart),
          partGap - Required.of(space2) - Required.of(half) - Required.of(line) / 2);
    });

    it("draws the note lines that follow a reply in its own row, each the gap of two paragraphs below the text or line above it, capitals to baseline, above the reply's footer", async () => {
      const at = SampleData.timestamp;
      const note = (sequence: number, payload: JsonObject): Message => new Message(`n${sequence}`, "c3", sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Note, "The lake detour is marked.", payload, at)], null, at, null, at);
      const replied = (id: string, sequence: number, text: string): Message => new Message(id, "c3", sequence, MessageAuthor.Provider, "q0", MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, text)], SampleData.provenance, at, at, at);
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at),
        replied("r1", 1, "Capped it."), note(2, { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }), HistorySamples.usageReply("n3", 3, "Bob handed off to Rita: out of usage", true),
        note(4, { source: "laterVersion" }), replied("r5", 5, "Checked it."), note(6, { source: "sessionReset", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null })];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 7).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      const reply = (): HTMLElement => Required.of(feed.element().querySelector<HTMLElement>('nol-teamrun-history-message[data-message-id="r1"]'));
      await Wait.until(() => expect([reply().querySelectorAll(".nol-teamrun-note-line-text").length, rows.replyOf("Checked it."), rows.sessionResetLines().length])
        .toEqual([3, expect.anything(), 1]), MarkdownWait.coldImport);
      await feed.settleAsync();
      const lines = [...reply().querySelectorAll<HTMLElement>(".nol-teamrun-note-line-text")];
      const texts = [Required.of(reply().querySelector<HTMLElement>(".nol-markdown-paragraph")), ...lines];
      const edges = texts.map(t => VisibleText.edgesOf(t));
      const gaps = edges.slice(1).map((t, index) => t.capitals - Required.of(edges[index]).baseline);
      const probe = Required.of(reply().querySelector("nol-message")).appendChild(document.createElement("div"));
      probe.style.paddingBlockStart = "var(--nol-message-text-gap)";
      const gap = Number.parseFloat(getComputedStyle(probe).paddingBlockStart);
      probe.remove();

      expect(gap).toBeGreaterThan(AppearanceFixture.measureLook("message-block-gap"));
      for (const [index, shown] of gaps.entries())
        expect(Math.abs(shown - gap), `${gaps.join()} for ${gap}`).toBeLessThan(index === 0 ? 1 : 2.5);
      expect(Required.of(reply().querySelector(".nol-message-footer")).getBoundingClientRect().top).toBeGreaterThan(Required.of(edges.at(-1)).baseline);
      for (const line of reply().querySelectorAll(".nol-teamrun-note-line"))
        AppearanceFixture.expectPixels(line.getBoundingClientRect().left, Required.of(texts[0]).getBoundingClientRect().left);
      expect([feed.element().querySelectorAll("nol-teamrun-waiting-line").length, rows.usageLines().length]).toEqual([1, 2]);

      context.emit(EventName.MessageUpdated, replied("r5", 5, "Checked it twice.").toJson());
      await Wait.until(() => expect(rows.replyOf("Checked it twice.")).toEqual(expect.anything()));
      await feed.settleAsync();
      expect([...reply().querySelectorAll(".nol-teamrun-note-line-text")].every((t, index) => t === lines[index])).toBe(true);
    });

    it("draws a note line under a reply that ends on a folded To line, above its footer, and the next message below that", async () => {
      const at = SampleData.timestamp;
      const asked = (id: string, sequence: number): Message => new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, "Ask the team.")], null, at, null, at);
      const messages = [asked("q0", 0), new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Sending it on."),
        SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "@Bob check it" }),
        SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))], SampleData.provenance, at, at, at),
        new Message("n2", "c3", 2, MessageAuthor.TeamRun, null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Note, "Went ahead.", { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" }, at)], null, at, null, at), asked("q3", 3)];
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 4).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      const row = (id: string): HTMLElement => Required.of(feed.element().querySelector<HTMLElement>(`nol-teamrun-history-message[data-message-id="${id}"]`));
      await Wait.until(() => expect([row("r1").querySelectorAll(".run-note").length, row("r1").querySelectorAll(".reply-note-line").length, row("q3")])
        .toEqual([1, 1, expect.anything()]), MarkdownWait.coldImport);
      await feed.settleAsync();
      const line = Required.of(row("r1").querySelector(".reply-note-line"));
      const footer = Required.of(row("r1").querySelector(".nol-message-footer"));

      expect(SteeredMessage.isAbove(row("r1").querySelector(".run-note"), line)).toBe(true);
      expect(SteeredMessage.isAbove(line, footer)).toBe(true);
      expect(SteeredMessage.isAbove(footer, row("q3"))).toBe(true);
    });

    it("draws a From line on a reply's To line's left edge, font, colour and height, with no avatar, at a width where the avatar hangs", async () => {
      const at = SampleData.timestamp;
      const messages = [
        new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask Bob.")], null, at, null, at),
        new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Asking."),
          new MessageDetail(1, DetailKind.Text, "Please check the login.", { replyTo: new MessageSender("c2", "bob", "Bob").toJson() }, at)],
          SampleData.provenance, at, at, at),
        HistorySamples.chatWake("w2", 2, null)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
          ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));
      feed.element().style.width = "1200px";

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelectorAll(".sent-line").length).toBe(2), MarkdownWait.coldImport);
      await feed.settleAsync();
      const sent = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-history-message .sent-line"));
      const from = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .sent-line"));
      const look = (line: HTMLElement): readonly string[] => {
        const style = getComputedStyle(Required.of(line.querySelector<HTMLElement>(".sent-toggle")));
        return [style.color, style.fontSize, style.fontFamily, style.lineHeight];
      };
      const left = (line: HTMLElement): number => Required.of(line.querySelector<HTMLElement>(".sent-toggle")).getBoundingClientRect().left;

      AppearanceFixture.expectPixels(left(from), left(sent));
      AppearanceFixture.expectPixels(from.getBoundingClientRect().height, sent.getBoundingClientRect().height);
      expect(look(from)).toEqual(look(sent));
      expect([ReplyRows.textOf(from, ".sent-toggle").map(t => t.replaceAll(/\s+/gu, " ")),
        Required.of(from.closest("nol-teamrun-work-line")).querySelectorAll(".nol-avatar").length]).toEqual([["1 message from Bob"], 0]);
    });

    it("opens a reply's Worked for and shows the folded text that holds a search hit's words when search shows the reply, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const messages = [WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "The build passed.", 0, 60,
        [SampleData.detail(0, DetailKind.Text, "Looked at the build cache."), new MessageDetail(2, DetailKind.Command, "> npm run build", { tool: "Bash" }, WakeChat.at(10))])];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 2).toJson() : listed.pageOf(t));
      clock.advance(230_000);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("The build passed.")).toBeDefined());
      await feed.settleAsync();
      const reply = Required.of(rows.replyOf("The build passed."));
      expect([reply.querySelector(".activity-toggle")?.getAttribute("aria-expanded"), reply.querySelector("nol-teamrun-activity-block")])
        .toEqual(["false", null]);

      await feed.store().showMessage(new ChatSearchHit("c3", "p1", "Build", "r1", "Looked at the build cache.", WakeChat.at(0), 1), "build cache");

      await Wait.until(() => expect(reply.querySelector(".activity-toggle")?.getAttribute("aria-expanded")).toBe("true"));
      await Wait.until(() => expect(reply.querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Looked at the build cache."), MarkdownWait.coldImport);
    });

    it("groups a person's messages under one avatar and name line, starts a new one at another sender, on a new day or after a gap of 10 minutes or more, and joins a reply to the one before it under that reply's name row", async () => {
      const start = Date.parse(SampleData.timestamp);
      const day = new Date(start + 1_200_000);
      day.setHours(24, 0, 0, 0);
      const midnight = (day.getTime() - start) / 1000;
      const [asked, blocking, late, looking, docs, before, after] = ["Is the build green?", "It blocks the release.", "Any news?", "Looking now.", "The docs build too.", "Before midnight.",
        "After midnight."] as const;
      const texts = [asked, blocking, late, looking, docs, before, after];
      const messages = [WakeChat.asked("q0", 0, asked, 0), WakeChat.asked("q1", 1, blocking, 60), WakeChat.asked("q2", 2, late, 660), WakeChat.reply("r3", 3, "q2", looking, 670, 10, []),
        WakeChat.reply("r4", 4, "q2", docs, 700, 10, []), WakeChat.asked("q5", 5, before, midnight - 60), WakeChat.asked("q6", 6, after, midnight + 60)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 7).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf(after)).toBeDefined());
      await feed.settleAsync();

      expect(texts.map(t => [KitMessage.isContinuation(rows.replyOf(t)), rows.headersOf(t)]))
        .toEqual([[false, 0], [true, 0], [false, 0], [false, 1], [true, 0], [false, 0], [false, 0]]);
    });

    it.each(FooterFollowerCase.every)(
      "starts the row after a reply, with $first first, $place, with the footer shown $shown",
      async ({ next, footerAlways, isJoined }) => {
      const messages = [WakeChat.asked("q0", 0, "Tidy the notes.", 0), WakeChat.reply("r1", 1, "q0", "Sent it to DEV4.", 1, 10, []), next];
      context
        .answer(MethodName.MessagePage,
          t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, messages.length).toJson() : listed.pageOf(t));
      if (footerAlways)
        context.changeSetting(Resources.messageFooterSetting, Resources.messageFooterAlways);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      const firstOf = (): HTMLElement | null => !isJoined ? feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-head")
        : rows.lastRow()?.querySelector<HTMLElement>(".nol-message-content > .nol-message-part:not(:empty)") ?? null;
      await Wait.until(() => expect([rows.replyOf("Sent it to DEV4."), firstOf()]).toEqual([expect.anything(), expect.anything()]));
      await feed.settleAsync();
      const earlier = rows.replyOf("Sent it to DEV4.");
      const first = Required.of(firstOf());
      const buttonsOf = (row: HTMLElement | undefined): DOMRect[] => [...row?.querySelectorAll(".nol-message-footer .nol-icon-button-glyph") ?? []].map(t => t.getBoundingClientRect());
      const buttons = buttonsOf(earlier);

      if (isJoined) {
        expect([earlier?.contains(first), buttons.length, buttonsOf(rows.lastRow()).length, rows.lastRow()?.classList.contains("in-work-line")])
          .toEqual([false, 2, 0, false]);
        return;
      }
      expect([earlier?.contains(first), buttons.length > 0]).toEqual([false, true]);
      const probe = feed.element().appendChild(document.createElement("div"));
      probe.style.paddingBlockStart = "calc(var(--nol-teamrun-part-gap) - var(--nol-space-2) - var(--nol-space-half) - var(--nol-line-label) / 2)";
      const gap = Number.parseFloat(getComputedStyle(probe).paddingBlockStart);
      probe.remove();
      AppearanceFixture.expectPixels(first.getBoundingClientRect().top - ReplyRows.bounds(earlier).bottom, gap);
      expect(MessageGlyphs.capsTopOf(first) - Math.max(...buttons.map(t => t.bottom))).toBeGreaterThanOrEqual(gap - 0.5);
    });

    it("groups by the minutes in Group messages within: at 0 every message shows its own avatar and name, and at 30 a 20-minute gap still joins", async () => {
      const [asked, soon, later] = ["Is the build green?", "It blocks the release.", "Any news?"] as const;
      const messages = [WakeChat.asked("q0", 0, asked, 0), WakeChat.asked("q1", 1, soon, 1), WakeChat.asked("q2", 2, later, 1201)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));
      context.changeSetting(Resources.groupMinutesSetting, 0);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf(later)).toBeDefined());
      await feed.settleAsync();
      const none = [asked, soon, later].map(t => KitMessage.isContinuation(rows.replyOf(t)));
      context.changeSetting(Resources.groupMinutesSetting, 30);
      await Wait.until(() => expect([asked, soon, later].map(t => KitMessage.isContinuation(rows.replyOf(t)))).toEqual([false, true, true]));

      expect(none).toEqual([false, false, false]);
    });

    it("joins a reply 9 minutes 59 seconds after the one before under that reply's name row, gives a stopped reply its own, which also counts what the reply after it still runs, a send from outside its own avatar and name line, and lists sends from other chats on one line",
      async () => {
        const [first, onTime, stopped, checking, asked, again, elsewhere, outside, outsideAgain] = ["First pass done.", "Nearly ten minutes on.", "Stopped there.",
          "Running the checks.", "Can you look?", "Still there?", "From the other chat.", "From outside.", "Outside again."] as const;
        const texts = [first, onTime, stopped, checking, asked, again, elsewhere, outside, outsideAgain];
        const alice = WakeChat.fromChat("c1", "alice", "Alice");
        const codex = WakeChat.fromOutside("c1", "Codex on alpha");
        const messages = [WakeChat.asked("q0", 0, "Review the branch.", 0), WakeChat.reply("r1", 1, "q0", first, 10, 5, []),
          WakeChat.reply("r2", 2, "q0", onTime, 609, 5, []), WakeChat.stopped("r3", 3, "q0", stopped, 620), WakeChat.reply("r4", 4, "q0", checking, 630, 5, []),
          WakeChat.sent("s5", 5, asked, 640, alice), WakeChat.sent("s6", 6, again, 650, alice),
          WakeChat.sent("s7", 7, elsewhere, 660, WakeChat.fromChat("c2", "alice", "Alice")),
          WakeChat.sent("s8", 8, outside, 670, codex), WakeChat.sent("s9", 9, outsideAgain, 680, codex)];
        context.changeSetting(Resources.otherChatMessagesSetting, "Open");
        const running = new BackgroundTask("b1", "c3", "r4", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(632), null, "");
        context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
        context.answer(MethodName.MessagePage,
          t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 10).toJson() : listed.pageOf(t));

        fixture.componentRef.setInput("chatId", "c3");
        await feed.openAsync("c3");
        await Wait.until(() => expect(rows.replyOf(outsideAgain)).toBeDefined());
        await Wait.until(() => expect([stopped, checking].map(t => rows.replyOf(t)?.querySelectorAll(".nol-teamrun-running-tasks").length)).toEqual([1, 0]));
        await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line")).toHaveLength(1));
        await feed.settleAsync();
        await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry .work-text")).toHaveLength(3));
        await feed.settleAsync();
        const opened = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));
        const sent: readonly string[] = [asked, again, elsewhere];

        expect(texts.filter(t => !sent.includes(t)).map(t => [KitMessage.isContinuation(rows.replyOf(t)), rows.headersOf(t)]))
          .toEqual([[false, 1], [true, 0], [false, 1], [true, 0], [false, 1], [false, 1]]);
        expect([ReplyRows.textOf(opened, ".sent-toggle").map(t => t.replaceAll(/\s+/gu, " ")),
          ReplyRows.textOf(opened, ".work-text").map(t => t.replaceAll(/\s+/gu, " ")),
          opened.querySelectorAll(".nol-avatar, .nol-message-author").length]).toEqual([["3 messages from Alice"], sent.map(t => `From Alice · ${t}`), 0]);
      });

    it.each([["after a reply with no steps", 0], ["after a reply with steps, before its own first one", 1]])(
      "lists a running wake reply's own commands %s in order in its last steps entry on its opened line, after its text, named by the newest, each staying in its place as it ends, with only a reply's last text shown",
      async (_, earlier) => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.",
        { source: "wake", description: "Run the tests" }, WakeChat.at(0));
      const [testing, building, linting] = ["Run the tests", "Build the app", "Lint the code"]
        .map((title, index) => new MessageDetail(index * 2 + 1, DetailKind.Command, `> ${title}`,
          { tool: "Bash", title, toolUseId: `b${index}` }, WakeChat.at(110)));
      const words = SampleData.detail(2, DetailKind.Text, "The tests are running.");
      const started = earlier === 0 ? [woke, Required.of(testing), words] : [woke, words];
      const [first, second] = [[...started, Required.of(building)], [...started, Required.of(building), Required.of(linting)]];
      const before = Array.from({ length: earlier }, (_, index) => new MessageDetail(index, DetailKind.Command, "> npm ci",
        { tool: "Bash", title: "Install the packages", toolUseId: "b9" }, WakeChat.at(10)));
      const messages = [WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, before),
        WakeChat.woken(started)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
          ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelector("nol-teamrun-work-line .work-open")).not.toBeNull());
      await feed.settleAsync();
      Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-open")).click();
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry").length).toBeGreaterThan(0));
      await feed.settleAsync();
      const calls = (): readonly Element[] => [...feed.element().querySelectorAll("nol-teamrun-work-line .work-body li.call")];
      const titles: (readonly string[])[] = [];
      const places: number[] = [];
      const ended: number[] = [];
      for (const [details, title] of [[first, "Build the app"], [second, "Lint the code"]] as const) {
        places.push(calls().at(-1)?.getBoundingClientRect().top ?? Number.NaN);
        context.emit(EventName.MessageUpdated, WakeChat.woken(details).toJson());
        await Wait.until(() => expect(ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-entry:last-child") ?? undefined,
          ".work-text > span:first-child")).toEqual([title]));
        const steps = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-entry:last-child button.work-row"));
        if (steps.getAttribute("aria-expanded") === "false")
          steps.click();
        await Wait.until(() => expect(calls().at(-1)?.querySelector(".call-title")?.getAttribute("title")).toBe(title));
        await feed.settleAsync();
        titles.push(calls().map(t => t.querySelector(".call-title")?.getAttribute("title") ?? ""));
        ended.push(calls().at(-2)?.getBoundingClientRect().top ?? Number.NaN);
      }

      expect([feed.element().querySelectorAll("nol-teamrun-work-line .work-entry").length, titles])
        .toEqual([earlier === 0 ? 4 : 3, [["Build the app"], ["Build the app", "Lint the code"]]]);
      AppearanceFixture.expectPixels(Required.of(ended[1]), Required.of(places[1]));
    });

    it("opens a running wake's command from its line, its text an entry that doesn't open, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.", { source: "wake", description: "Run the tests" }, WakeChat.at(0));
      const testing = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, WakeChat.at(110));
      const woken = new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Running, [woke, testing, SampleData.detail(2, DetailKind.Text, "The tests are running.")],
        SampleData.provenance, WakeChat.at(100), WakeChat.at(100), null);
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
        ? new MessagePage([WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, [])], false, false, 2).toJson()
        : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("Started the build.")).toBeDefined());
      await feed.settleAsync();
      context.emit(EventName.MessageCreated, woken.toJson());
      await Wait.until(() => expect(feed.element().querySelector("nol-teamrun-work-line .work-open")).not.toBeNull());
      await feed.settleAsync();
      Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-open")).click();
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(3));
      await feed.settleAsync();
      const entries = [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line .work-entry")];
      expect(entries.map(t => t.querySelector(".work-row")?.getAttribute("aria-expanded") ?? null)).toEqual([null, null, "false"]);

      Required.of(entries[2]?.querySelector<HTMLElement>("button.work-row")).click();

      await Wait.until(() => expect(feed.element().querySelector("nol-teamrun-work-line .work-body")?.textContent).toContain("npm test"),
        MarkdownWait.coldImport);
      expect(feed.element().querySelector("nol-teamrun-work-line button.work-row")?.getAttribute("aria-expanded")).toBe("true");
    });

    it("lists only a running wake's own steps on its line when the reply it continues ran a step with the same number, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.", { source: "wake", description: "Run the tests" }, WakeChat.at(0));
      const building = new MessageDetail(2, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b1" }, WakeChat.at(10));
      const testing = new MessageDetail(2, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, WakeChat.at(110));
      const messages = [WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, [building]),
        new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Running, [woke, testing], SampleData.provenance, WakeChat.at(100), WakeChat.at(100), null)];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(feed.element().querySelector("nol-teamrun-work-line .work-open")).not.toBeNull());
      await feed.settleAsync();

      Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line .work-open")).click();
      await Wait.until(() => expect(feed.element().querySelectorAll("nol-teamrun-work-line .work-entry")).toHaveLength(2));
      for (const row of feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line button.work-row"))
        row.click();
      await feed.settleAsync();

      const line = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));
      expect([ReplyRows.textOf(line, ".work-text > span:first-child"), line.textContent.includes("npm test"), line.textContent.includes("npm run build")])
        .toEqual([["Run the tests", "Running a command"], true, false]);
    });

    it.each([["every step folded", false], ["only a reply's last text shown", true]])(
      "draws each ended wake reply on a row of its own, joined under the name row of the reply it follows with one Worked for for both, and on a name row after a person's message, and a running one on a line that counts its commands and streams its newest text with one dot and Stop, with %s", async (_, isLastTextOnly) => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.", { source: "wake", description: "Run the tests" }, WakeChat.at(0));
      const step = new MessageDetail(2, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b1" }, WakeChat.at(100));
      const testing = new MessageDetail(2, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, WakeChat.at(210));
      const messages = [WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, []),
        WakeChat.reply("w2", 2, "r1", "The build passed.", 100, 30, [woke, step]), WakeChat.asked("q3", 3, "Thanks.", 150),
        WakeChat.reply("w4", 4, "r1", "One more task ended.", 160, 10, [woke]),
        WakeChat.reply("w5", 5, "w4", "The tests are running.", 200, null, [woke, testing])];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 6).toJson() : listed.pageOf(t));
      clock.advance(230_000);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-live .work-words"))
        .toEqual(["The tests are running."]));
      await feed.settleAsync();
      const line = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));

      expect([...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id")))
        .toEqual(["q0", "r1", "w2", "q3", "w4"]);
      expect(["Started the build.", "The build passed.", "One more task ended."].map(t => rows.replyOf(t)?.classList.contains("in-work-line")))
        .toEqual([false, false, false]);
      expect(["Started the build.", "The build passed."].map(t => rows.replyOf(t)?.querySelector(".name-text")?.textContent?.trim()))
        .toEqual([`${Resources.formatWorkedFor(Resources.formatDuration(90_000))}${isLastTextOnly ? " \u00b7 1 task finished" : ""}`, undefined]);
      expect([ReplyRows.textOf(line, ".sent-toggle .work-fixed").filter(t => t !== ""), line.querySelectorAll(".work-dot").length,
        line.querySelectorAll(".work-stop").length,
        feed.element().querySelectorAll("nol-teamrun-history-message .activity-dot").length]).toEqual([["1 task finished"], 1, 1, 0]);
    });

    it.each([["every step folded", false], ["only a reply's last text shown", true]])(
      "puts a wake reply that comes while the chat is open on a line of its own under the reply it continues, streaming its newest text with one dot and Stop, lists its steps when opened, and once it ends gives it a row of its own joined under that reply's name row, whose Worked for counts both, with %s", async (_, isLastTextOnly) => {
      context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.", { source: "wake", description: "Run the tests" }, WakeChat.at(0));
      const testing = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, WakeChat.at(110));
      const asked = new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Build and test it.")], null,
        WakeChat.at(0), null, WakeChat.at(0));
      const started = new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Started the build.")],
        SampleData.provenance, WakeChat.at(0), WakeChat.at(0), WakeChat.at(60));
      const woken = new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Running, [woke, testing, SampleData.detail(2, DetailKind.Text, "The tests are running.")],
        SampleData.provenance, WakeChat.at(100), WakeChat.at(100), null);
      const ended = new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Completed, woken.details, SampleData.provenance, WakeChat.at(100),
        WakeChat.at(100), WakeChat.at(140));
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage([asked, started], false, false, 2).toJson() : listed.pageOf(t));
      clock.advance(130_000);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("Started the build.")).toBeDefined());
      await feed.settleAsync();
      context.emit(EventName.MessageCreated, woken.toJson());
      await Wait.until(() => expect(ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined, ".work-live .work-words"))
        .toEqual(["The tests are running."]));
      await feed.settleAsync();
      const line = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));

      expect([[...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id")),
        ReplyRows.textOf(line, ".sent-toggle .work-fixed").filter(t => t !== ""),
        line.querySelectorAll(".work-dot").length, line.querySelectorAll(".work-stop").length,
        rows.replyOf("Started the build.")?.querySelector(".activity-dot") ?? null]).toEqual([["q0", "r1"], ["1 task finished"], 1, 1, null]);
      Required.of(line.querySelector<HTMLElement>(".work-open")).click();
      await Wait.until(() => expect(ReplyRows.textOf(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line") ?? undefined,
        ".work-text > span:first-child"))
        .toEqual(["The tests are running.", "Run the tests", "Running a command"]));

      context.emit(EventName.MessageUpdated, ended.toJson());
      await Wait.until(() => expect(rows.replyOf("The tests are running.")).toBeDefined());
      await feed.settleAsync();
      expect([feed.element().querySelectorAll("nol-teamrun-line-work").length,
        ...["Started the build.", "The tests are running."].map(t => rows.replyOf(t)?.querySelector(".name-text")?.textContent?.trim())])
        .toEqual([0, `${Resources.formatWorkedFor(Resources.formatDuration(100_000))}${isLastTextOnly ? " \u00b7 1 task finished" : ""}`, undefined]);
    });

    it.each([
      { name: "default fold", isLastTextOnly: false, stopsChat: false },
      { name: "last text only", isLastTextOnly: true, stopsChat: false },
      { name: "default fold, the whole chat stopped", isLastTextOnly: false, stopsChat: true },
      { name: "last text only, the whole chat stopped", isLastTextOnly: true, stopsChat: true }
    ])(
      "$name: says a stopped reply is stopping until it ends, and offers Stop for the turn Claude Code runs before it", async group => {
        context.changeSetting(Resources.showLastTextOnlySetting, group.isLastTextOnly);
        const asked = WakeChat.asked("q0", 0, "Carry on.", 0);
        const waiting = WakeChat.reply("r1", 1, "q0", "Reading the notes.", 0, null, []);
        const own = WakeChat.woken([new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, WakeChat.at(1))]);
        const cancels: string[] = [];
        const held = new DeferredResponse();
        context
          .answer(MethodName.MessageCancel, t => {
            cancels.push(MessageIdParams.fromJson(t).messageId);
            return held.promise;
          })
          .answer(MethodName.RunningRepliesStop, () => held.promise)
          .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage([asked, waiting], false, false, 2).toJson() : listed.pageOf(t));
        const stops = (): readonly HTMLElement[] => [...feed.element().querySelectorAll<HTMLElement>(".cancel, .work-stop")];
        const labels = (): readonly (string | undefined)[] => [...feed.element().querySelectorAll(".activity-label")].map(t => t.textContent.trim());

        fixture.componentRef.setInput("chatId", "c3");
        await feed.openAsync("c3");
        await Wait.until(() => expect(stops()).toHaveLength(1));
        if (group.stopsChat)
          void TestBed.inject(ChatStoreService).stopRunning("c3");
        else
          Required.of(stops()[0]).click();
        await Wait.until(() => expect([labels(), stops().map(t => t.getAttribute("aria-disabled"))]).toEqual([[Resources.stoppingLabel], ["true"]]));
        Required.of(stops()[0]).click();
        const asksOfOne = [...cancels];
        context.emit(EventName.MessageCreated, own.toJson());

        await Wait.until(() => expect(stops().some(t => Object.isNull(t.getAttribute("aria-disabled")))).toBe(true));
        const labelsWithOwnTurn = labels();
        stops().find(t => Object.isNull(t.getAttribute("aria-disabled")))?.click();
        await Wait.until(() => expect(stops().every(t => t.getAttribute("aria-disabled") === "true")).toBe(true));

        expect([asksOfOne, cancels, labelsWithOwnTurn]).toEqual(group.stopsChat ? [[], [own.id], [Resources.stoppingLabel]]
          : [["r1"], ["r1", own.id], [Resources.stoppingLabel]]);
      });

    it.each([
      { name: "default fold, a finished wake joined", isLastTextOnly: false, running: "r1" },
      { name: "last text only, a finished wake joined", isLastTextOnly: true, running: "r1" }
    ])("$name: keeps the dot, Working for and Stop on the running reply's name row, stops that reply, and ends with its Worked for", async group => {
      context.changeSetting(Resources.showLastTextOnlySetting, group.isLastTextOnly);
      const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, WakeChat.at(1));
      const building = new MessageDetail(0, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "b1" }, WakeChat.at(1));
      const head = WakeChat.reply("r1", 1, "q0", "Started the build.", 0, null, [building]);
      const wake = new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Completed,
        [woke, SampleData.detail(1, DetailKind.Text, "Nothing to do.")],
        SampleData.provenance, WakeChat.at(1), WakeChat.at(1), WakeChat.at(1.2));
      const ended = new Message(head.id, "c3", head.sequence, MessageAuthor.Provider, head.inReplyTo, MessageStatus.Completed, head.details,
        SampleData.provenance, head.createdAt, head.startedAt, WakeChat.at(130));
      const stopping = new DeferredResponse();
      context
        .answer(MethodName.MessageCancel, () => stopping.promise)
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
          ? new MessagePage([WakeChat.asked("q0", 0, "Build and test it.", 0), head, wake], false, false, 3).toJson() : listed.pageOf(t));
      clock.advance(130_000);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.workLines()).toHaveLength(3));
      await feed.settleAsync();

      expect([rows.workLines(), feed.element().querySelectorAll("nol-teamrun-work-line").length])
        .toEqual([ReplyRows.workLineAt(1, 3, Resources.formatWorkingFor("2m 10s"), true), 0]);
      const [line, stop] = [".activity-line", ".cancel"].map(t => Required.of(feed.element().querySelector<HTMLElement>(t)));
      const [lineBounds, stopBounds] = [Required.of(line).getBoundingClientRect(), Required.of(stop).getBoundingClientRect()];
      expect([stopBounds.top < lineBounds.bottom, stopBounds.bottom > lineBounds.top]).toEqual([true, true]);

      Required.of(stop).click();
      await Wait.until(() => expect(rows.workLines()).toEqual(ReplyRows.workLineAt(1, 3, Resources.stoppingLabel, true)));
      expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(group.running).toJson());
      stopping.resolve(ended.toJson());

      await Wait.until(() => expect(rows.workLines()).toEqual(ReplyRows.workLineAt(1, 3, Resources.formatWorkedFor("2m 10s"), false)));
    });

    it.each([{ name: "default fold", isLastTextOnly: false }, { name: "last text only", isLastTextOnly: true }])(
      "$name: keeps a running wake's dot, words and Stop on its own line under the ended reply it continues, stops that wake, and ends with its Worked for",
      async group => {
        context.changeSetting(Resources.showLastTextOnlySetting, group.isLastTextOnly);
        const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, WakeChat.at(1));
        const building = new MessageDetail(0, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "b1" }, WakeChat.at(1));
        const testing = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, WakeChat.at(110));
        const head = WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, [building]);
        const wake = WakeChat.woken([woke, testing]);
        const ended = new Message(wake.id, "c3", wake.sequence, MessageAuthor.Provider, wake.inReplyTo, MessageStatus.Completed, wake.details,
          SampleData.provenance, wake.createdAt, wake.startedAt, WakeChat.at(130));
        const stopping = new DeferredResponse();
        const live = (): readonly string[] => [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line:has(nol-teamrun-line-work)")]
          .map(t => [ReplyRows.textOf(t, "nol-teamrun-line-work .work-words").join("|"), `${t.querySelectorAll(".work-dot").length} dots`,
            `${t.querySelectorAll(".work-stop").length} Stop`].join(", "));
        context
          .answer(MethodName.MessageCancel, () => stopping.promise)
          .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
            ? new MessagePage([WakeChat.asked("q0", 0, "Build and test it.", 0), head, wake], false, false, 3).toJson() : listed.pageOf(t));
        clock.advance(130_000);

        fixture.componentRef.setInput("chatId", "c3");
        await feed.openAsync("c3");
        await Wait.until(() => expect(live()).toHaveLength(1));
        await feed.settleAsync();

        expect([rows.workLines(), live()]).toEqual([ReplyRows.workLineAt(1, 2, Resources.formatWorkedFor("1m 0s"), false),
          ["Running a command…, 1 dots, 1 Stop"]]);
        const [words, stop] = ["nol-teamrun-line-work .work-words", ".work-stop"].map(t => Required.of(feed.element().querySelector<HTMLElement>(t)));
        const [wordsBounds, stopBounds] = [Required.of(words).getBoundingClientRect(), Required.of(stop).getBoundingClientRect()];
        expect([stopBounds.top < wordsBounds.bottom, stopBounds.bottom > wordsBounds.top]).toEqual([true, true]);

        Required.of(stop).click();
        await Wait.until(() => expect(live()).toEqual([`${Resources.stoppingLabel}, 0 dots, 1 Stop`]));
        expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(wake.id).toJson());
        stopping.resolve(ended.toJson());

        await Wait.until(() => expect([rows.workLines().at(-1), live()]).toEqual([
            ReplyRows.workLineAt(0, 1, Resources.formatWorkedFor(group.isLastTextOnly ? "1m 30s" : "1m 0s"), false)[0], []]));
      });

    it.each([{ name: "the default fold", isLastTextOnly: false }, { name: "only a reply's last text shown", isLastTextOnly: true }])(
      "shows a woken reply whose own background task still runs in the group of the reply it continues from its first frame, counts the task on the group's header, and moves no reply when the task ends, and lists in the group's stats on the name row how long the work went on after the woken reply, with $name", async fold => {
        context.changeSetting(Resources.showLastTextOnlySetting, fold.isLastTextOnly);
        const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.", { source: "wake", description: "Run the tests" }, WakeChat.at(0));
        const messages = [WakeChat.asked("q0", 0, "Build and test it.", 0), WakeChat.reply("r1", 1, "q0", "Started the build.", 0, 60, []),
          WakeChat.reply("w2", 2, "r1", "The build passed.", 100, 30, [woke])];
        const running = new BackgroundTask("b1", "c3", "w2", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(110), null, "");
        context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
        context
          .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 3).toJson() : listed.pageOf(t));
        clock.advance(230_000);

        const states: string[] = [];
        const watch = new MutationObserver(() => {
          const shown = [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")];
          if (shown.length === 3)
            states.push(`${shown[1]?.classList.contains("follows-text")} ${shown[2]?.classList.contains("follows-text")}`);
        });
        watch.observe(feed.element(), { childList: true, subtree: true, attributes: true });

        fixture.componentRef.setInput("chatId", "c3");
        await feed.openAsync("c3");
        await Wait.until(() => expect(rows.replyOf("The build passed.")).toBeDefined());
        await feed.settleAsync();
        watch.disconnect();

        expect(states.length).toBeGreaterThan(0);
        expect(states).toEqual(states.map(() => "false true"));
        expect(["Started the build.", "The build passed."].map(t => rows.replyOf(t)?.classList.contains("follows-text"))).toEqual([false, true]);
        await Wait.until(() => expect(rows.replyOf("Started the build.")?.querySelector(".nol-teamrun-running-tasks")?.textContent?.trim()).toBe(Resources.formatRunningTasks(1)));
        expect(rows.replyOf("The build passed.")?.querySelector(".nol-teamrun-running-tasks")).toBeNull();
        const before = ["Started the build.", "The build passed."].map(t => Required.of(rows.replyOf(t)).getBoundingClientRect());
        const contentBottom = (): number => Required.of(rows.replyOf("The build passed.")?.querySelector(".nol-message-content")).getBoundingClientRect().bottom;
        const contentBefore = contentBottom();

        context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Completed, 0, WakeChat.at(200)).toJson());
        await Wait.until(() => expect(feed.element().querySelector(".nol-teamrun-running-tasks")).toBeNull());
        await feed.settleAsync();

        expect(["Started the build.", "The build passed."].map(t => rows.replyOf(t)?.classList.contains("follows-text"))).toEqual([false, true]);
        expect(["Started the build.", "The build passed."].map((t, index) => [Required.of(rows.replyOf(t)).getBoundingClientRect().top - Required.of(before[index]).top,
          Required.of(rows.replyOf(t)).getBoundingClientRect().height - Required.of(before[index]).height].map(u => Math.abs(u) < 0.5)))
          .toEqual([[true, true], [true, true]]);
        expect(Math.abs(contentBottom() - contentBefore)).toBeLessThan(0.5);
        expect(rows.replyOf("The build passed.")?.querySelector(".stats-button")).toBeNull();
        Required.of(rows.replyOf("Started the build.")?.querySelector<HTMLElement>(".stats-button")).click();
        await Wait.until(() => expect([...document.querySelectorAll(".cdk-overlay-container .stats-row")].map(t => t.textContent.trim()))
          .toContainEqual(expect.stringMatching(new RegExp(`${Resources.timeInBackgroundLabel}\\s*${Resources.formatDuration(70_000)}`, "u"))));
      });

    it("counts a reply's running background agents with its running task on its header, and once they end after it, lists in its stats how long the work went on by the agent that ended last", async () => {
      const agentOf = (sequence: number, description: string, status: SubAgentStatus, durationMs: number | null): MessageDetail =>
        new MessageDetail(sequence, DetailKind.SubAgent, description, new SubAgent(`a${sequence}`, "Explore", description, null, status, true, null, null, durationMs).toJson(),
          WakeChat.at(20));
      const working = [agentOf(2, "Search the code", SubAgentStatus.Running, null), agentOf(3, "Read the docs", SubAgentStatus.Running, null)];
      const reply = WakeChat.reply("r1", 1, "q0", "Started the search.", 0, 60, working);
      const running = new BackgroundTask("b1", "c3", "r1", "codex", "npm test", BackgroundTaskStatus.Running, null, WakeChat.at(30), null, "");
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
      context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3"
        ? new MessagePage([WakeChat.asked("q0", 0, "Find the old API calls.", 0), reply], false, false, 2).toJson() : listed.pageOf(t));
      clock.advance(230_000);

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await Wait.until(() => expect(rows.replyOf("Started the search.")?.querySelector(".nol-teamrun-running-tasks")?.textContent?.trim()).toBe("1 task, 2 agents running"));
      const chip = Required.of(rows.replyOf("Started the search.")?.querySelector<HTMLElement>(".nol-teamrun-running-tasks"));
      const parts = [...chip.querySelectorAll("button")];
      expect(parts.map(t => [t.textContent, t.getAttribute("aria-label")]))
        .toEqual([["1 task", "1 task running, open Background tasks"], ["2 agents running", "2 agents running, open Sub-agents"]]);
      HeaderChipLook.expectAsTime(Required.of(rows.replyOf("Started the search.")));
      const plain = chip.cloneNode(true);
      if (!(plain instanceof HTMLElement))
        throw new Error("The chip's copy is no element.");
      plain.querySelectorAll("button").forEach(t => t.replaceWith(Required.of(t.textContent)));
      chip.after(plain);
      const [size, plainSize] = [chip.getBoundingClientRect(), plain.getBoundingClientRect()];
      plain.remove();
      expect([size.width - plainSize.width, size.height - plainSize.height].map(t => Math.abs(t) < 0.1)).toEqual([true, true]);
      Required.of(parts[0]).focus();
      await userEvent.keyboard("{Tab}");
      expect(chip.ownerDocument.activeElement).toBe(parts[1]);
      await userEvent.keyboard("{Enter}");
      expect([context.shownViews, BackgroundTaskStoreService.of(context).asked()]).toEqual([[Resources.subAgentsViewName], null]);
      await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
      expect(chip.ownerDocument.activeElement).toBe(parts[0]);
      await userEvent.keyboard(" ");
      expect(context.shownViews).toEqual([Resources.subAgentsViewName, Resources.backgroundTasksViewName]);
      expect(BackgroundTaskStoreService.of(context).asked()).toEqual(new AskedTasks("c3", ["b1"], "b1"));

      context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Completed, 0, WakeChat.at(70)).toJson());
      await Wait.until(() => expect(rows.replyOf("Started the search.")?.querySelector(".nol-teamrun-running-tasks")?.textContent?.trim()).toBe("2 agents running"));
      const ended = [agentOf(2, "Search the code", SubAgentStatus.Completed, 40_000), agentOf(3, "Read the docs", SubAgentStatus.Completed, 130_000)];
      context.emit(EventName.MessageUpdated, new Message("r1", "c3", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [...ended, ...reply.details.slice(2)],
        SampleData.provenance, WakeChat.at(0), WakeChat.at(0), WakeChat.at(60)).toJson());

      await Wait.until(() => expect(rows.replyOf("Started the search.")?.querySelector(".nol-teamrun-running-tasks")).toBeNull());
      Required.of(rows.replyOf("Started the search.")?.querySelector<HTMLElement>(".stats-button")).click();
      await Wait.until(() => expect([...document.querySelectorAll(".cdk-overlay-container .stats-row")].map(t => t.textContent.trim()))
        .toContainEqual(expect.stringMatching(new RegExp(`${Resources.timeInBackgroundLabel}\\s*${Resources.formatDuration(90_000)}`, "u"))));
    });

    it("lists a wake that started no turn, a lost or deleted chat's wake, a chat's replies and an old wake on closed lines, never with an ID", async () => {
      const at = SampleData.timestamp;
      const notWoken = "This chat wasn't woken: the teammate that asked for it is no longer in this chat.";
      const stopped = "The chain stopped after 2 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.";
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask Bob.")], null, at, null, at),
        HistorySamples.sentWake("w1", 1, "The work you sent to chat \"Second\" (c2) has ended.", HistorySamples.wakeView, [notWoken]),
        HistorySamples.sentWake("w2", 2, "The work you sent to chat \"Second\" (c2) has ended.", HistorySamples.wakeView, [stopped]),
        HistorySamples.sentWake("w3", 3, "TeamRun restarted before the work you sent to chat \"Second\" (c2) ended.", HistorySamples.wakeEnded("lost", "c2"), []),
        HistorySamples.sentWake("w4", 4, "The chat gone-chat that you sent work to was deleted.", HistorySamples.wakeEnded("chatDeleted", "gone-chat"), [], "gone-chat"),
        HistorySamples.sentWake("w5", 5, "@Bob replied (message n9): Done. Read a message whole with `teamrun_list_messages`.", {}, []),
        HistorySamples.sentWake("w6", 6, "Your sub-agent \"Search\" (agent-1) ended as completed.", {}, [], "c3"),
        HistorySamples.sentWake("w7", 7, "TeamRun restarted before the work you sent to chat \"Second\" (c2) ended, so no result came back and this chat wasn't woken.", {}, []),
        HistorySamples.sentWake("w8", 8, "The chat gone-chat that you sent work to was deleted before its result came back, so this chat wasn't woken.", {}, [], "gone-chat"),
        HistorySamples.sentWake("w9", 9, "The work you sent to chat \"Gone\" (gone-chat) has ended.", { ...HistorySamples.wakeView, wakeChatId: "gone-chat" }, [], "gone-chat")];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 10).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await feed.settleAsync();
      const lines = (): HTMLElement[] => [...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line")];
      const heads = lines().map(t => ReplyRows.textOf(t, ".sent-toggle").map(u => u.replaceAll(/\s+/gu, " ")));
      for (const line of lines())
        line.querySelector<HTMLButtonElement>(".work-open")?.click();
      await feed.settleAsync();
      for (const row of feed.element().querySelectorAll<HTMLButtonElement>("nol-teamrun-work-line button.work-row"))
        row.click();
      await feed.settleAsync();

      expect([rows.wakeLines().length, [...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id"))])
        .toEqual([0, ["q0"]]);
      expect([...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-reply-line")].map(t => [...ReplyRows.textOf(t, ".sent-toggle"),
        ...ReplyRows.textOf(t, ".sent-chat, .sent-chat-gone"), ...ReplyRows.textOf(t, ".reply-note")]))
        .toEqual([["From Bob", "in Second", notWoken], ["From Bob", "in Second", stopped]]);
      const lost = "From Bob · TeamRun restarted before the work sent there ended.";
      const deleted = "From Bob · The chat was deleted before the work sent there ended.";
      expect([heads, lines().map(t => ReplyRows.textOf(t, ".work-text").map(u => u.replaceAll(/\s+/gu, " "))),
        lines().map(t => ReplyRows.textOf(t, ".work-body").map(u => u.replaceAll(/\s+/gu, " ")))])
        .toEqual([[["6 messages from Bob"]],
          [[lost, deleted, "From Bob", "A sub-agent or background task of this chat ended", lost, deleted, "From Bob · Done."]], [[]]]);
      expect(feed.element().textContent)
        .not.toMatch(/has ended|restarted before the work you sent|that you sent work to|teamrun_list_messages|\(c2\)|n9|gone-chat|w\d-wake|agent-1/);
    });

    it("keeps a chat's wake's notes under the From lines it brought back, and lists a reply from a deleted chat on a closed line naming no chat", async () => {
      const at = SampleData.timestamp;
      const notWoken = "This chat wasn't woken: the teammate that asked for it is no longer in this chat.";
      const stopped = "The chain stopped after 2 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.";
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ask Bob.")], null, at, null, at),
        HistorySamples.sentWake("w1", 1, "The work you sent to chat \"Second\" (c2) has ended.", HistorySamples.wakeView, [notWoken]),
        HistorySamples.sentWake("w2", 2, "The work you sent to chat \"Second\" (c2) has ended.", HistorySamples.wakeView, [stopped]),
        HistorySamples.sentWake("w3", 3, "The chat gone-chat that you sent work to was deleted before its result came back, so this chat wasn't woken.", {}, [], "gone-chat"),
        HistorySamples.sentWake("w4", 4, "The work you sent to chat \"Gone\" (gone-chat) has ended.", { ...HistorySamples.wakeView, wakeChatId: "gone-chat" }, [], "gone-chat")];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 5).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await feed.settleAsync();
      for (const line of feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line"))
        line.querySelector<HTMLButtonElement>(".work-open")?.click();
      await feed.settleAsync();

      expect([...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-reply-line")].map(t => [...ReplyRows.textOf(t, ".sent-toggle"),
        ...ReplyRows.textOf(t, ".sent-chat, .sent-chat-gone"), ...ReplyRows.textOf(t, ".reply-note")]))
        .toEqual([["From Bob", "in Second", notWoken], ["From Bob", "in Second", stopped]]);
      expect([...feed.element().querySelectorAll<HTMLElement>("nol-teamrun-work-line")].map(t => [
        ReplyRows.textOf(t, ".sent-toggle").map(u => u.replaceAll(/\s+/gu, " ")),
        ReplyRows.textOf(t, ".work-text").map(u => u.replaceAll(/\s+/gu, " "))]))
        .toEqual([[["2 messages from Bob"], ["From Bob · The chat was deleted before the work sent there ended.", "From Bob · Done."]]]);
      expect([...feed.element().querySelectorAll("nol-teamrun-history-message")].map(t => t.getAttribute("data-message-id"))).toEqual(["q0"]);
    });

    it("lists a sub-agent's or command's wake on a closed line naming it and how it ended, opening to its result or why none came, an old lost one by its text's opening, never with an ID", async () => {
      const at = SampleData.timestamp;
      const messages = [new Message("q0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Run them.")], null, at, null, at),
        HistorySamples.taskWake("w1", 1, "Your sub-agent \"Search\" (agent-1) ended as completed:\n> Found 3 files.", HistorySamples.wakeTask("subAgent", "Search", "ended as completed", "Found 3 files.")),
        HistorySamples.taskWake("w2", 2, "Your background command \"Run the tests\" (bg-7) exited with code 1.", HistorySamples.wakeTask("command", "Run the tests", "exited with code 1", "1 failed\n2 passed")),
        HistorySamples.taskWake("w3", 3, "TeamRun restarted before your background command \"Build\" (bg-8) ended.", HistorySamples.wakeTask("command", "Build", null, null), "lost"),
        HistorySamples.taskWake("w4", 4, "TeamRun restarted before your sub-agent \"Plan\" (agent-2) ended.", HistorySamples.wakeTask("subAgent", "Plan", null, null), "lost"),
        HistorySamples.taskWake("w5", 5, "Your sub-agent \"Quiet\" (agent-3) ended as failed.", HistorySamples.wakeTask("subAgent", "Quiet", "ended as failed", null)),
        HistorySamples.oldWake("w6", 6, "TeamRun restarted before your background command bg-9 ended, so it was stopped and this chat wasn't woken by it."),
        HistorySamples.oldWake("w7", 7, "TeamRun restarted before your sub-agent agent-4 ended, so no result came back and this chat wasn't woken.")];
      context
        .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c3" ? new MessagePage(messages, false, false, 8).toJson() : listed.pageOf(t));

      fixture.componentRef.setInput("chatId", "c3");
      await feed.openAsync("c3");
      await feed.settleAsync();
      const line = Required.of(feed.element().querySelector<HTMLElement>("nol-teamrun-work-line"));
      const head = ReplyRows.textOf(line, ".sent-toggle").map(t => t.replaceAll(/\s+/gu, " "));
      Required.of(line.querySelector<HTMLButtonElement>(".work-open")).click();
      await feed.settleAsync();
      const arrows = [...line.querySelectorAll(".work-entry")].map(t => t.querySelector("button.work-row")?.getAttribute("aria-expanded") ?? null);
      for (const row of line.querySelectorAll<HTMLButtonElement>("button.work-row"))
        row.click();
      await feed.settleAsync();

      expect([rows.wakeLines().length, feed.element().querySelectorAll("nol-teamrun-work-line").length, head]).toEqual([0, 1, ["3 tasks finished · 4 sub-agents · 2 failed"]]);
      expect([ReplyRows.textOf(line, ".work-text").map(t => t.replaceAll(/\s+/gu, " ")), arrows]).toEqual([["Search", "Run the tests · Failed (exit code 1)",
        "Build · Stopped", "Plan · Stopped", "Quiet · Failed", "Background task · Stopped", "Sub-agent · Stopped"],
        ["false", "false", "false", "false", null, "false", "false"]]);
      expect(ReplyRows.textOf(line, ".work-body:not(:has(.raw-output)), .work-body .nol-tool-call-output"))
        .toEqual(["Found 3 files.", "1 failed\n2 passed", "TeamRun restarted before it ended, so it was stopped.",
        "TeamRun restarted before it ended.", "TeamRun restarted before it ended, so it was stopped.", "TeamRun restarted before it ended."]);
      const mono = feed.element().appendChild(document.createElement("span"));
      mono.style.fontFamily = "var(--nol-font-mono)";
      const monoFamily = getComputedStyle(mono).fontFamily;
      mono.remove();
      const bodies = [...line.querySelectorAll<HTMLElement>(".work-body")];
      expect([getComputedStyle(Required.of(line.querySelector(".work-body .raw-output .nol-tool-call-output"))).fontFamily,
        getComputedStyle(Required.of(bodies[2])).fontFamily === monoFamily]).toEqual([monoFamily, false]);
      expect(feed.element().querySelectorAll("nol-teamrun-history-message").length).toBe(1);
      expect(feed.element().textContent).not.toMatch(/agent-\d|bg-\d|w\d-wake|Your sub-agent|Your background command|restarted before your/);
    });

  });
});

describe("HistoryComponent over 10,000 messages with files and edits", () => {
  const count = LongHistory.count;
  const scrolled = 150;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<HistoryComponent>;

  const feed = new HistoryView(() => fixture, () => context);
  const long = new LongHistory(feed);

  beforeEach(async () => {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    context = SampleData.createContext()
      .answer(MethodName.ChatList, () => [SampleData.conversation.toJson()])
      .answer(MethodName.MessagePage, t => LongHistory.pageOfAsync(t))
      .answer(MethodName.ApprovalList, () => []);
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, ChatStoreService.provider,
        provideMarkdown(), provideCodeHighlighting(), CodeHighlightingFixture.sharedShiki]
    });
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.componentRef.setInput("chatId", "c1");
    feed.element().style.height = "600px";
    fixture.detectChanges();
    await Wait.until(() => expect(feed.store().loaded()).toBe(true));
    await feed.store().selectConversation("c1");
    await Wait.until(() => expect(long.isShown(count - 1)).toBe(true));
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("scrolls 150 messages up under a wheel four screens a frame, reading at least two pages on the way, without a loading row in view", { timeout: 60_000 }, async () => {
    const read = context.count(MethodName.MessagePage);
    const loading = await long.scrollUntilReachedAsync(count - scrolled, view => {
      view.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      view.scrollBy(0, -4 * view.clientHeight);
    });

    expect(loading).toBe(0);
    expect(context.count(MethodName.MessagePage) - read).toBeGreaterThanOrEqual(scrolled / 50 - 1);
  });

  it("shows the first message when the scrollbar is put at the top, and the last when it is put at the bottom", { timeout: 25_000 }, async () => {
    await long.settleAsync();
    long.viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    long.viewport().scrollTop = 0;
    await Wait.until(() => expect(long.isShown(0)).toBe(true), { timeout: 5_000 });

    await long.settleAsync();
    long.viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    long.viewport().scrollTop = long.viewport().scrollHeight;
    await Wait.until(() => expect(long.isShown(count - 1)).toBe(true), { timeout: 5_000 });
    expect(feed.store().history()?.length()).toBe(count);
  });

  it("counts all 10,000 messages from its first page, so the earlier pages it reads never change its count, while the rows it measures change its scroll height when no drag holds it", { timeout: 25_000 }, async () => {
    const opened = feed.store().history()?.length();
    const reads = context.count(MethodName.MessagePage);
    await long.settleAsync();
    const room = long.viewport().scrollHeight - long.viewport().clientHeight;
    const seen: (readonly [number | undefined, number])[] = [];

    for (let step = 1; step <= 4; step += 1) {
      long.viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      long.viewport().scrollTop = Math.round(room * (1 - step / 4));
      await LongHistory.framesAsync(6);
      seen.push([feed.store().history()?.length(), long.viewport().scrollHeight]);
    }

    expect([opened, seen.every(([length]) => length === count), new Set(seen.map(([, height]) => height)).size > 1, context.count(MethodName.MessagePage) > reads])
      .toEqual([count, true, true, true]);
  });

  it("covers rows that aren't read with calm bars while the scrollbar is dragged, over still ones under the rows from the press on, shows the time beside the thumb until the release, and shows none of it for a wheel", { timeout: 60_000 }, async () => {
    context.answer(MethodName.MessageShapeList, t => {
      const { beforeSequence, limit } = MessageShapeListParams.fromJson(t);
      return new MessageShapes(beforeSequence - limit, Array.from({ length: limit }, () => new MessageShape(SampleData.timestamp, 240, null))).toJson();
    });
    const all = (selector: string): readonly HTMLElement[] => [...feed.element().querySelectorAll<HTMLElement>(selector)];
    const shown = (): readonly number[] => [all("nol-teamrun-drag-bars .layer"), all("nol-teamrun-drag-bars .time"), all(".still-bars").filter(t => getComputedStyle(t).visibility === "visible")].map(t => t.length);
    const lefts = (): readonly number[] => [".still-bars", "nol-teamrun-drag-bars .avatar"].map(t => Math.round(all(t)[0]?.getBoundingClientRect().left ?? 0));
    await long.settleAsync();
    const view = long.viewport();
    view.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    view.scrollTop = Math.round(view.scrollHeight / 2);
    await LongHistory.frameAsync();
    const wheeled = shown();
    await long.settleAsync();
    const thumb = long.grabThumb(view.clientHeight * (view.scrollTop / (view.scrollHeight - view.clientHeight)));
    await LongHistory.frameAsync();
    const pressed = shown();
    for (const share of [0.4, 0.3, 0.2]) {
      thumb.moveTo(Math.round(view.scrollHeight * share));
      await LongHistory.frameAsync();
    }
    const dragged = shown();
    const [still, avatar] = lefts();
    const opacityOf = (selector: string): string => getComputedStyle(Required.of(all(selector)[0])).opacity;
    const opaque = [opacityOf(".nol-virtual-list-under"), opacityOf(".nol-virtual-list-rows")];
    CoveredEdge.fade();
    onTestFinished(() => CoveredEdge.unfade());
    const covered = [opacityOf(".nol-virtual-list-under"), opacityOf(".nol-virtual-list-rows")];
    const grounds = new Set(["nol-teamrun-drag-bars .layer", ".nol-virtual-list-rows", ".nol-virtual-list-slot"].flatMap(all).map(t => getComputedStyle(t).backgroundColor));
    await Wait.until(() => expect(shown()).toEqual([0, 1, 1]), { timeout: 5_000 });
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    await Wait.until(() => expect(shown()).toEqual([0, 0, 0]), { timeout: 5_000 });
    const uncovered = opacityOf(".nol-virtual-list-rows");

    expect([wheeled, pressed, dragged[0], dragged[2]]).toEqual([[0, 0, 0], [0, 0, 1], 1, 1]);
    expect([opaque, covered, uncovered, [...grounds]]).toEqual([["1", "1"], ["0", "0"], "1", ["rgba(0, 0, 0, 0)"]]);
    expect(still).toBe(avatar);
  });

  it("keeps the thumb's place and size through a drag to the first message and back while pages load, the top message moving one way, shows each end within 30 frames, and moves nothing on release", { timeout: 60_000 }, async () => {
    await long.settleAsync();
    const view = long.viewport();
    const height = view.scrollHeight;
    const room = height - view.clientHeight;
    const legs: (readonly [number, number, number])[][] = [];
    const ends: boolean[] = [];
    const reads = context.count(MethodName.MessagePage);
    let place = room;

    const thumb = long.grabThumb();
    for (const to of [0, room]) {
      const from = place;
      const leg: (readonly [number, number, number])[] = [];
      for (let step = 1; step <= 12; step += 1) {
        place = Math.round(from + (to - from) * step / 12);
        thumb.moveTo(place);
        await LongHistory.framesAsync(4);
        leg.push([view.scrollTop - place, view.scrollHeight, long.slotAtTop().row]);
      }
      legs.push(leg);
      const end = to === 0 ? 0 : count - 1;
      for (let waited = 0; waited < 30 && !long.isShown(end); waited += 1)
        await LongHistory.frameAsync();
      ends.push(long.isShown(end));
    }
    const last = feed.element().querySelector(`.nol-virtual-list-slot[data-nol-row="${count - 1}"]`)?.getBoundingClientRect().bottom;
    const held = thumb.writes();
    const isRead = context.count(MethodName.MessagePage) > reads;
    const { row: index, offset } = long.slotAtTop();
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    await LongHistory.framesAsync(3);
    await long.settleAsync();
    const { row: released, offset: releasedOffset } = long.slotAtTop();

    expect([
      legs.map((leg, step) => [leg.every(t => Math.abs(t[0]) < 1), leg.every(t => t[1] === height), LongHistory.isOneWay(leg.map(t => t[2]), step === 0 ? -1 : 1)]),
      legs[0]?.at(-1)?.[2], ends, Math.abs(Number(last) - view.getBoundingClientRect().top - view.clientHeight) < 1, held, isRead, released, Math.abs(releasedOffset - offset) < 1
    ]).toEqual([[[true, true, true], [true, true, true]], 0, [true, true], true, 0, true, index, true]);
  });
});
