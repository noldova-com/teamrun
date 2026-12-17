/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import {
  Approval, ApprovalKind, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, ChatSearchHit, DetailKind, EventName, MessageDetail, MessageSender, MessageStatus,
  MethodName
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import { LineReason } from "../../../fixtures/line-reason.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the work of replies to other chats on their line", () => {
  const words = ".work-words";
  const stop = ".work-stop";
  const group = "2 messages from Bob, Alice · 12:01–12:02 PM";
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
  });

  afterEach(() => feed.release());

  it("never moves the chat while ten messages arrive and their replies think, run a command and send a message", async () => {
    for (let minute = 0; minute < 6; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    feed.from("Bob", "Message 0.", 10);
    await feed.openWithComposerAsync();
    await feed.scrollToEndAsync();
    const parts = [new WatchedPart("line", () => feed.all(".sent-line").at(-1)), new WatchedPart("last row", () => feed.all(".nol-virtual-list-rows")[0], true),
      new WatchedPart("answer", () => feed.all("[data-message-id=m11] .nol-markdown-view")[0]),
      new WatchedPart("composer", () => feed.all("nol-teamrun-composer")[0]),
      new WatchedPart("composer's end", () => feed.all("nol-teamrun-composer")[0], true)];
    const shown: string[] = [];
    const shifts = await PartShifts.inWindowAsync(parts, async () => {
      for (let index = 0; index < 10; index++) {
        if (index > 0) {
          feed.from(index % 2 === 0 ? "Bob" : "Carol", `Message ${index}.`, 10 + index);
          await feed.receiveAsync();
        }
        await LineSteps.playAsync(feed, 13 + 2 * index, 10 + index);
        shown.push(Required.of(feed.outline().at(-1)));
      }
    });

    expect(shifts).toEqual(["line 0 px", "last row 0 px", "answer 0 px", "composer 0 px", "composer's end 0 px"]);
    expect([shown[0], shown[1], shown[9]]).toEqual(["From Bob | 12:10 PM", "2 messages from Bob, Carol · 2 sent · 12:10–12:11 PM",
      "10 messages from Bob, Carol · 10 sent · 12:10–12:19 PM"]);
  });

  it("says what the newest reply does on the line, and what still runs after it", async () => {
    const running = new BackgroundTask("b1", "c1", "m2", "codex", "npm test", BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).put(2, "m1", [], MessageStatus.Pending, 2);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
    await feed.openAsync();
    const shown = [...feed.shownTexts(words)];
    for (const details of [[], LineSteps.ran.slice(0, 1), LineSteps.ran.slice(0, 2), LineSteps.ran]) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      shown.push(...feed.shownTexts(words));
    }
    const live = [feed.all(".work-dot").length, feed.all(stop).length];
    await feed.putAsync(2, "m1", LineSteps.ran, MessageStatus.Completed, 2);
    await Wait.until(() => expect(feed.shownTexts(words)).toEqual(["1 task running"]));
    const resting = [feed.all(".work-dot").length, feed.all(stop).length];
    feed.context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Completed, 0, SampleData.timestamp).toJson());

    await Wait.until(() => expect(feed.all(words)).toHaveLength(0));
    expect(shown).toEqual(["Waiting for its turn", "Thinking…", "Thinking…", "Running a command…", "Thinking…"]);
    expect([live, resting, feed.outline()]).toEqual([[1, 1], [0, 0], [group]]);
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
    feed.from("Bob", "First.", 1).replyWith(LineSteps.ran.slice(0, 1), 1, MessageStatus.Running)
      .put(2, "m0", LineSteps.ran.slice(0, 2), MessageStatus.Running, 1);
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
    for (const details of [LineSteps.ran, LineSteps.all]) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", [...LineSteps.all, ...added], status, 2);
    feed.from("Carol", "Third.", 3).replyWith(LineSteps.all, 3);
    await feed.receiveAsync();
    rows.push(feed.messageIds());
    const before = feed.outline();
    await feed.reopenAsync();

    expect(rows).toEqual([[], [], [], ["m2"]]);
    expect(before.slice(0, 2)).toEqual(["1 message from Bob · 12:01 PM", "From Alice | 12:02 PM"]);
    await Wait.until(() => expect(feed.outline()).toEqual(before), MarkdownWait.coldImport);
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
    for (const details of [LineSteps.ran, LineSteps.all]) {
      await feed.putAsync(2, "m1", details, MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", [...LineSteps.all, ...added], status, 2);
    feed.from("Carol", "Third.", 3).replyWith(LineSteps.all, 3);
    await feed.receiveAsync();
    rows.push(feed.messageIds());
    const before = feed.outline();
    await feed.reopenAsync();

    expect(rows).toEqual([[], [], [], []]);
    expect(before).toEqual(["3 messages from Bob, Alice, Carol · 2 sent · 12:01–12:03 PM"]);
    await Wait.until(() => expect(feed.outline()).toEqual(before), MarkdownWait.coldImport);
  });

  it("keeps an answer that another chat waits for on the line as it's written, once it's given back, and when the chat is opened again", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).awaits("m2").put(2, "m1", [], MessageStatus.Running, 2);
    await feed.openAsync();
    const rows = [feed.messageIds()];
    for (const text of ["All", "All three links work."]) {
      await feed.putAsync(2, "m1", [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, text)], MessageStatus.Running, 2);
      rows.push(feed.messageIds());
    }
    await feed.putAsync(2, "m1", [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, "All three links work.")], MessageStatus.Completed, 2);
    const ended = feed.outline();
    await feed.putAsync(2, "m1", [...LineSteps.ran, new MessageDetail(3, DetailKind.Text, "All three links work.",
      { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp)], MessageStatus.Completed, 2);
    const returned = feed.outline();
    await feed.reopenAsync();

    expect([rows, ended, returned]).toEqual([[[], [], []], [group], ["2 messages from Bob, Alice · 1 sent · 12:01–12:02 PM"]]);
    expect(feed.outline()).toEqual(returned);
  });

  it("gives a reply rows of its own with a permission, which it keeps once it's answered and when the chat is opened again", async () => {
    const asked = new Approval("ap1", "m1", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    feed.from("Bob", "First.", 1).replyWith(LineSteps.ran, 1, MessageStatus.Running);
    await feed.openAsync();
    const rows = [feed.messageIds()];
    feed.context.emit(EventName.ApprovalCreated, asked.toJson());
    await feed.putAsync(1, "m0", LineSteps.ran, MessageStatus.AwaitingApproval, 1);
    rows.push(feed.messageIds());
    feed.context.emit(EventName.ApprovalUpdated, asked.withDecision(Required.of(asked.options[0]).id, SampleData.timestamp).toJson());
    await feed.putAsync(1, "m0", LineSteps.ran, MessageStatus.Completed, 1);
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

  it("gives a finished task's reply rows of its own once the person wrote after its group, and leaves it out of the next group's Stop", async () => {
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1).own("Go on.", 2).reply("Going on.", 2)
      .from("Alice", "Second.", 3).replyWith(LineSteps.ran.slice(0, 2), 3, MessageStatus.Running);
    await feed.openAsync();
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    await feed.putAsync(6, "m1", [woke, LineSteps.command], MessageStatus.Running, 4);
    feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
    const shown = [feed.messageIds(), feed.shownTexts(words)];
    await feed.clickAsync(stop);

    expect(shown).toEqual([["m2", "m3", "m6"], ["Running a command…"]]);
    expect(feed.context.allParametersOf(MethodName.MessageCancel)).toEqual([{ messageId: "m5" }]);
  });

  it("keeps a reply on the line while its text can still become a listed one", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith([], 2, MessageStatus.Running);
    await feed.openAsync();
    const rows: number[] = [];
    for (const text of ["", "o", "ok"]) {
      await feed.putAsync(2, "m1", [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, text)], MessageStatus.Running, 2);
      rows.push(feed.messageIds().length);
    }
    await feed.putAsync(2, "m1", [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, "ok")], MessageStatus.Completed, 2);

    expect([rows, feed.outline()]).toEqual([[0, 0, 0], [group]]);
  });

  it("shows a single message's work on its From line, its steps once the line opens, and turns it into the group's line in place", async () => {
    feed.own("Go.", 0).reply("Started.", 0).from("Bob", "First.", 1).replyWith(LineSteps.ran.slice(0, 2), 1, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()[1]).toContain("Started."), MarkdownWait.coldImport);
    const folded = [feed.outline().slice(2), feed.shownTexts(words)];
    const line = Required.of(feed.all(".reply-line")[0]).getBoundingClientRect();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    const opened = feed.messageIds();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    const closed = feed.messageIds();
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    const grouped = Required.of(feed.all(".group-line")[0]).getBoundingClientRect();

    expect([folded, opened, closed]).toEqual([[["From Bob | 12:01 PM"], ["Running a command…"]], ["m0", "m1", "m3"], ["m0", "m1"]]);
    expect([feed.outline().slice(2), feed.shownTexts(words)]).toEqual([[group], ["Running a command…"]]);
    AppearanceFixture.expectPixels((grouped.top + grouped.bottom) / 2, (line.top + line.bottom) / 2);
  });

  it("opens a single message's line at its hidden reply that a search finds", async () => {
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1);
    await feed.openAsync();
    const hidden = feed.messageIds();
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "Dan", feed.messageAt(1).createdAt, 1), "Dan");

    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    expect(hidden).toEqual([]);
  });

  it("keeps a reply that a finished task starts on the line, with the text it writes, until it ends saying something, and leaves the first one there", async () => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith(LineSteps.all, 2);
    await feed.openAsync();
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    const rows: (readonly (string | undefined)[])[] = [];
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    for (const details of [[woke], [woke, step], [woke, step, SampleData.detail(2, DetailKind.Text, "The tests pass.")]]) {
      await feed.putAsync(3, "m2", details, MessageStatus.Running, 3);
      rows.push([...feed.messageIds(), ...feed.shownTexts(words)]);
    }
    await feed.putAsync(3, "m2", [woke, step, SampleData.detail(2, DetailKind.Text, "The tests pass.")], MessageStatus.Completed, 3);
    rows.push(feed.messageIds());

    expect(rows).toEqual([["Thinking…"], ["Running a command…"], ["The tests pass."], ["m3"]]);
    expect(feed.outline()[0]).toBe("2 messages from Bob, Alice · 1 sent · 12:01–12:02 PM");
  });

  it.each([["keeps", "", "12:03", []], ["shows", "Passed.", "12:02", ["m4"]]])("%s the reply to a finished task with the text \"%s\"", async (_, text, end, shown) => {
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).replyWith(LineSteps.all, 2).taskWake(text, 3, "m2", LineSteps.ran);
    await feed.openAsync();

    expect(feed.messageIds()).toEqual(shown);
    expect(feed.outline()[0]).toBe(`2 messages from Bob, Alice · 1 sent · 12:01–${end} PM`);
  });

  it("keeps a finished task's reply on the line when the page starts at it, before and after the earlier page comes", async () => {
    feed.holdEarlier();
    for (let index = 0; index < Resources.messagePageSize - 3; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1).taskWake("", 2, `m${Resources.messagePageSize - 2}`, LineSteps.ran);
    for (let index = 0; index < 40; index++)
      feed.own("After.", 5);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    const reply = `m${Resources.messagePageSize}`;
    const before = feed.messageIds();
    await feed.readEarlierAsync();

    expect([before.includes(`m${Resources.messagePageSize + 1}`), before.includes(reply), feed.messageIds().includes(reply)]).toEqual([true, false, false]);
    expect(feed.outline()).toContain("From Bob | 12:01 PM");
  });

  it("gives a task's reply rows of its own when the one that started the task isn't loaded and a newer group stands before it, also once that one is", async () => {
    feed.holdEarlier().from("Bob", "First.", 1).replyWith(LineSteps.all, 1);
    for (let index = 0; index < Resources.messagePageSize; index++)
      feed.own("Go on.", 2);
    feed.from("Carol", "Last.", 4).replyWith(LineSteps.all, 4);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    const sequence = 4 + Resources.messagePageSize;
    const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
    await feed.putAsync(sequence, "m1", [woke, LineSteps.command], MessageStatus.Running, 5);
    const shown = [[feed.messageIds().at(-1), feed.all(words).length]];
    await feed.readEarlierAsync();
    shown.push([feed.messageIds().at(-1), feed.all(words).length]);

    expect(shown).toEqual([[`m${sequence}`, 0], [`m${sequence}`, 0]]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])("shows the same replies before and after an earlier page comes, cut %s rows into the group", async cut => {
    feed.holdEarlier();
    for (let index = 0; index < Resources.messagePageSize - cut; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1)
      .from("Alice", "Second.", 2).replyWith([...LineSteps.all, SampleData.detail(5, DetailKind.Text, "Done.")], 2)
      .from("Bob", "Third.", 3).replyWith(LineSteps.ran, 3).from("Alice", "Fourth.", 4);
    for (let index = 0; index < 40; index++)
      feed.own("After.", 5);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    const replies = [1, 3, 5].map(t => `m${Resources.messagePageSize - cut + t}`);
    const before = feed.messageIds().filter(t => replies.includes(String(t)));
    await feed.readEarlierAsync();

    expect(before).toEqual(cut > 3 ? [] : [replies[1]]);
    expect(feed.messageIds().filter(t => replies.includes(String(t)))).toEqual([replies[1]]);
    expect(feed.outline().filter(t => /^(From|\d+ messages? from) /.test(t)))
      .toEqual(["1 message from Bob · 1 sent · 12:01 PM", "From Alice | 12:02 PM", "2 messages from Bob, Alice · 12:03–12:04 PM"]);
  });

  describe.each([12, 13, 18])("with Message text size %d", size => {
    it.each([60, 40, 38, 37, 33, 31, 30, 29.5, 22])("keeps the words whole and the line as high in a chat %s rem wide, cuts the names first and leaves out the time last", async width => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      feed.view.element().style.width = `${width * Math.max(1, size / 13)}rem`;
      feed.from("Bartholomew Featherstonehaugh", "First.", 1).replyWith(LineSteps.all, 1)
        .from("Alexandria of the second team", "Second.", 2).replyWith(LineSteps.ran.slice(0, 2), 2, MessageStatus.Running);
      await feed.openAsync();
      const line = Required.of(feed.all("nol-teamrun-source-group-line")[0]);
      const shown = Required.of(feed.all(words)[0]);
      const chevron = Required.of(feed.all(".group-live > .sent-chevron")[0]).getBoundingClientRect();
      const working = line.getBoundingClientRect().height;
      expect([shown.scrollWidth > shown.clientWidth, line.scrollWidth > line.clientWidth]).toEqual([false, false]);
      expect(shown.getBoundingClientRect().left).toBeGreaterThan(chevron.right);
      const label = Required.of(feed.all(".group-line .sent-toggle")[0]);
      expect(label.scrollWidth <= label.clientWidth || getComputedStyle(label).textOverflow === "ellipsis").toBe(true);
      const sent = Required.of(feed.all(".group-line .group-fixed")[1]).getBoundingClientRect();
      expect(sent.right <= label.getBoundingClientRect().right + 1).toBe(width >= 38);
      expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(chevron.left + 1);
      const names = Required.of(feed.all(".group-names")[0]).getBoundingClientRect();
      expect(names.width > 12 || width < 38).toBe(true);
      const times = Required.of(feed.all(".group-time")[0]).getBoundingClientRect();
      const showsTime = times.height > 0 && times.bottom > line.getBoundingClientRect().top;
      expect(showsTime).toBe(width >= 38);
      expect(chevron.left - (showsTime ? times : label.getBoundingClientRect()).right).toBeLessThan(6);
      AppearanceFixture.expectPixels(Required.of(feed.all(stop)[0]).getBoundingClientRect().right, line.getBoundingClientRect().right);
      await feed.putAsync(3, "m2", LineSteps.ran, MessageStatus.Completed, 2);

      AppearanceFixture.expectPixels(Required.of(feed.all("nol-teamrun-source-group-line")[0]).getBoundingClientRect().height, working);
    });
  });

  it("lets a long command's words take half of a chat 32 rem wide and cuts the rest", async () => {
    const long = new MessageDetail(1, DetailKind.Command, "> npm run docs:shots:window -- --grep messages-grouped --project chromium --workers 1",
      { tool: "Bash", toolUseId: "b1", [Resources.titleField]: "Take every documentation picture again in light and dark at twice the size" },
      SampleData.timestamp);
    feed.view.element().style.width = "32rem";
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1)
      .from("Alice", "Second.", 2).replyWith([LineSteps.thought, long], 2, MessageStatus.Running);
    await feed.openAsync();
    const shown = Required.of(feed.all(words)[0]);
    const line = Required.of(feed.all("nol-teamrun-source-group-line")[0]);
    const label = Required.of(feed.all(".group-line .sent-toggle")[0]);
    const chevron = Required.of(feed.all(".group-live > .sent-chevron")[0]).getBoundingClientRect();

    expect([label.scrollWidth > label.clientWidth, getComputedStyle(label).textOverflow]).toEqual([true, "ellipsis"]);
    expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(chevron.left + 1);
    expect([shown.scrollWidth > shown.clientWidth, getComputedStyle(shown).textOverflow, line.scrollWidth > line.clientWidth])
      .toEqual([true, "ellipsis", false]);
    AppearanceFixture.expectPixels(shown.getBoundingClientRect().width, feed.view.element().getBoundingClientRect().width / 2);
  });

  it("draws every reply as before with grouping off", async () => {
    feed.set(Resources.groupOtherChatMessagesSetting, false).from("Bob", "First.", 1).replyWith(LineSteps.ran.slice(0, 2), 1, MessageStatus.Running);
    await feed.openAsync();
    TestBed.tick();

    expect([feed.messageIds(), feed.all("nol-teamrun-line-work").length]).toEqual([["m1"], 0]);
  });
});
