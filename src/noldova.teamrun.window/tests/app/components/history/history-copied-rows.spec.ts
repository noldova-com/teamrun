/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, AttachmentContent, AuthStatus,
  ChatReturn, ContentClip, ContentRange, DetailKind, EventName, FileChangeSummary, MessageAttachment,
  MessageContentReadParams, MessageDetail, MessageSender, MessageStatus,
  MethodName, PlanStep, PlanStepStatus, ReplyAction, ReplyPlan, Resources as ProtocolResources, WorkCheckChanges, WorkChecksPayload
} from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { AnsweredRequests } from "../../../fixtures/answered-requests.fixture";
import { CheckedWork } from "../../../fixtures/checked-work.fixture";
import { CopiedRows } from "../../../fixtures/copied-rows.fixture";
import { CutPartCase } from "../../../fixtures/cut-part-case.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SamplePages } from "../../../fixtures/sample-pages.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { StoredNoteCase } from "../../../fixtures/stored-note-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent's copy of a row that isn't drawn", () => {
  const toggles = [".work-open", ".activity-toggle", ".sent-toggle", ".wake-toggle", ".run-toggle", "button.work-row", ".nol-teamrun-session-compacted-toggle", ".sustain-handover-toggle", ".wake-task-row",
    "nol-teamrun-edited-files button.header", "nol-teamrun-edited-files .arrow", "nol-teamrun-plan-card .header", ".nol-teamrun-answer-run", ".call-row"];
  const said = (sequence: number, text: string = "I checked it."): MessageDetail => SampleData.detail(sequence, DetailKind.Text, text);
  const noted = (sequence: number, text: string, payload: MessageDetail["payload"]): MessageDetail => new MessageDetail(sequence, DetailKind.Note, text, payload, SampleData.timestamp);
  const failed = (text: string, payload: MessageDetail["payload"]): MessageDetail => new MessageDetail(1, DetailKind.Error, text, payload, SampleData.timestamp);
  const changed = (count: number): MessageDetail => new MessageDetail(0, DetailKind.FileChange, "Edited files", { status: "completed",
    changes: Array.from({ length: count }, (_, i) => ({ path: `D:\\repo\\file${i}.ts`, kind: "update", diff: i === 1 ? "" : "@@ -1 +1 @@\n-Old\n+New\n" })) }, SampleData.timestamp);
  const generated = (savedPath: string | null, imageData: string | null, clips: readonly ContentClip[] = []): MessageDetail => new MessageDetail(1, DetailKind.Note, "Generated image",
    { itemType: "imageGeneration", status: "completed", savedPath, imageData, mediaType: "image/png" }, SampleData.timestamp, null, clips);
  const picture = ImagePixels.png(48, 32, "teal");
  let feed: OtherChatsFeed;

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  const readsPages = (): OtherChatsFeed => {
    const made = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    made.context.answerModule(SamplePages.list, () => [SamplePages.page("p1", "Launch checklist").toJson(), SamplePages.page("p2", "Trail map", 3, 5, SamplePages.sol).toJson()]);
    made.context.answer(MethodName.ProviderList, () => [SampleData.provider.withCheck(AuthStatus.Expired, null, "1.0", SampleData.timestamp, null).toJson()]);
    made.context.answer(MethodName.AttachmentShare, () => made.context.share(`data:image/png;base64,${picture}`));
    made.context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("graph.png", "image/png", 4, picture).toJson());
    return made;
  };
  const copyOfAsync = async (row: number): Promise<string> =>
    Required.of((await new CopiedRows(feed.view.fixture().debugElement).undrawnAsync()).find(t => t.row === String(row))).text;
  const expectSameAsync = async (leftOut: string | null = null): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-virtual-list-slot").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    await Wait.until(() => expect(feed.all("nol-checked-card .since").map(t => t.textContent.trim())).not.toContain(""));
    const copies = new CopiedRows(feed.view.fixture().debugElement);
    expect(await copies.undrawnAsync(), "closed").toEqual(copies.drawn(leftOut));
    for (const toggle of toggles) {
      const closed = feed.all(`${toggle}[aria-expanded=false]`);
      if (closed.length === 0)
        continue;
      closed.forEach(t => t.click());
      await feed.view.settleAsync();
      expect(await copies.undrawnAsync(), toggle).toEqual(copies.drawn(leftOut));
    }
  };

  it("says a person's message and a reply as they are drawn, with their code, lists, table, quote, heading and link", async () => {
    feed = new OtherChatsFeed().own("Run **this**:\n\n```\nnpm ci\nnpm test\n```\n\n- first\n- second", 0)
      .reply("It ran:\n\n1. one\n2. two\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n> quoted `code`\n\n# Head\n\n[link](https://example.com)\nnext line", 1)
      .reply("And more.", 1).own("Thank you.", 2);

    await expectSameAsync();
  });

  it.each([true, false])("says a reply's steps as they are drawn, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0)
      .replyWith([...OrderedSteps.worked, new MessageDetail(9, DetailKind.Error, "It broke.", null, OtherChatsFeed.at(10))], 1).lasted(65)
      .own("Again.", 2).replyWith([...OrderedSteps.ran(0, "Check the list", 3)], 3, MessageStatus.Cancelled);

    await expectSameAsync();
  });

  it.each([true, false])("says messages from other chats, joined and alone, and what they started, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).from("Bob", "Are the **links** right?", 3).reply("They are.", 3).from("Ann", "And the pictures?", 4)
      .fromWithNote("Cid", "And this?", "A note.", 5).urgent("Dan", "Now!", 5, null).reply("Yes.", 6).woken(["Eve"], 7).taskWake("Seen.", 8, "m2");

    await expectSameAsync();
  });

  it.each([true, false])("says a wake no reply came back to and a message from outside, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).from("Bob", "Are the **links** right?", 3).own("Hm.", 4).woken([], 5, [], { wakeEnd: "lost" }).own("Oh.", 6)
      .fromProgram("Deploy", "Done.", 7);

    await expectSameAsync();
  });

  it.each([...StoredNoteCase.onOwnLines(), ...StoredNoteCase.inReplies(), ...StoredNoteCase.afterWakes()])("says the note of $name", async ({ addTo }) => {
    feed = addTo(new OtherChatsFeed().own("Go.", 0)).own("Then?", 2);

    await expectSameAsync();
  });

  it.each([...StoredNoteCase.onOwnLines(), ...StoredNoteCase.inReplies(), ...StoredNoteCase.afterWakes()])("says the note of $name beside every step", async ({ addTo }) => {
    feed = addTo(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Go.", 0)).own("Then?", 2);

    await expectSameAsync();
  });

  it.each(["c2", "c9"])("says a reply that went back to the chat %s, closed and opened", async chatId => {
    feed = readsPages().own("Go.", 0).replyWith([said(0, "On it."), new MessageDetail(1, DetailKind.Text, "All **done**.",
      { replyTo: new MessageSender(chatId, "bob", "Bob").toJson() }, SampleData.timestamp)], 1).own("Then?", 2);

    await expectSameAsync();
  });

  it.each([true, false])("says a reply's plan and the message that steered it, with only the last text shown: %s", async lastOnly => {
    const plan = new ReplyPlan([new PlanStep("One", PlanStepStatus.Completed, null), new PlanStep("Two", PlanStepStatus.Pending, null)], null, "# Plan").toJson();
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).replyWith([OrderedSteps.said(0, "Before.", 1), OrderedSteps.said(1, "After.", 4),
      new MessageDetail(2, DetailKind.Plan, "plan", plan, SampleData.timestamp)], 1).steer("Look here.", 3, "m1").own("Then?", 5);

    await expectSameAsync();
  });

  it("says the files a reply edited, its pages and its attachments", async () => {
    feed = readsPages().own("Go.", 0).replyWith([changed(5), said(1)], 1).own("And?", 2)
      .replyWith([...SendSteps.page([], "teamrun_show_page", JSON.stringify(SamplePages.page("p1", "Launch checklist").toJson())), said(2)], 3).own("Then?", 4)
      .replyWith([...SendSteps.page([], "teamrun_edit_page", JSON.stringify(SamplePages.page("p2", "Trail map", 3).toJson())), said(2)], 5).own("More?", 6)
      .replyWith([changed(1), said(1)], 7).own("Look.", 8).reply("Attached.", 9);
    feed.attach(9, [new MessageAttachment("trail.png", "image/png", 4, "D:\\repo\\trail.png"), new MessageAttachment("guide.pdf", "application/pdf", 2_048, "D:\\repo\\guide.pdf")]);

    await expectSameAsync(".wrap");
  });

  it.each(CheckedWork.all)("says a reply's check: $name", async ({ work }) => {
    feed = new OtherChatsFeed().own("Go.", 0).replyWith([changed(2), said(1)], 1).own("Then?", 2);
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", Object.isNull(work) ? [] : [work], true).toJson());

    await expectSameAsync("nol-teamrun-work-check [nol-button]");
    expect((await copyOfAsync(1)).includes("Ben")).toBe(!Object.isNull(work));
  });

  it("copies the files of a reply without a teammate, which no check is offered for", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).replyWith([changed(2), said(1)], 1).change(1, { teammateId: null, teammateName: null }).own("Then?", 2);
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [CheckedWork.done], true).toJson());

    await feed.openAsync();
    expect(feed.all("nol-teamrun-work-check")).toEqual([]);
    const copied = await copyOfAsync(1);
    expect([copied.includes("Edited2files"), copied.includes("Ben")]).toEqual([true, false]);
  });

  it("says that a check changed under an open field, and leaves the words out that aren't sent", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).replyWith([changed(2), said(1)], 1).own("Then?", 2);
    const at = "2026-12-29T10:00:00.000Z";
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [CheckedWork.done], true).toJson());
    await feed.openAsync();
    Required.of(feed.all("nol-checked-card button").find(t => t.textContent.trim() === "Send back")).click();
    await feed.view.settleAsync();
    feed.context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", at, [], "k1").toJson());
    feed.context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [CheckedWork.done.with({ at })], true).toJson());

    await expectSameAsync("nol-teamrun-work-check [nol-button]");
    expect(await copyOfAsync(1)).toContain("Thecheckchangedwhileyouwrote.");
  });

  it("says a reply's pictures by their names and why one is missing", async () => {
    feed = readsPages().own("Go.", 0).replyWith([said(0), generated(null, picture)], 1).own("And?", 2).replyWith([said(0), generated(null, null)], 3).own("Then?", 4)
      .replyWith([new MessageDetail(0, DetailKind.FileChange, "Wrote a chart", { changes: [{ path: "D:\\repo\\out\\graph.png", kind: "add" }] }, SampleData.timestamp), said(1)], 5)
      .own("More?", 6).replyWith([new MessageDetail(0, DetailKind.FileChange, "Wrote a chart", { changes: [{ path: "D:\\repo\\out\\graph.png", kind: "add" }] },
        SampleData.timestamp), said(1, "I saved `D:\\repo\\out\\graph.png`.")], 7);

    await expectSameAsync("[data-message-id=m7] nol-teamrun-image-preview");
  });

  it("says why a reply failed or stopped, without the buttons beside it", async () => {
    feed = readsPages().own("Go.", 0).replyWith([said(0), failed("Codex isn't signed in.", { action: ReplyAction.SignIn })], 1, MessageStatus.Failed).own("And?", 2)
      .replyWith([said(0), failed("Stopped: Claude reached its usage limit.", { usedUp: true, stopped: true })], 3, MessageStatus.Failed).own("Then?", 4)
      .replyWith([said(0), failed("The usage limit is reached.", { usedUp: true })], 5, MessageStatus.Failed).own("More?", 6)
      .replyWith([SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "Please check it, Dan." }),
        noted(1, "The chat can't be reached.", { toolUseId: "tu-0", isError: true })], 7);

    await expectSameAsync(".show-providers");
  });

  it("says who brought the chat back from the archive above the reply to that message", async () => {
    feed = readsPages().own("Go.", 0).replyFor("It is done.", 1, 5).own("Good.", 2);
    feed.context.answer(MethodName.ChatList, () => [SampleData.conversation.withArchive(null, new ChatReturn("m0", "Reviewer")).toJson()]);

    await expectSameAsync();

    expect(await copyOfAsync(1)).toContain("Backfromthearchive:Reviewersentamessagehere");
  });

  it("says what moved a reply to another account, what its handover carried and that its session began anew", async () => {
    feed = readsPages().own("Go.", 0).replyWith([noted(0, "Moved to Codex.", { source: "sustain", handover: "Bob's chat so far", carried: ["The first message", "Messages 4 to 9"], reads: "Codex reads the rest." }),
      noted(1, "Moved back.", { source: "sustain" }), noted(2, "The session couldn't be resumed.", { source: "resume" }), said(3)], 1);

    await expectSameAsync();
  });

  it.each([true, false])("says a reply that went on with another account as one, with its line closed and opened, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).replyWith([said(0, "Before.")], 1, MessageStatus.Moved)
      .replyWith([noted(0, "Monday is full, Lead goes on with Tuesday", { source: "sustain", full: "Monday", resetsAt: SampleData.timestamp,
        session: "A new session started there.", handover: "The chat so far", carried: ["The first message"],
        reads: "Claude reads the rest." }), said(1, "After.")], 2).own("Then?", 3)
      .replyWith([noted(0, "Monday can be used again, Lead goes back to it", { source: "sustain", session: "The same session goes on there." }),
        said(1, "Done.")], 4).own("Good.", 5);

    await expectSameAsync();
  });

  it("says messages a reply sent, to a chat that is there and to one that is gone", async () => {
    const gone = [SendSteps.call(3, "teamrun_send_message", { chat_id: "c9", text: "Is **anybody** there?" }),
      SendSteps.answer(4, 3, JSON.stringify(SendSteps.result("c9", [], ["Eve"]).toJson()))];
    feed = readsPages().own("Go.", 0).replyWith([said(0), ...SendSteps.sent(1, "Dan"), ...gone, said(5, "Both are sent.")], 1);

    await expectSameAsync();
  });

  it.each([true, false])("says the commands, sub-agents and reminders that woke a teammate and what they left, with only the last text shown: %s", async lastOnly => {
    const tasks = [{ kind: "command", name: "Run the tests", ending: "exited with code 0", text: "3 passed", command: "npm test" },
      { kind: "agent", name: "Read the guide", ending: null, text: "The guide is **right**." }, { kind: "agent", name: "Rest", ending: null, text: "" }];
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).reply("Started.", 0).taskEnded("agent", 1, "m0", [said(1, "It passed.")])
      .own("And?", 2).reply("More.", 2).tasksEnded(tasks, 3, "m4", [said(1, "All ended.")]).own("Later?", 4).reminded(5, 5, "Look **again**.", [said(1, "I looked.")])
      .reminded(6, 6, "Look once more.", [], "it was cancelled").woken(["Bob", "Ann"], 7, ["A note."], { wakeChatId: "c9" }).own("Then?", 8).woken([], 9, [], { wakeEnd: "lost" });

    await expectSameAsync();
  });

  it("says that a message is urgent and which one steered a reply, also from another chat", async () => {
    feed = readsPages().own("Go.", 0).replyWith([OrderedSteps.said(0, "Before.", 1), OrderedSteps.said(1, "After.", 5)], 1).urgent("Bob", "Stop **now**.", 3, "m1").own("Then?", 6);

    await expectSameAsync();
  });

  it("says a compacted session that has no summary, and a step's text that can't be read", async () => {
    feed = readsPages().noted("sessionCompacted", "Noted.", 0, { teammateId: "lead", teammateName: "Lead", throughSequence: 0, throughAt: SampleData.timestamp, summary: null,
      newSession: true, compaction: true, summaryAskedAt: null }).own("Go.", 1).replyWith([...LineSteps.all, said(6)], 2);

    await expectSameAsync();
  });

  it("says a running reply's step and the reply that waits after it", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).put(1, "m0", OrderedSteps.runs(0, "Check the list", 1), MessageStatus.Running, 1).own("And then?", 2).put(3, "m2", [], MessageStatus.Pending, 3);

    await expectSameAsync();
  });

  it("says the words of a line that works, and its running step once it is open", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).from("Bob", "Hello.", 1).put(2, "m1", OrderedSteps.runs(0, "Check the list", 1), MessageStatus.Running, 1);

    await expectSameAsync();
  });

  it("says what a teammate in another chat waits for or was allowed, without the buttons that answer it", async () => {
    const requests = new AnsweredRequests();
    feed = requests.feed;
    requests.from("Ann", "Hello.", 1).asks("Ann", 2, AnsweredRequests.command("ann-1", "npm test", 2), AnsweredRequests.question("ann-2", "Which trail?", 2))
      .asks("Bob", 3, AnsweredRequests.allowed("bob-1", "npm ci", 3), AnsweredRequests.denied("bob-2", "npm publish", 3)).from("Cleo", "Hi.", 4)
      .asks("Cleo", 5, AnsweredRequests.allowed("cleo-1", "npm run lint", 5));

    await expectSameAsync("nol-teamrun-waiting-line [nol-button]");
  });

  it.each([true, false])("says the requests answered while a reply ran, at their places between its texts, with only the last text shown: %s", async lastOnly => {
    const requests = new AnsweredRequests();
    feed = requests.feed.set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0)
      .put(1, "m0", [OrderedSteps.said(0, "Before.", 2), OrderedSteps.said(1, "Between.", 5), OrderedSteps.said(2, "After.", 8)], MessageStatus.Completed, 1, "Lead", 9);
    requests.asks("Bob", 3, AnsweredRequests.allowed("bob-1", "npm ci", 3)).asks("Eve", 6, AnsweredRequests.denied("eve-1", "npm publish", 6));
    feed.own("Then?", 10);

    await expectSameAsync();
    expect([...(await copyOfAsync(1)).matchAll(/Before\.|npmci|Between\.|npmpublish|After\./gu)].map(t => t[0])).toEqual(["Before.", "npmci", "Between.", "npmpublish", "After."]);
  });

  it.each([true, false])("says the notes that stand below a reply, with only the last text shown: %s", async lastOnly => {
    const requests = new AnsweredRequests();
    feed = requests.feed.set(Resources.showLastTextOnlySetting, lastOnly).own("Go.", 0).reply("It **runs**.", 1);
    requests.asks("Ann", 2, AnsweredRequests.command("ann-1", "npm test", 2), AnsweredRequests.question("ann-2", "Which trail?", 2))
      .asks("Bob", 3, AnsweredRequests.allowed("bob-1", "npm ci", 3), AnsweredRequests.denied("bob-2", "npm publish", 3));
    feed.noted("later", "A note of a later version.", 4, {}).own("Then?", 5);

    await expectSameAsync("nol-teamrun-waiting-line [nol-button]");
  });

  it.each([true, false])("says who else worked on a line of messages and what waits there, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Check the notes.", 1).reply("The links work.", 1, "Ada").taskWake(".", 2, "m1").taskWake(".", 2, "m1")
      .reply("Done.", 3, "Ada").own("Then?", 4).reply("The pictures work.", 4, "Ada").from("Bob", "They're new.", 5).replyWith(LineSteps.timed(LineSteps.ran, 5), 5).lasted(40)
      .reply("Done.", 6, "Ada").own("Go on.", 7).from("Ann", "First.", 8).put(14, "m13", [], MessageStatus.Pending, 8);

    await expectSameAsync(".work-waiting");
  });

  it("says a line that only works and the files its reply edited", async () => {
    feed = readsPages().set(Resources.showLastTextOnlySetting, true).own("Go.", 0).replyWith([changed(1), said(1)], 1).taskWake("Fixed.", 2, "m1", [changed(3)]);

    await expectSameAsync(".wrap");
  });

  it.each([true, false])("says whose work a line holds and the files it edited, with only the last text shown: %s", async lastOnly => {
    feed = readsPages().set(Resources.showLastTextOnlySetting, lastOnly).set(Resources.emptyRepliesSetting, ["."]).own("Check the notes.", 1).reply("The links work.", 1, "Ada")
      .taskWake(".", 2, "m1", [changed(1)]).lasted(40).reply("Done.", 3, "Ada").own("Then?", 4);

    await expectSameAsync(".wrap");
  });

  it("says an empty reply that shows beside its opened message", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).thought(".", 3);

    await expectSameAsync();
    expect(feed.messageIds()).toEqual(["m1"]);
  });

  it("says the messages that wait on an opened line and that they wait", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Build it.", 0).put(1, "m0", OrderedSteps.runs(0, "Check the list", 1), MessageStatus.Running, 1)
      .from("Mira", "The patch is ready.", 2).put(3, "m2", [], MessageStatus.Pending, 2).from("Bob", "The map is new.", 3).put(5, "m4", [], MessageStatus.Pending, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-waiting, .line-waiting").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    await feed.clickAsync(":is(.work-waiting, .line-waiting)");
    await Wait.until(() => expect(feed.all(".work-waits").length).toBeGreaterThan(0));
    await feed.view.settleAsync();
    const copies = new CopiedRows(feed.view.fixture().debugElement);

    expect(await copies.undrawnAsync()).toEqual(copies.drawn(".work-waiting, .line-waiting, .work-remove, .work-steer"));
  });

  it("says another chat's reply that failed, with its text and without one, each on a line of its own", async () => {
    const failure = (text: string | null): OtherChatsFeed => feed.woken(["Ada"], feed.count(), ["The **reply** failed."], { wakeReplies: [{ name: "Ada", status: MessageStatus.Failed, text }] });
    feed = new OtherChatsFeed().own("Go.", 0).reply("Asked.", 0);
    failure("Two checks failed.");
    failure(null).own("Then?", 5);

    await expectSameAsync();
  });

  it("says a note of a later version that stands below a reply", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).reply("It **runs**.", 1).noted("later", "A note of a later version.", 1, {}).own("Then?", 5);

    await expectSameAsync();
  });

  it("says a reply that two messages steered, one of them urgent from this chat, and the pictures a person sent", async () => {
    feed = readsPages().ownWith("Go.", 0, [new MessageAttachment("trail.png", "image/png", 4, "D:\\repo\\trail.png")])
      .replyWith([OrderedSteps.said(0, "Before.", 1), OrderedSteps.said(1, "Between.", 4), OrderedSteps.said(2, "After.", 7)], 1)
      .steer("Look here.", 3, "m1").urgent("Bob", "Stop **now**.", 6, "m1", "c1").own("Then?", 8);

    await expectSameAsync();
  });

  it("gives the name of a cut picture that stands above the message that steered its reply", async () => {
    const cut = generated(null, picture.slice(0, 40), [new ContentClip(ContentClip.pathOf(["payload", "imageData"]), picture.length)]);
    feed = readsPages().own("Go.", 0).replyWith([OrderedSteps.said(0, "Before.", 1), new MessageDetail(cut.sequence, cut.kind, cut.text, cut.payload, OtherChatsFeed.at(1), null, cut.clips),
      OrderedSteps.said(2, "After.", 7)], 1).steer("Look here.", 3, "m1").own("Then?", 8);
    await feed.openAsync();
    await feed.view.settleAsync();

    expect(await copyOfAsync(1)).toContain(`Before.${Resources.generatedImageName.replaceAll(" ", String.empty)}`);
  });

  it.each([true, false])("says a running reply's steps while its live step has no line of its own, with only the last text shown: %s", async lastOnly => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).set(Resources.showLiveStepSetting, false).own("Go.", 0)
      .put(1, "m0", [...OrderedSteps.ran(0, "Check the list", 1), ...OrderedSteps.runs(2, "Open the page", 2)], MessageStatus.Running, 1).own("And then?", 2)
      .put(3, "m2", OrderedSteps.runs(0, "Try the links", 3), MessageStatus.Running, 3);

    await expectSameAsync();
  });

  it("says a request of another chat with a name of its own, and of one that is gone", async () => {
    const requests = new AnsweredRequests("900px", ["Bob"]);
    feed = requests.feed;
    requests.from("Ann", "Hello.", 1).asks("Bob", 2, AnsweredRequests.allowed("bob-1", "npm ci", 2)).from("Cleo", "Hi.", 3);
    requests.asks("Eve", 4, AnsweredRequests.allowed("eve-1", "npm test", 4)).asks("Dan", 5, AnsweredRequests.refused("dan-1", "npm publish", 5, ApprovalRefusal.Expired));

    await expectSameAsync("nol-teamrun-waiting-line [nol-button]");
  });

  it("says what a reply asks the person", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).put(1, "m0", [said(0)], MessageStatus.AwaitingApproval, 1);
    const options = [new ApprovalOption("once", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once), new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
    const asked = [new Approval("a1", "m1", ApprovalKind.Command, "commandExecution", "npm publish", { command: "npm publish" }, options, ApprovalStatus.Pending, null, SampleData.timestamp, null),
      new Approval("a2", "m1", ApprovalKind.Question, "AskUserQuestion", "Which trail?", null, options, ApprovalStatus.Pending, null, SampleData.timestamp, null,
        [new ApprovalQuestion("trail", "Trail", "Which **trail**?", [], false, true, false)])];
    feed.context.answer(MethodName.ApprovalList, () => asked.map(t => t.toJson()));
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-teamrun-reply-approvals").length).toBeGreaterThan(0));

    expect(await copyOfAsync(1)).toContain("npmpublishWhichtrail?Icheckedit.");
  });

  const openAllAsync = async (): Promise<void> => {
    for (const toggle of toggles) {
      feed.all(`${toggle}[aria-expanded=false]`).forEach(t => t.click());
      await feed.view.settleAsync();
    }
  };
  const missingAsync = async (): Promise<readonly string[]> =>
    (await new CopiedRows(feed.view.fixture().debugElement).undrawnAsync()).filter(t => t.text === "missing").map(t => t.row);
  const rowsWith = (part: string): readonly string[] =>
    feed.all(".nol-virtual-list-slot").filter(t => !Object.isNull(t.querySelector(part))).map(t => Required.of(t.dataset["nolRow"]));
  const steps = LineSteps.timed(LineSteps.longRan, 1);
  const reply = "nol-teamrun-history-message";
  const line = "nol-teamrun-work-line";
  const joined = (): OtherChatsFeed => readsPages().from("Bob", "Hello.", 1);
  const fileChange = new FileChangeSummary("D:\\repo\\file0.ts", "update", 1, 1, true);
  const severalTasks = ["All passed.", LineSteps.long].map((text, index) =>
    ({ kind: ProtocolResources.wakeSubAgentTask, name: `Agent ${index}`, ending: null, text }));
  const cutCases: readonly CutPartCase[] = [
    new CutPartCase("the output of a reply's step", reply, () => readsPages().own("Go.", 0).replyWith([...steps, said(3)], 1).cut(2, "text")),
    new CutPartCase("a reply's thought", reply, () => readsPages().own("Go.", 0).replyWith([...steps, said(3)], 1).cut(0, "text")),
    new CutPartCase("a text among a reply's steps", reply, () => readsPages().set(Resources.showLastTextOnlySetting, true).own("Go.", 0).replyWith([...OrderedSteps.worked], 1).cut(2, "text")),
    new CutPartCase("a message a reply sent", reply, () => readsPages().own("Go.", 0).replyWith([...LineSteps.longSent, said(2)], 1).cut(0, "payload", "servedInput", "text"), true),
    new CutPartCase("a file's change in a reply", reply, () => readsPages().own("Go.", 0).shortened([changed(1), said(1)], 1, [fileChange]).cut(0, "payload", "changes", 0, "diff").own("Then?", 5)),
    new CutPartCase("what another chat answered", line, () => readsPages().own("Go.", 0).reply("Asked.", 0).woken(["Ada"], 1, [], { wakeReplies: [{ name: "Ada", status: MessageStatus.Completed, text: LineSteps.long }] }).cut(0, "payload", "wakeReplies", 0, "text").own("Then?", 5), true),
    new CutPartCase("what woke a reply", reply, () => readsPages().own("Go.", 0).reply("Asked.", 0)
      .taskWake("Read.", 2, "m1").cut(0, "payload", "wakeTask", "text").own("Then?", 5), true),
    new CutPartCase("what one of several sub-agents that woke a reply brought", reply, () => readsPages().own("Go.", 0).reply("Asked.", 0)
      .tasksEnded(severalTasks, 2, "m1", [said(1)]).cut(0, "payload", "wakeTasks", 1, "text").own("Then?", 5), true),
    new CutPartCase("what a sub-agent brought on a row of its own", "nol-teamrun-wake-line", () => readsPages().own("Go.", 0)
      .woken([], 2, ["The reply was stopped."], { wakeTask: { kind: ProtocolResources.wakeSubAgentTask, name: "Explore", ending: null, text: LineSteps.long } })
      .cut(0, "payload", "wakeTask", "text").own("Then?", 5), true),
    new CutPartCase("another chat's message on a line", line, () => readsPages().own("Go.", 0).from("Bob", LineSteps.long, 1).cut(0, "text").own("Then?", 5), true),
    new CutPartCase("a thought on a line", line, () => joined().replyWith(steps, 1).cut(0, "text").own("Then?", 5), true),
    new CutPartCase("a step's output on a line", line, () => joined().replyWith(steps, 1).cut(2, "text").own("Then?", 5)),
    new CutPartCase("a message sent on a line", line, () => joined().replyWith(LineSteps.longSent, 1).cut(0, "payload", "servedInput", "text").own("Then?", 5), true),
    new CutPartCase("a file's change on a line", line, () => joined().shortened([changed(1)], 1, [fileChange]).cut(0, "payload", "changes", 0, "diff").own("Then?", 5), true),
    new CutPartCase("a thought alone on a line", line, () => joined().replyWith(steps.slice(0, 1), 1).cut(0, "text").own("Then?", 5), true),
    new CutPartCase("a text among the steps of a reply on a line", line, () => joined().awaits("m1").put(1, "m0", [said(0, LineSteps.long), said(1)], MessageStatus.Completed, 1).cut(0, "text").own("Then?", 5), true),
    new CutPartCase("what a sub-agent that woke a reply on a line brought", line, () => joined().taskEnded("agent", 2, "m0", []).cut(0, "payload", "wakeTask", "text").own("Then?", 5), true),
    new CutPartCase("what a command that woke a reply on a line wrote", line, () => joined().taskEnded("command", 2, "m0", []).cut(0, "payload", "wakeTask", "text").own("Then?", 5), true)
  ];
  it.each(cutCases)("gives nothing while $name is opened and held only in part, and the row's words while it is closed", async ({ part, fill }) => {
    feed = fill();
    await feed.openAsync();
    await feed.view.settleAsync();
    const closed = await missingAsync();
    await openAllAsync();
    const opened = await missingAsync();

    expect(closed).toEqual([]);
    expect(opened).toHaveLength(1);
    expect(rowsWith(part)).toEqual(expect.arrayContaining([...opened]));
  });

  const last = "The last words.";
  const opened = ":is(.work-body, .wake-replies, .call-body)";
  const answersRest = (): FakeWindowPartContext => feed.context.answer(MethodName.MessageContentRead, t => {
    const rest = MessageContentReadParams.fromJson(t).path.includes("diff") ? `@@ -1 +1 @@\n-Old\n+${last}\n` : `${LineSteps.long} ${last}`;
    return new ContentRange(rest, rest.length, true).toJson();
  });
  const expectWholeAsync = async (): Promise<void> => {
    await Wait.until(() => expect(feed.all(opened).map(t => t.textContent).join("\n")).toContain(last), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const copies = (await new CopiedRows(feed.view.fixture().debugElement).undrawnAsync()).map(t => t.text);
    expect(copies).not.toContain("missing");
    expect(copies.join("\n")).toContain(last.replaceAll(" ", String.empty));
  };
  it.each(cutCases.filter(t => t.part === line || t.hasNote))("shows and gives all of $name once it is opened and its rest has loaded", async ({ fill }) => {
    feed = fill();
    answersRest();
    await feed.openAsync();
    await openAllAsync();

    await expectWholeAsync();
    expect(feed.all(".clipped-note")).toEqual([]);
  });

  it.each(cutCases.filter(t => t.hasNote))("says that the rest of $name couldn't be loaded, and shows and gives all of it after Retry", async ({ fill }) => {
    feed = fill();
    feed.context.fail(MethodName.MessageContentRead, "The runtime is busy.");
    await feed.openAsync();
    await openAllAsync();
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    const refused = await missingAsync();
    answersRest();
    await feed.clickAsync(".clipped-retry");

    expect(refused).toHaveLength(1);
    await expectWholeAsync();
    expect(feed.all(".clipped-note")).toEqual([]);
  });

  it("gives the closed rows of a wake whose rest couldn't be loaded, and says how much of a task's words it shows once that is opened", async () => {
    feed = readsPages().own("Go.", 0).reply("Asked.", 0).tasksEnded(severalTasks, 2, "m1", [said(1)]).cut(0, "payload", "wakeTasks", 1, "text").own("Then?", 5);
    feed.context.fail(MethodName.MessageContentRead, "The runtime is busy.");
    await feed.openAsync();
    await feed.clickAsync(".wake-toggle");
    await Wait.until(() => expect(feed.context.count(MethodName.MessageContentRead)).toBe(1));
    await feed.view.settleAsync();
    const listed = [await missingAsync(), feed.all(".wake-replies .clipped-note").length];
    feed.all(".wake-task-row").at(-1)?.click();
    await Wait.until(() => expect(feed.all(".wake-replies .clipped-retry")).toHaveLength(1));

    expect(listed).toEqual([[], 0]);
    expect(feed.shownTexts(".wake-replies .clipped-note .nol-teamrun-note-line-text")).toEqual([Resources.formatOutputShown(LineSteps.long.length, 300_000)]);
    expect(await missingAsync()).toHaveLength(1);
  });

  it("says under a file opened on a line that its reply's earlier steps couldn't be read, and shows and gives its change after Retry", async () => {
    feed = joined().shortened([changed(1)], 1, [fileChange]).leaveOutSteps().own("Then?", 5);
    feed.context.fail(MethodName.MessageDetailsPage, "The runtime is busy.");
    await feed.openAsync();
    await openAllAsync();
    await Wait.until(() => expect(feed.all(".work-body .clipped-retry")).toHaveLength(1));
    const note = feed.shownTexts(".work-body .clipped-note .nol-teamrun-note-line-text");
    const refused = await missingAsync();
    const read = new DeferredResponse();
    feed.context.answer(MethodName.MessageDetailsPage, () => read.promise);
    await feed.clickAsync(".work-body .clipped-retry");
    const reading = feed.shownTexts(".work-body .clipped-note");
    read.resolve(null);
    await Wait.until(() => expect(feed.all(".work-body .clipped-note")).toEqual([]));
    await feed.view.settleAsync();

    expect([note, refused.length, reading]).toEqual([[Resources.clippedDiffsNote], 1, [Resources.loadingRestLabel]]);
    expect(feed.all(".work-body .diff > div").map(t => t.textContent)).toEqual(["@@ -1 +1 @@", "-Old", "+New"]);
    expect(await missingAsync()).toEqual([]);
  });

  it("counts the words it shows, not another cut part of the same step", async () => {
    const [, answer] = LineSteps.longSent;
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", title: "Ask Dan", text: LineSteps.long });
    const clips = ["title", "text"].map(t => new ContentClip(ContentClip.pathOf(["payload", "servedInput", t]), 300_000));
    const sent = new MessageDetail(call.sequence, call.kind, call.text, call.payload, call.createdAt, null, clips);
    feed = joined().replyWith([sent, Required.of(answer)], 1).own("Then?", 5);
    feed.context.fail(MethodName.MessageContentRead, "The runtime is busy.");
    await feed.openAsync();
    await openAllAsync();
    await Wait.until(() => expect(feed.all(".work-body .clipped-retry")).toHaveLength(1));

    expect(feed.shownTexts(".work-body .clipped-note .nol-teamrun-note-line-text")).toEqual([Resources.formatOutputShown(LineSteps.long.length, 300_000)]);
  });

  it("gives nothing for a reply whose earlier steps can't be read", async () => {
    feed = readsPages().own("Go.", 0).replyWith([...steps, said(3)], 1).leaveOutSteps().own("Then?", 5);
    await feed.openAsync();
    await openAllAsync();

    expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(0);
    expect(await missingAsync()).toHaveLength(1);
  });

  it("gives an opened entry's words beside a long step of the same reply that nobody opened, and nothing once that step is opened too", async () => {
    feed = readsPages().own("Go.", 0).from("Bob", "Hello.", 1).replyWith(steps, 1).cut(2, "text").own("Then?", 5);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    feed.all("button.work-row[aria-expanded=false]").forEach(t => t.click());
    await Wait.until(() => expect(feed.all(".work-body button[aria-expanded]").map(t => t.className)).toEqual(["call-row", "call-row"]));
    const [thought, step] = feed.all(".call-row");
    Required.of(thought).click();
    await feed.view.settleAsync();
    const beside = await copyOfAsync(1);
    Required.of(step).click();
    await feed.view.settleAsync();

    expect(beside).toContain(LineSteps.long.replaceAll(" ", String.empty));
    expect(await missingAsync()).toHaveLength(1);
  });

  it("gives the exact text and Markdown of a reply with an edited file and of an opened line, with their spaces and line breaks", async () => {
    feed = readsPages().own("Run **this**:\n\n- first\n- second", 0).replyWith([changed(1), said(1, "It **runs** now.\n\nSee `npm test`.")], 1).own("Next.", 2)
      .from("Bob", "Hello **there**.\n\nBye.", 3).replyWith(LineSteps.timed(LineSteps.ran, 3), 3).own("Then?", 5);
    await feed.openAsync();
    await openAllAsync();
    const copies = new CopiedRows(feed.view.fixture().debugElement);
    const rows = await Promise.all([0, 1, 3].map(t => copies.copyOfAsync(t)));

    expect(rows.map(t => t?.text)).toEqual([
      "Run this:\n\nfirst\nsecond\n12:00 PM",
      "Lead\n· Worked for 1s\n12:01 PM\nEdited files\nIt runs now.\n\nSee npm test.\nEdited 1 file +1 -1\nfile0.ts Edited +1 -1\n@@ -1 +1 @@\n-Old\n+New",
      "1 message from Bob · worked for 1s\n· 12:03 PM\n12:03 PM\nFrom Bob\nHello there.\n\nBye.\nRan 1 command, thought once\nI'll compare each link with the release files.\nRan a command\nInput\n> npm test\nOutput\n3 passed"
    ]);
    expect(rows.map(t => t?.markdown)).toEqual([
      "Run **this**:\n\n- first\n- second\n\n12:00 PM",
      "Lead\n· Worked for 1s\n12:01 PM\nEdited files\n\nIt **runs** now.\n\nSee `npm test`.\n\nEdited 1 file +1 -1\nfile0.ts Edited +1 -1\n\n@@ -1 +1 @@\n-Old\n+New",
      "1 message from Bob · worked for 1s\n· 12:03 PM\n12:03 PM\nFrom Bob\n\nHello **there**.\n\nBye.\n\nRan 1 command, thought once\nI'll compare each link with the release files.\nRan a command\nInput\n\n> npm test\n\nOutput\n\n3 passed"
    ]);
  });

  it("gives a cut picture's name, and nothing for a message whose words are cut", async () => {
    feed = readsPages().own("Go.", 0).replyWith([said(0), generated(null, picture.slice(0, 40), [new ContentClip(ContentClip.pathOf(["payload", "imageData"]), picture.length)])], 1)
      .own("And?", 2).replyWith([new MessageDetail(0, DetailKind.Text, "Shortened.", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 300_000)])], 3);
    await feed.openAsync();
    await feed.view.settleAsync();

    expect([await copyOfAsync(1), await copyOfAsync(3)]).toEqual([`Lead12:01PMIcheckedit.${Resources.generatedImageName.replaceAll(" ", String.empty)}`, "missing"]);
  });
});
