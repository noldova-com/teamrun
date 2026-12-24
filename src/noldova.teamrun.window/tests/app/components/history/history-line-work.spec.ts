/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Approval, ApprovalKind, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, ChatSearchHit, DetailKind, EventName, MessageDetail, MessageSender, MessageStatus,
  MethodName
} from "@noldova/teamrun.protocol";
import { ToolCallStatus } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { MessageFocus } from "../../../../src/app/models/message-focus";
import { Resources } from "../../../../src/resources";
import { EarlierPageCase } from "../../../fixtures/earlier-page-case.fixture";
import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import { LineReason } from "../../../fixtures/line-reason.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TaskReplyPlace } from "../../../fixtures/task-reply-place.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the work of replies to other chats on their line", () => {
  const words = "nol-teamrun-line-work .work-words";
  const stop = ".work-stop";
  const at = (details: readonly MessageDetail[], minute: number): readonly MessageDetail[] => LineSteps.timed(details, minute);
  const group = "2 messages from Bob, Alice · worked for 1s · 12:01–12:02 PM";
  const unmoved = ["line 0 px", "last row 0 px", "answer 0 px", "composer 0 px", "composer's end 0 px"];
  const tenLines = ["1 message from Bob · 1 sent · worked for 1s · 12:10 PM",
    "2 messages from Bob, Carol · 2 sent · worked for 2s · 12:10–12:11 PM",
    "3 messages from Bob, Carol · 3 sent · worked for 3s · 12:10–12:12 PM",
    "4 messages from Bob, Carol · 4 sent · worked for 4s · 12:10–12:13 PM",
    "5 messages from Bob, Carol · 5 sent · worked for 5s · 12:10–12:14 PM",
    "6 messages from Bob, Carol · 6 sent · worked for 6s · 12:10–12:15 PM",
    "7 messages from Bob, Carol · 7 sent · worked for 7s · 12:10–12:16 PM",
    "8 messages from Bob, Carol · 8 sent · worked for 8s · 12:10–12:17 PM",
    "9 messages from Bob, Carol · 9 sent · worked for 9s · 12:10–12:18 PM",
    "10 messages from Bob, Carol · 10 sent · worked for 10s · 12:10–12:19 PM"];
  let feed: OtherChatsFeed;
  const outline = (): string[] => {
    const messages = feed.outline();
    let at = 0;
    return feed.all("nol-teamrun-work-line .work-open, nol-teamrun-history-message").map(t => t.matches(".work-open")
      ? `${t.querySelector(".sent-toggle")?.textContent?.trim() ?? String.empty} ${t.querySelector(".work-time")?.textContent?.trim() ?? String.empty}`.trim()
      : messages[at++] ?? String.empty);
  };

  const leastWidthOf = (part: HTMLElement): number => {
    const probe = Required.of(part.parentElement).appendChild(document.createElement("span"));
    probe.style.cssText = "position: absolute; white-space: pre";
    probe.textContent = `${Required.of(/^\s*\S/u.exec(part.textContent)?.[0])}…`;
    const { width } = probe.getBoundingClientRect();
    probe.remove();
    return width;
  };

  const arrives = (index: number): OtherChatsFeed => feed.from(index % 2 === 0 ? "Bob" : "Carol", `Message ${index}.`, 10 + index);
  const startLongChat = (): void => {
    for (let minute = 0; minute < 6; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
  };
  const watchedParts = (): WatchedPart[] => [new WatchedPart("line", () => feed.all(".sent-line").at(-1)),
    new WatchedPart("last row", () => feed.all(".nol-virtual-list-rows")[0], true),
    new WatchedPart("answer", () => feed.all("[data-message-id=m11] .nol-markdown-view")[0]),
    new WatchedPart("composer", () => feed.all("nol-teamrun-composer")[0]),
    new WatchedPart("composer's end", () => feed.all("nol-teamrun-composer")[0], true)];

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["ok"]);
  });

  afterEach(() => feed.release());

  it.each([1, 3, 5, 7, 9])("never moves the chat while message %i of ten and the next arrive and their replies think, run a command and send a message", async first => {
    startLongChat();
    for (let index = 0; index < first - 1; index++)
      arrives(index).put(13 + 2 * index, `m${12 + 2 * index}`, at(LineSteps.all, 10 + index), MessageStatus.Completed, 10 + index);
    arrives(first - 1);
    await feed.openWithComposerAsync();
    await feed.scrollToEndAsync();
    const shown: string[] = [];
    const shifts = await PartShifts.inWindowAsync(watchedParts(), async () => {
      for (const index of [first - 1, first]) {
        if (index === first) {
          arrives(index);
          await feed.receiveAsync();
        }
        await LineSteps.playAsync(feed, 13 + 2 * index, 10 + index);
        shown.push(Required.of(outline().at(-1)));
      }
    });

    expect(shifts).toEqual(unmoved);
    expect(shown).toEqual(tenLines.slice(first - 1, first + 1));
  });

  it("never moves the chat while ten messages arrive in it one after another and each gets its finished reply", async () => {
    startLongChat();
    arrives(0);
    await feed.openWithComposerAsync();
    await feed.scrollToEndAsync();
    const shown: string[] = [];
    const shifts = await PartShifts.inWindowAsync(watchedParts(), async () => {
      for (let index = 0; index < 10; index++) {
        if (index > 0) {
          arrives(index);
          await feed.receiveAsync();
        }
        await feed.putAsync(13 + 2 * index, `m${12 + 2 * index}`, at(LineSteps.all, 10 + index), MessageStatus.Completed, 10 + index);
        shown.push(Required.of(outline().at(-1)));
      }
    });

    expect(shifts).toEqual(unmoved);
    expect(shown).toEqual(tenLines);
  });

  it("says what the newest reply does on the line, and what still runs after it", async () => {
    const running = new BackgroundTask("b1", "c1", "m2", "codex", "npm test", BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).put(2, "m1", [], MessageStatus.Pending, 2);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
    await feed.openAsync();
    const shown = [...feed.shownTexts(".work-waiting")];
    for (const details of [[], LineSteps.ran.slice(0, 1), LineSteps.ran.slice(0, 2), LineSteps.ran].map(t => at(t, 2))) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      shown.push(...feed.shownTexts(words));
    }
    const live = [feed.all(".work-dot").length, feed.all(stop).length];
    await feed.putAsync(2, "m1", at(LineSteps.ran, 2), MessageStatus.Completed, 2);
    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-line-work .nol-chip")).toEqual(["1 task running"]));
    const resting = [feed.all(".work-dot").length, feed.all(stop).length];
    feed.context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Completed, 0, SampleData.timestamp).toJson());

    await Wait.until(() => expect(feed.all("nol-teamrun-line-work")).toHaveLength(0));
    expect(shown).toEqual(["1 waiting from Alice", "Thinking…", "Thinking…", "Running a command…", "Thinking…"]);
    expect([live, resting, outline()]).toEqual([[1, 1], [0, 0], [group]]);
  });

  it("says that a reply saves a checkpoint, makes its context smaller, tries again or stops", async () => {
    feed.from("Bob", "First.", 1).replyWith([], 1, MessageStatus.Running);
    await feed.openAsync();
    const store = feed.view.store();
    const shown: (string | undefined)[] = [];
    for (const name of ["savingCheckpointReplies", "compactingReplies"] as const) {
      const spied = vi.spyOn(store, name).mockReturnValue(new Set(["m1"]));
      await feed.putAsync(1, "m0", [], MessageStatus.Running, 1);
      shown.push(feed.shownTexts(words)[0]);
      spied.mockRestore();
    }
    feed.context.emit(EventName.ReplyRetrying, { messageId: "m1", attempt: 2, maximum: 5, reason: "Overloaded" });
    await feed.view.settleAsync();
    shown.push(feed.shownTexts(words)[0]);
    feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
    await feed.clickAsync(stop);
    shown.push(feed.shownTexts(words)[0]);

    expect(shown).toEqual([Resources.savingCheckpointLabel, Resources.compactingLabel, Resources.formatRetrying(2, 5, "Overloaded"), Resources.stoppingLabel]);
    expect([feed.all(stop)[0]?.getAttribute("aria-disabled"), feed.context.parametersOf(MethodName.MessageCancel)]).toEqual(["true", { messageId: "m1" }]);
  });

  it("stops both replies that work at once, and says whose they are", async () => {
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.ran.slice(0, 1), 1), 1, MessageStatus.Running)
      .put(2, "m0", at(LineSteps.ran.slice(0, 2), 1), MessageStatus.Running, 1);
    await feed.openAsync();
    feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
    const tooltip = await EditedFilesFixture.tooltipOfAsync(Required.of(feed.all(stop)[0]));
    const shown = feed.shownTexts(words);
    await feed.clickAsync(stop);

    expect([shown, tooltip]).toEqual([["Running a command…"], "Stop both repliesLead"]);
    expect(feed.context.allParametersOf(MethodName.MessageCancel)).toEqual([{ messageId: "m1" }, { messageId: "m2" }]);
  });

  it.each([
    new LineReason("a text", [SampleData.detail(5, DetailKind.Text, "All three links work.")], MessageStatus.Completed),
    new LineReason("a page", [new MessageDetail(5, DetailKind.Note, "mcp__teamrun__teamrun_show_page",
      { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "tu-5" }, SampleData.timestamp),
    new MessageDetail(6, DetailKind.Note, "{}", { toolUseId: "tu-5", isError: false }, SampleData.timestamp)], MessageStatus.Completed),
    new LineReason("an error", [SampleData.detail(5, DetailKind.Error, "The limit is reached.")], MessageStatus.Completed),
    new LineReason("a failure", [], MessageStatus.Failed)
  ])("gives a reply rows of its own with $name, once and for good, also when the chat is opened again", async ({ added, status }) => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith([], 2, MessageStatus.Running);
    await feed.openAsync();
    const rows: (readonly (string | undefined)[])[] = [feed.messageIds()];
    for (const details of [LineSteps.ran, LineSteps.all].map(t => at(t, 2))) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", at([...LineSteps.all, ...added], 2), status, 2);
    feed.from("Carol", "Third.", 3).replyWith(at(LineSteps.all, 3), 3);
    await feed.receiveAsync();
    rows.push(feed.messageIds());
    const before = outline();
    await feed.reopenAsync();

    expect(rows).toEqual([[], [], [], ["m2"]]);
    expect(before[0]).toBe("2 messages from Bob, Alice · 12:01–12:02 PM");
    await Wait.until(() => expect(outline()).toEqual(before), MarkdownWait.coldImport);
  });

  it.each([
    new LineReason("a file", [new MessageDetail(5, DetailKind.FileChange, "Edit: a.ts", { tool: "Edit", title: "Edited a.ts",
      input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, SampleData.timestamp)], MessageStatus.Completed),
    new LineReason("a note", [SampleData.detail(5, DetailKind.Note, "The session was reset.")], MessageStatus.Completed),
    new LineReason("a stop", [], MessageStatus.Cancelled)
  ])("keeps a reply on the line with only $name, also when the chat is opened again", async ({ added, status }) => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith([], 2, MessageStatus.Running);
    await feed.openAsync();
    const rows: (readonly (string | undefined)[])[] = [feed.messageIds()];
    for (const details of [LineSteps.ran, LineSteps.all].map(t => at(t, 2))) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", at([...LineSteps.all, ...added], 2), status, 2);
    feed.from("Carol", "Third.", 3).replyWith(at(LineSteps.all, 3), 3);
    await feed.receiveAsync();
    rows.push(feed.messageIds());
    const before = outline();
    await feed.reopenAsync();

    expect(rows).toEqual([[], [], [], []]);
    expect(before).toEqual(["3 messages from Bob, Alice, Carol · 2 sent · worked for 2s · 12:01–12:03 PM"]);
    await Wait.until(() => expect(outline()).toEqual(before), MarkdownWait.coldImport);
  });

  it("keeps an answer that another chat waits for on the line as it's written, once it's given back, and when the chat is opened again", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).awaits("m2").put(2, "m1", [], MessageStatus.Running, 2);
    await feed.openAsync();
    const rows = [feed.messageIds()];
    for (const text of ["All", "All three links work."]) {
      await feed.putAsync(2, "m1", at([...LineSteps.ran, SampleData.detail(3, DetailKind.Text, text)], 2), MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", at([...LineSteps.ran, SampleData.detail(3, DetailKind.Text, "All three links work.")], 2), MessageStatus.Completed, 2);
    const ended = outline();
    await feed.putAsync(2, "m1", at([...LineSteps.ran, new MessageDetail(3, DetailKind.Text, "All three links work.",
      { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp)], 2), MessageStatus.Completed, 2);
    const returned = outline();
    await feed.reopenAsync();

    expect([rows, ended, returned]).toEqual([[[], [], []], [group], ["2 messages from Bob, Alice · 1 sent · worked for 1s · 12:01–12:02 PM"]]);
    expect(outline()).toEqual(returned);
  });

  it("gives a reply rows of its own with a permission, which it keeps once it's answered and when the chat is opened again", async () => {
    const asked = new Approval("ap1", "m1", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.ran, 1), 1, MessageStatus.Running);
    await feed.openAsync();
    const rows = [feed.messageIds()];
    feed.context.emit(EventName.ApprovalCreated, asked.toJson());
    await feed.putAsync(1, "m0", at(LineSteps.ran, 1), MessageStatus.AwaitingApproval, 1);
    rows.push(feed.messageIds());
    feed.context.emit(EventName.ApprovalUpdated, asked.withDecision(Required.of(asked.options[0]).id, SampleData.timestamp).toJson());
    await feed.putAsync(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);
    rows.push(feed.messageIds());
    feed.askedBefore("m1");
    await feed.reopenAsync();

    expect([...rows, feed.messageIds()]).toEqual([[], ["m1"], ["m1"], ["m1"]]);
  });

  it("gives a reply that only thought and wrote a listed text rows of its own when the page says it asked", async () => {
    feed.from("Bob", "First.", 1).thought("ok", 1).from("Alice", "Second.", 2).thought("ok", 2).askedBefore("m1");
    await feed.openAsync();

    expect(feed.messageIds()).toEqual(["m1"]);
  });

  it("keeps a finished task's reply that comes after the person wrote on the newest line, and stops it with that line's Stop", async () => {
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1).own("Go on.", 2).reply("Going on.", 2)
      .from("Alice", "Second.", 3).replyWith(at(LineSteps.ran.slice(0, 2), 3), 3, MessageStatus.Running);
    await feed.openAsync();
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    await feed.putAsync(6, "m1", at([woke, LineSteps.command], 4), MessageStatus.Running, 4);
    feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
    const shown = [feed.messageIds(), feed.shownTexts(words)];
    await feed.clickAsync(stop);

    expect([...shown, feed.context.allParametersOf(MethodName.MessageCancel)]).toEqual([["m2", "m3"], ["Running a command…"], [{ messageId: "m5" }, { messageId: "m6" }]]);
  });

  it("keeps a reply on the line while its text can still become a listed one", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith([], 2, MessageStatus.Running);
    await feed.openAsync();
    const rows: number[] = [];
    for (const text of ["", "o", "ok"]) {
      await feed.putAsync(2, "m1", at([...LineSteps.ran, SampleData.detail(3, DetailKind.Text, text)], 2), MessageStatus.Running, 2);
      rows.push(feed.messageIds().length);
    }
    await feed.putAsync(2, "m1", at([...LineSteps.ran, SampleData.detail(3, DetailKind.Text, "ok")], 2), MessageStatus.Completed, 2);

    expect([rows, outline()]).toEqual([[0, 0, 0], [group]]);
  });

  it("shows a single message's work on its From line, its steps once the line opens, and turns it into the group's line in place", async () => {
    feed.own("Go.", 0).reply("Started.", 0).from("Bob", "First.", 1).replyWith(at(LineSteps.ran.slice(0, 2), 1), 1, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(outline()[1]).toContain("Started."), MarkdownWait.coldImport);
    const folded = [outline().slice(2), feed.shownTexts(words)];
    const line = Required.of(feed.all("nol-teamrun-work-line .work-head")[0]).getBoundingClientRect();
    await feed.clickAsync(".work-open");
    const opened = [feed.messageIds(), feed.shownTexts(".work-entry").length > 0];
    await feed.clickAsync(".work-open");
    const closed = [feed.messageIds(), feed.all(".work-entry").length];
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    const grouped = Required.of(feed.all("nol-teamrun-work-line .work-head")[0]).getBoundingClientRect();

    expect([folded, opened, closed]).toEqual([[["1 message from Bob · working for 1s · 12:01 PM"], ["Running a command…"]], [["m0", "m1"], true], [["m0", "m1"], 0]]);
    expect([outline().slice(2), feed.shownTexts(words)]).toEqual([["2 messages from Bob, Alice · working for 1s · 12:01–12:02 PM"], ["Running a command…"]]);
    AppearanceFixture.expectPixels((grouped.top + grouped.bottom) / 2, (line.top + line.bottom) / 2);
  });

  it("opens a single message's line at its hidden reply that a search finds", async () => {
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1);
    await feed.openAsync();
    const hidden = feed.messageIds();
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "Dan", feed.messageAt(1).createdAt, 1), "Dan");

    await Wait.until(() => expect(feed.all(".work-open[aria-expanded=true]")).toHaveLength(1));
    expect([hidden, feed.messageIds(), feed.all(".work-entry-flashed .work-text").map(t => t.dataset["entry"]?.split(":")[0])]).toEqual([[], [], ["m1"]]);
  });

  it("opens the name row at the message a search finds in a reply under a line it holds, when only a reply's last text shows", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Get the release ready.", 0).reply("I'll get it ready.", 0).from("Bob", "First.", 1)
      .replyWith(at([...LineSteps.all, ...SendSteps.sent(5, "Ada"), SampleData.detail(7, DetailKind.Text, "Both know the plan.")], 1), 1);
    await feed.openAsync();
    const names = (): (string | null)[] => feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"));
    const closed = [feed.lines(), names()];
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m3", "Please check it, Dan.", feed.messageAt(3).createdAt, 3), "check it, dan");

    await Wait.until(() => expect(names()).toEqual(["true"]));
    const sends = (): (string | undefined)[][] => feed.all("[data-message-id=m3] .call:has([data-sent])")
      .map(t => [t.dataset["step"], t.querySelector(".call-row")?.getAttribute("aria-expanded") ?? "false"]);
    await Wait.until(() => expect(sends()).toEqual([["3", "true"], ["5", "false"]]));
    expect([closed, feed.lines(), feed.view.flashing().map(t => t.closest("[data-message-id]")?.getAttribute("data-message-id"))])
      .toEqual([[[], ["false"]], ["1 message from Bob · 12:01 PM"], ["m3"]]);
  });

  const jumpAsync = async (focus: MessageFocus, entry: string): Promise<readonly (readonly unknown[])[]> => {
    const marked = (): readonly (string | undefined)[] => feed.all(".work-entry-flashed .work-text").map(t => t.dataset["entry"]);
    const names = (): (string | null)[] => feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"));
    feed.view.store().focusMessage(focus);
    await Wait.until(() => expect(marked()).toEqual([entry]), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const during = names();
    await feed.passAsync(Resources.flashMilliseconds);
    return [during, names(), marked()];
  };

  const jumps = [["a step", 1, null, "m3:steps"], ["a sent message", null, "check it, dan", "m3:to:3"], ["the reply", null, null, "m3:to:3"]] as const;

  it.each([false, true])("marks a background command in a line that a name holds until the mark ends, with the name open before: %s", async isOpen => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Get the release ready.", 0).reply("I'll get it ready.", 0).taskWake("ok", 1, "m1");
    await feed.openAsync();
    if (isOpen)
      await feed.clickAsync(".activity-toggle");
    const marks = await jumpAsync(new MessageFocus("c1", "m3", 3), "m3:wake");

    expect(marks).toEqual([["true"], ["true"], []]);
  });

  it.each(jumps.flatMap(([name, step, text, entry]) => [false, true].map(isOpen => ({ name, isOpen, step, text, entry }))))(
    "marks $name in a line that a name holds until the mark ends, with the name open before: $isOpen", async ({ isOpen, step, text, entry }) => {
      feed.set(Resources.showLastTextOnlySetting, true).own("Get the release ready.", 0).reply("I'll get it ready.", 0).from("Bob", "First.", 1)
        .replyWith(at([...LineSteps.all, SampleData.detail(5, DetailKind.Text, "ok")], 1), 1);
      await feed.openAsync();
      if (isOpen)
        await feed.clickAsync(".activity-toggle");
      const marks = await jumpAsync(new MessageFocus("c1", "m3", 3, false, step, text), entry);

      expect(marks).toEqual([["true"], ["true"], []]);
    });

  it("keeps a reply that a finished task starts on the line, with the text it writes, until it ends saying something, and leaves the first one there", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith(at(LineSteps.all, 2), 2);
    await feed.openAsync();
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    const rows: (readonly (string | undefined)[])[] = [];
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    for (const details of [[woke], [woke, step], [woke, step, SampleData.detail(2, DetailKind.Text, "The tests pass.")]]) {
      await feed.putAsync(3, "m2", at(details, 3), MessageStatus.Running, 3);
      rows.push([...feed.messageIds(), ...feed.shownTexts(words)]);
    }
    await feed.putAsync(3, "m2", at([woke, step, SampleData.detail(2, DetailKind.Text, "The tests pass.")], 3), MessageStatus.Completed, 3);
    rows.push(feed.messageIds());

    expect(rows).toEqual([["Thinking…"], ["Running a command…"], ["The tests pass."], ["m3"]]);
    expect(outline()[0]).toBe("2 messages from Bob, Alice · 1 sent · worked for 1s · 12:01–12:02 PM");
  });

  it.each([["keeps", "", 2, "12:03", []], ["shows", "Passed.", 1, "12:02", ["m4"]]])("%s the reply to a finished task with the text \"%s\"", async (_, text, worked, end, shown) => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith(at(LineSteps.all, 2), 2).taskWake(text, 3, "m2", at(LineSteps.ran, 3));
    await feed.openAsync();

    expect(feed.messageIds()).toEqual(shown);
    expect(outline()[0]).toBe(`2 messages from Bob, Alice · 1 sent · worked for ${worked}s · 12:01–${end} PM`);
  });

  it("keeps a finished task's reply on the line when the page starts at it, before and after the earlier page comes", async () => {
    feed.holdEarlier();
    for (let index = 0; index < Resources.messagePageSize - 3; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1).taskWake("", 2, `m${Resources.messagePageSize - 2}`, at(LineSteps.ran, 2));
    for (let index = 0; index < 40; index++)
      feed.own("After.", 5);
    feed.view.element().style.height = "3600px";
    await feed.openAsync();
    const reply = `m${Resources.messagePageSize}`;
    const before = feed.messageIds();
    await feed.readEarlierAsync();

    expect([before.includes(`m${Resources.messagePageSize + 1}`), before.includes(reply), feed.messageIds().includes(reply)]).toEqual([true, false, false]);
    expect(outline()).toContain("1 message from Bob · 1 sent · worked for 2s · 12:01–12:02 PM");
  });

  const started = ["1 message from Bob · 12:01 PM", "Lead | 12:01 PM | I started it."];
  const worked = "1 message from Alice · worked for 2s · 12:02–12:03 PM";
  const working = "1 message from Alice · working for 1s · 12:02–12:03 PM";
  const passed = "Lead | 12:03 PM | Passed.";
  const running = (rows: readonly string[], isStartShown: boolean = false): TaskReplyPlace => new TaskReplyPlace(isStartShown, false, 1, rows);
  const ended = (rows: readonly string[], isStartShown: boolean = false): TaskReplyPlace => new TaskReplyPlace(isStartShown, true, 0, rows);

  it.each([
    ...[0, 1].flatMap(cut => [
      new EarlierPageCase(`running, right after its start, cut ${cut}`, false, cut, String.empty, MessageStatus.Running,
        running(["1 task finished · 12:03 PM"]), running([...started, "1 task finished · 12:03 PM"], true)),
      new EarlierPageCase(`ended, right after its start, cut ${cut}`, false, cut, "Passed.", MessageStatus.Completed,
        ended([passed]), ended([...started, "no name | no time | Passed."], true))
    ]),
    new EarlierPageCase("running, after another group, cut 0", true, 0, String.empty, MessageStatus.Running,
      running(["1 task finished · 12:02–12:03 PM"]), running([...started, working], true)),
    new EarlierPageCase("running, after another group, cut 1", true, 1, String.empty, MessageStatus.Running,
      running(["1 task finished · 12:03 PM"]), running([...started, working], true)),
    new EarlierPageCase("ended, after another group, cut 0", true, 0, "Passed.", MessageStatus.Completed,
      ended(["Worked for 1s · 12:02 PM", passed]), ended([...started, worked, passed], true)),
    new EarlierPageCase("ended, after another group, cut 1", true, 1, "Passed.", MessageStatus.Completed,
      ended([passed]), ended([...started, worked, passed], true))
  ])("puts a task's reply in the same place before and after the earlier page with its start comes: $name", async ({ isOther, cut, text, status, before, after }) => {
    feed.holdEarlier();
    const size = Resources.messagePageSize;
    const first = size - (isOther ? 3 : 2) - cut;
    for (let index = 0; index < first; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(at([...LineSteps.all, SampleData.detail(5, DetailKind.Text, "I started it.")], 1), 1);
    if (isOther)
      feed.from("Alice", "Second.", 2).replyWith(at(LineSteps.ran, 2), 2);
    feed.taskEnded("command", 3, `m${first + 1}`, [...at(LineSteps.ran, 3), SampleData.detail(5, DetailKind.Text, text)], status);
    const next = feed.count();
    const reply = `m${next - 1}`;
    while (feed.count() < 2 * size)
      feed.own("After.", 5);
    feed.view.element().style.height = "1200px";
    await feed.openAsync();
    await feed.showAsync(next, "After");
    const readPlace = (): TaskReplyPlace => new TaskReplyPlace(feed.messageIds().includes(`m${first + 1}`), feed.messageIds().includes(reply), feed.all(stop).length,
      outline().filter(t => !/Before\.|After\./.test(t)));
    const shown = readPlace();
    await feed.readEarlierAsync();
    await feed.showAsync(next, "After");

    expect(shown).toEqual(before);
    expect(readPlace()).toEqual(after);
  });

  it("keeps a task's reply on the newer line before it when the one that started the task isn't loaded, also once that one is", async () => {
    feed.holdEarlier().from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1);
    for (let index = 0; index < Resources.messagePageSize; index++)
      feed.own("Go on.", 2);
    feed.from("Carol", "Last.", 4).replyWith(at(LineSteps.all, 4), 4);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    const sequence = 4 + Resources.messagePageSize;
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    await feed.putAsync(sequence, "m1", at([woke, LineSteps.command], 5), MessageStatus.Running, 5);
    const shown = [[feed.messageIds().includes(`m${sequence}`), feed.shownTexts(words)]];
    await feed.readEarlierAsync();
    shown.push([feed.messageIds().includes(`m${sequence}`), feed.shownTexts(words)]);

    expect(shown).toEqual([[false, ["Running a command…"]], [false, ["Running a command…"]]]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])("shows the same replies before and after an earlier page comes, cut %s rows into the group", async cut => {
    feed.holdEarlier();
    for (let index = 0; index < Resources.messagePageSize - cut; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1)
      .from("Alice", "Second.", 2).replyWith(at([...LineSteps.all, SampleData.detail(5, DetailKind.Text, "Done.")], 2), 2)
      .from("Bob", "Third.", 3).replyWith(at(LineSteps.ran, 3), 3).from("Alice", "Fourth.", 4);
    const next = feed.count();
    while (feed.count() < 2 * Resources.messagePageSize)
      feed.own("After.", 5);
    feed.view.element().style.height = "1200px";
    await feed.openAsync();
    await feed.showAsync(next, "After");
    const replies = [1, 3, 5].map(t => `m${Resources.messagePageSize - cut + t}`);
    const before = feed.messageIds().filter(t => replies.includes(String(t)));
    await feed.readEarlierAsync();
    await feed.showAsync(next, "After");

    expect(before).toEqual(cut <= 3 ? [replies[1]] : []);
    expect(feed.messageIds().filter(t => replies.includes(String(t)))).toEqual([replies[1]]);
    expect(outline().filter(t => /^(From|\d+ messages? from) /.test(t)))
      .toEqual(["2 messages from Bob, Alice · 1 sent · worked for 1s · 12:01–12:02 PM", "2 messages from Bob, Alice · worked for 1s · 12:03–12:04 PM"]);
  });

  it("puts the part gap from a reply's last text to the line under it that asks for permission", async () => {
    feed.own("Get the release ready.", 0).reply("I'll get it ready.", 0)
      .from("Bob", "Please check the release link too.", 1).put(3, "m2", at([LineSteps.command], 1), MessageStatus.AwaitingApproval, 1);
    feed.context.answer(MethodName.ApprovalList, () => [new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null).toJson()]);
    await feed.openAsync();
    const text = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph").at(-1)));
    const line = VisibleText.edgesOf(Required.of(feed.all("nol-teamrun-work-line .work-open .sent-toggle")[0]));

    expect(line.capitals - text.baseline).toBeCloseTo(AppearanceFixture.measureLook("space-4") + AppearanceFixture.measureLook("space-1"), 0);
  });

  it("keeps a line's request for permission off the replies under the header above it, with every text shown, and their Copy off the line until it ends",
    async () => {
    feed.set(Resources.showLastTextOnlySetting, false).own("Get the release ready.", 0).reply("I'll get it ready.", 0).from("Bob", "Please check the release link too.", 1)
      .put(3, "m2", at([LineSteps.command], 1), MessageStatus.AwaitingApproval, 1)
      .reply("The build passed.", 2).reply("Bob fixed the link.", 3).reply("Nothing is left, and the release can go out today.", 4);
    feed.context.answer(MethodName.ApprovalList, () => [new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null).toJson()]);
    await feed.openAsync();
    const ownerOf = (selector: string): (string | undefined)[] => feed.all(selector).map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);

    expect(feed.all("nol-teamrun-history-message").filter(t => t.textContent.includes(Resources.awaitingApprovalLabel)).map(t => t.dataset["messageId"])).toEqual([]);
    expect(ownerOf("nol-teamrun-history-message :is(.activity-step, .live-step-card, .footer-work)").filter(t => t !== "m3")).toEqual([]);
    expect([feed.all(`nol-teamrun-work-line ${stop}`).length, feed.all(`:is(${stop}, .cancel)`).length]).toEqual([1, 1]);
    expect(feed.shownTexts(`nol-teamrun-work-line ${words}`)).toEqual([Resources.workStepEndings[ToolCallStatus.AwaitingPermission]]);
    expect(ownerOf(":is(.nol-message-copy, .stats-button)").filter(t => !["m0", "m1"].includes(`${t}`))).toEqual([]);
    expect([".work-copy", ".work-stats"].map(t => feed.all(`nol-teamrun-work-line ${t}`).length)).toEqual([0, 0]);
    feed.context.answer(MethodName.ApprovalList, () => []);
    await feed.putAsync(3, "m2", at([LineSteps.command], 1), MessageStatus.Completed, 1);
    await Wait.until(() => expect([".work-copy", ".work-stats"].map(t => feed.all(`nol-teamrun-work-line ${t}`).length)).toEqual([1, 1]));
    expect(ownerOf(":is(.nol-message-copy, .stats-button)").filter(t => !["m0", "m1"].includes(`${t}`))).toEqual([]);
  });

  it.each([[30, true], [8, false]])("keeps the person's place as they close a line pinned at the top, %s entries down, with the next answer in sight: %s", async (entry, isAnswerShown) => {
    feed.view.element().style.height = "600px";
    for (let index = 0; index < 4; index++)
      feed.own(`Earlier question ${String(index)}?`, 0).reply(`Earlier answer ${String(index)}.`, 0);
    feed.own("Collect the team's updates.", 0);
    for (let index = 0; index < 40; index++)
      feed.from(index % 2 === 0 ? "Bob" : "Alice", `Update ${String(index + 1)}: the part ${String(index + 1)} is done and checked.`, 1 + index);
    feed.reply("Here is the summary: all 40 parts are done, and the release can go out.", 62);
    for (let index = 0; index < 8; index++)
      feed.own(`Later question ${String(index)}?`, 63 + index).reply(`Later answer ${String(index)}.`, 63 + index);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await feed.readAsync(".work-entry", entry, 0);
    const viewport = Required.of(feed.view.viewport()).getBoundingClientRect();
    const summary = (): DOMRect | undefined => feed.all("[data-message-id=m49]")[0]?.getBoundingClientRect();
    const head = (): DOMRect => Required.of(feed.all("nol-teamrun-work-line .work-head")[0]).getBoundingClientRect();
    const pressedAt = head().top;
    const answerAt = summary()?.top ?? Number.POSITIVE_INFINITY;
    await feed.clickAsync(".work-open");
    const answer = Required.of(summary());

    expect([answerAt < viewport.bottom, head().top >= viewport.top - 1, answer.top < viewport.bottom]).toEqual([isAnswerShown, true, true]);
    expect(Math.abs(isAnswerShown ? answer.top - answerAt : head().top - pressedAt)).toBeLessThan(1);
  });

  it("keeps the time beside shortened names when both fit on a wide working line", async () => {
    feed.view.element().style.width = "76rem";
    feed.from("Bartholomew Featherstonehaugh", "First.", 1).replyWith(at(LineSteps.all, 1), 1)
      .from("Alexandria of the second team", "Second.", 2).replyWith(at(LineSteps.ran, 2), 2)
      .from("Maximilian Montgomery-Wolfe", "Third.", 3).replyWith(at(LineSteps.ran, 3), 3, MessageStatus.Running);
    await feed.openAsync();

    const label = Required.of(feed.all(".work-head .sent-toggle")[0]).getBoundingClientRect();
    const time = Required.of(feed.all(".work-head .work-time")[0]).getBoundingClientRect();
    expect(feed.all(".work-names")[0]?.textContent).toContain("…");
    expect(time.height).toBeGreaterThan(0);
    expect(time.top).toBeLessThan(label.bottom);
    expect(time.left).toBeGreaterThanOrEqual(label.right);
  });

  describe.each([12, 13, 18])("with Message text size %d", size => {
    it.each([60, 40, 38, 37, 33, 31, 30, 29.5, 22])("keeps the words whole and the line as high in a chat %s rem wide, cuts the names before the sent count and puts the arrow after what shows", async width => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      feed.view.element().style.width = `${width * Math.max(1, size / 13)}rem`;
      feed.from("Bartholomew Featherstonehaugh", "First.", 1).replyWith(at(LineSteps.all, 1), 1)
        .from("Alexandria of the second team", "Second.", 2).replyWith(at(LineSteps.ran.slice(0, 2), 2), 2, MessageStatus.Running);
      await feed.openAsync();
      const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
      const shown = Required.of(feed.all(words)[0]);
      const chevron = Required.of(feed.all(".work-head .sent-chevron")[0]).getBoundingClientRect();
      const working = line.getBoundingClientRect().height;
      expect([shown.scrollWidth > shown.clientWidth, line.scrollWidth > line.clientWidth]).toEqual([false, false]);
      expect(shown.getBoundingClientRect().left).toBeGreaterThan(chevron.right);
      const label = Required.of(feed.all(".work-head .sent-toggle")[0]);
      expect(label.scrollWidth <= label.clientWidth || getComputedStyle(label).textOverflow === "ellipsis").toBe(true);
      const sent = Required.of(feed.all(".work-head .work-fixed")[1]);
      const isSentShown = sent.getBoundingClientRect().top < label.getBoundingClientRect().bottom - 1;
      expect([isSentShown || width < 30, !isSentShown || sent.getBoundingClientRect().right <= label.getBoundingClientRect().right + 1]).toEqual([true, true]);
      expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(chevron.left + 1);
      const names = Required.of(feed.all(".work-names")[0]).getBoundingClientRect();
      expect(!isSentShown || sent.scrollWidth <= sent.clientWidth + 1 || names.width <= leastWidthOf(Required.of(feed.all(".work-names")[0])) + 1.5).toBe(true);
      expect(feed.all(".work-names, .work-fixed").filter(t => t.getBoundingClientRect().top < label.getBoundingClientRect().bottom - 1)
        .filter(t => t.scrollWidth > t.clientWidth && t.getBoundingClientRect().width < leastWidthOf(t) && width > 22).map(t => t.textContent)).toEqual([]);
      expect(names.width > 12 || width < 38).toBe(true);
      const times = Required.of(feed.all(".work-head .work-time")[0]).getBoundingClientRect();
      const showsTime = times.height > 0 && times.top < label.getBoundingClientRect().bottom;
      const namesShown = Required.of(feed.all(".work-names")[0]);
      const namesCut = names.width < 1 || namesShown.scrollWidth > namesShown.clientWidth + 1 || namesShown.textContent.includes("…");
      expect([!showsTime || width > 22, showsTime || namesCut]).toEqual([true, true]);
      expect(!showsTime || times.right <= chevron.left + 1).toBe(true);
      expect(chevron.left - (showsTime ? times : label.getBoundingClientRect()).right).toBeLessThan(6);
      AppearanceFixture.expectPixels(Required.of(feed.all(stop)[0]).getBoundingClientRect().right, line.getBoundingClientRect().right);
      await feed.putAsync(3, "m2", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

      AppearanceFixture.expectPixels(Required.of(feed.all("nol-teamrun-work-line")[0]).getBoundingClientRect().height, working);
    });
  });

  it.each([12, 13])("shows the clock whole before the arrow when the names leave it room, with Message text size %d", async size => {
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    feed.view.element().style.width = `${60 * Math.max(1, size / 13)}rem`;
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1).from("Ann", "Second.", 2).replyWith(at(LineSteps.ran.slice(0, 2), 2), 2, MessageStatus.Running);
    await feed.openAsync();
    const label = Required.of(feed.all(".work-head .sent-toggle")[0]).getBoundingClientRect();
    const times = Required.of(feed.all(".work-head .work-time")[0]).getBoundingClientRect();
    const chevron = Required.of(feed.all(".work-head .sent-chevron")[0]).getBoundingClientRect();

    expect([times.height > 0, times.top < label.bottom, times.right <= chevron.left + 1, chevron.left - times.right < 6]).toEqual([true, true, true, true]);
  });

  it.each(["Bob", "W", "Bartholomew Featherstonehaugh"])("leaves the first letter of %s and a whole … in the narrowest line", async name => {
    feed.view.element().style.width = "16rem";
    feed.from(name, "First.", 1).replyWith(at(LineSteps.all, 1), 1).from("Carol", "Second.", 2)
      .replyWith(at(LineSteps.ran.slice(0, 2), 2), 2, MessageStatus.Running);
    await feed.openAsync();
    const names = Required.of(feed.all(".work-names")[0]);

    expect(names.getBoundingClientRect().width).toBeGreaterThanOrEqual(leastWidthOf(names));
  });

  it("lets a long command's words take half of a chat 32 rem wide and cuts the rest", async () => {
    const long = new MessageDetail(1, DetailKind.Command, "> npm run docs:shots:window -- --grep messages-grouped --project chromium --workers 1",
      { tool: "Bash", toolUseId: "b1", [Resources.titleField]: "Take every documentation picture again in light and dark at twice the size" },
      SampleData.timestamp);
    feed.view.element().style.width = "32rem";
    feed.from("Bob", "First.", 1).replyWith(at(LineSteps.all, 1), 1)
      .from("Alice", "Second.", 2).replyWith(at([LineSteps.thought, long], 2), 2, MessageStatus.Running);
    await feed.openAsync();
    const shown = Required.of(feed.all(words)[0]);
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
    const label = Required.of(feed.all(".work-head .sent-toggle")[0]);
    const chevron = Required.of(feed.all(".work-head .sent-chevron")[0]).getBoundingClientRect();

    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(chevron.left + 1);
    expect([shown.scrollWidth > shown.clientWidth, getComputedStyle(shown).textOverflow, line.scrollWidth > line.clientWidth])
      .toEqual([true, "ellipsis", false]);
    AppearanceFixture.expectPixels(shown.getBoundingClientRect().width, feed.view.element().getBoundingClientRect().width / 2);
  });
});
