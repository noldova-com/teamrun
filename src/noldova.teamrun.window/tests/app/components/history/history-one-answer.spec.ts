/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import {
  Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, DetailKind, MessageAttachment, MessageDetail, MessageStatus, MethodName, QuestionOption, ReplyPlan
} from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import { MessageFocus } from "../../../../src/app/models/message-focus";
import { Resources } from "../../../../src/resources";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SamplePages } from "../../../fixtures/sample-pages.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("HistoryComponent with Show only a reply's last text on and several replies under one name", () => {
  const at = OtherChatsFeed.at(0);
  const command = (sequence: number, title: string = "Run the tests"): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `${title}${sequence}`, title }, at);
  const text = (sequence: number, words: string): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, at);
  const woken = (name: string, kind: string = "command"): MessageDetail => new MessageDetail(0, DetailKind.Note, "Woken when a task ended.",
    { source: "wakeReceived", wakeTask: { kind, name, ending: "exited with code 0", text: "Passed." } }, at);
  const thought = new MessageDetail(1, DetailKind.Reasoning, "The links are fine.", null, at);
  const plan = new MessageDetail(1, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Compare the trails first.", false, false).toJson(), at);
  const image = new MessageDetail(1, DetailKind.Note, "Generated image (completed): trail-map.png", { itemType: "imageGeneration", status: "completed",
    savedPath: "trail-map.png", revisedPrompt: "A trail map", failure: null, imageData: null, mediaType: "image/png", storedPath: "images/m-0.png" }, at);
  const unsent = [SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "Please check it, Ada." }, at),
    new MessageDetail(2, DetailKind.Note, "The chat doesn't exist.", { toolUseId: "tu-1", isError: true }, at)] as const;
  const error = new MessageDetail(1, DetailKind.Error, "One file couldn't be read.", null, at);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
    feed.view.element().style.height = "1400px";
  });

  afterEach(() => feed.release());

  const asked = (): OtherChatsFeed => feed.own("Check the release.", 0)
    .put(1, "m0", [command(0), text(1, "The checks run.")], MessageStatus.Completed, 0);
  const checked = (sequence: number, words: string, status: MessageStatus = MessageStatus.Completed, kind: string = "command"): OtherChatsFeed =>
    feed.put(sequence, "m1", [woken(kind === "reminder" ? at : `Check ${sequence}`, kind), command(1), text(2, words)], status, sequence - 1);
  const shown = (): readonly string[] => feed.all("nol-teamrun-history-message .nol-markdown-paragraph, .reply-error-text, .reply-stopped")
    .filter(t => t.getBoundingClientRect().height > 0).map(t => t.textContent.trim());
  const bright = (): readonly string[] => feed.all("nol-teamrun-history-message .nol-markdown-paragraph, .reply-error-text, .reply-stopped")
    .filter(t => t.getBoundingClientRect().height > 0 && Object.isNull(t.closest(".nol-message-interim"))).map(t => t.textContent.trim());
  const named = (): readonly string[] => feed.all(".name-work").filter(t => t.getBoundingClientRect().height > 0)
    .map(t => Required.of(t.querySelector(".name-text")).textContent.trim());
  const toggles = (): HTMLElement[] => feed.all(".name-work .activity-toggle").filter(t => t.getBoundingClientRect().height > 0);
  const openAsync = async (index: number = 0): Promise<void> => {
    Required.of(toggles()[index]).click();
    await feed.view.settleAsync();
  };
  const textPart = (words: string): WatchedPart =>
    new WatchedPart(words, () => feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === words));

  it("leaves the last text of every reply, those woken by ended commands, sub-agents and other chats included, and counts what woke them on the name row", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    checked(4, "The review is clean.", MessageStatus.Completed, "subAgent");
    await feed.from("Ada", "The licence is in.", 4).replyWith([command(0), text(1, "Ada added the licence.")], 4)
      .from("Bob", "Nothing is left.", 5).reply("The release is ready.", 5).openAsync();

    const every = ["Check the release.", "The checks run.", "The links work.", "The tests pass.", "The review is clean.", "Ada added the licence.",
      "The release is ready."];
    expect(shown()).toEqual(every);
    expect(named()).toEqual(["Worked for 6s · 2 messages from Ada, Bob · 2 tasks finished · 1 sub-agent"]);
    const header = Required.of(feed.all(".name-work")[0]);
    const time = Required.of(header.closest(".nol-message-header")?.querySelector(".nol-message-time"));
    const first = Required.of(header.querySelector(".name-text")).getBoundingClientRect().left - time.getBoundingClientRect().right;
    const separators = header.querySelectorAll(".name-text > span");
    expect(separators).toHaveLength(3);
    for (const separator of separators) {
      expect(separator.textContent).toBe(Resources.workSeparator);
      expect(separator.getBoundingClientRect().width).toBeCloseTo(first, 1);
    }
    expect(feed.all("nol-teamrun-work-line .work-open").filter(t => t.getBoundingClientRect().height > 0)).toEqual([]);

    await openAsync();
    expect(shown()).toEqual(every);
    expect(feed.all("nol-teamrun-work-line .work-open").filter(t => t.getBoundingClientRect().height > 0)).toHaveLength(2);
  });

  it("counts both kinds of task together and shows each above its answer when opened", async () => {
    asked();
    checked(2, "The links work.");
    const wake = new MessageDetail(0, DetailKind.Note, "Started when the build ended.", { source: "wake", taskId: "t1", command: "npm run build", description: "Build" }, at);
    await feed.put(3, "m1", [wake, text(1, "The build passed.")], MessageStatus.Completed, 2).openAsync();

    expect(named()).toEqual(["Worked for 3s · 2 tasks finished"]);
    expect(feed.shownTexts(".wake-line")).toEqual([]);
    await openAsync();
    expect(feed.shownTexts(".wake-toggle, .wake-label")).toEqual(["Background task \"Check 2\"", "Background task \"Build\" · Finished"]);
    const label = Required.of(feed.all("[data-message-id=m3] .wake-label")[0]);
    const answer = Required.of(feed.all("[data-message-id=m3] .nol-markdown-paragraph")[0]);
    expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(answer.getBoundingClientRect().top);
  });

  it("keeps a provider sub-agent separate from a provider task in the count and opened reply", async () => {
    asked();
    const task = new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake", taskId: "t1", command: "Build" }, at);
    const agent = new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake", taskId: "t2", command: "Search", kind: "subAgent" }, at);
    await feed.put(2, "m1", [task, text(1, "Built.")], MessageStatus.Completed, 1)
      .put(3, "m1", [agent, text(1, "Found it.")], MessageStatus.Completed, 2).openAsync();

    expect(named()).toEqual(["Worked for 3s · 1 task finished · 1 sub-agent"]);
    await openAsync();
    expect(feed.shownTexts(".wake-label")).toEqual(["Background task \"Build\" · Finished", "Sub-agent \"Search\" · Finished"]);
  });

  it("counts each task that came in one turn on the name row, and the failed ones after them", async () => {
    asked();
    const tasks = [{ kind: "command", name: "Run the tests" }, { kind: "command", name: "Build", ending: "exited with code 1" }, { kind: "subAgent", name: "Search" }]
      .map(t => ({ ending: "ended as completed", ...t, text: "It ended." }));
    await feed.put(2, "m1", [new MessageDetail(0, DetailKind.Note, "Woken when 3 ended.", { source: "wakeReceived", wakeTasks: tasks }, at),
      text(1, "The build needs a fix.")], MessageStatus.Completed, 2).openAsync();

    expect(named().join()).toContain("2 tasks finished · 1 sub-agent · 1 failed");
  });

  it("counts the reminders that started replies apart from the commands", async () => {
    asked();
    checked(2, "The runs passed.", MessageStatus.Completed, "reminder");
    await checked(3, "The tests pass.").openAsync();

    expect(named().join()).toContain("1 task finished · 1 reminder");
  });

  it("counts a message that reached no one apart from the commands", async () => {
    asked();
    checked(2, "Sent it to her.", MessageStatus.Completed, "unreached");
    await checked(3, "The tests pass.").openAsync();

    expect(named().join()).toContain("1 task finished · 1 undelivered message");
  });

  it("starts a new name row at the person's next message, and keeps every reply's last text under both", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    await feed.own("And the docs?", 3).put(5, "m4", [command(0), text(1, "The docs build.")], MessageStatus.Completed, 4)
      .put(6, "m5", [woken("Check the docs' links"), text(1, "Their links work too.")], MessageStatus.Completed, 5).openAsync();

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "The tests pass.", "And the docs?", "The docs build.",
      "Their links work too."]);
    expect(named()).toEqual(["Worked for 3s · 2 tasks finished", "Worked for 2s · 1 task finished"]);
  });

  const page = SamplePages.page("p1", "Trail map");
  const shownPage = [SendSteps.call(1, "teamrun_show_page", { path: "trail-map.html" }, at),
    new MessageDetail(2, DetailKind.Note, JSON.stringify(page.toJson()), { toolUseId: "tu-1", isError: false }, at)];
  const asking = (id: string, kind: ApprovalKind): Approval => new Approval("ap1", id, kind, "ask", "Which trail?", null, SampleData.approval.options,
    ApprovalStatus.Pending, null, at, null, kind !== ApprovalKind.Question ? []
      : [new ApprovalQuestion("trail", "Trail", "Which trail?", [new QuestionOption("Lake", "The short one")], false, false, false)]);
  const waiting = "[data-nol-teamrun-approval] button";
  const protectedParts = [
    { name: "a question that waits", details: [command(1)], part: waiting, asks: ApprovalKind.Question, answered: false, files: [] },
    { name: "a permission that waits", details: [command(1)], part: waiting, asks: ApprovalKind.Command, answered: false, files: [] },
    { name: "an answered question or permission", details: [text(1, "May I?")], part: ".nol-markdown-paragraph", asks: null, answered: true, files: [] },
    { name: "a plan", details: [plan], part: "nol-teamrun-plan-card", asks: null, answered: false, files: [] },
    { name: "an image", details: [image], part: "nol-teamrun-image-preview", asks: null, answered: false, files: [] },
    { name: "a page", details: shownPage, part: "nol-teamrun-page-card .title", asks: null, answered: false, files: [] },
    { name: "an attachment", details: [command(1)], part: ".attached-files > *", asks: null, answered: false,
      files: [new MessageAttachment("notes.txt", "text/plain", 2048, "D:/data/attachments/notes.txt")] },
    { name: "a message that wasn't sent", details: unsent, part: ".reply-error-text", asks: null, answered: false, files: [] },
    { name: "an error", details: [error], part: ".reply-error-text", asks: null, answered: false, files: [] }
  ];
  const places = [["first", 2], ["middle", 3], ["last", 4]] as const;

  it.each(protectedParts.flatMap(t => places.map(([place, sequence]) => ({ ...t, place, sequence }))))(
    "keeps $name in view as the $place of the later replies", async ({ details, part, asks, answered, files, sequence }) => {
      asked();
      [2, 3, 4].forEach(t => checked(t, `Check ${t} passed.`));
      const status = Object.isNull(asks) ? MessageStatus.Completed : MessageStatus.AwaitingApproval;
      feed.put(sequence, "m1", [woken(`Check ${sequence}`), ...details], status, sequence - 1).attach(sequence, files);
      feed.context.answerModule(SamplePages.list, () => [page.toJson()])
        .answer(MethodName.ApprovalList, () => Object.isNull(asks) ? [] : [asking(`m${sequence}`, asks).toJson()]);
      if (answered)
        feed.askedBefore(`m${sequence}`);
      await feed.openAsync();
      const rows = (): (string | undefined)[] => feed.all("nol-teamrun-history-message").filter(t => t.getBoundingClientRect().height > 1)
        .map(t => t.dataset["messageId"]);
      const drawn = (): HTMLElement[] => feed.all(`nol-teamrun-history-message[data-message-id=m${sequence}] :is(${part})`)
        .filter(t => t.getBoundingClientRect().height > 0);
      const steps = (): number => feed.all(".wake-toggle, .wake-label, .activity-step").filter(t => t.getBoundingClientRect().height > 0).length;
      await Wait.until(() => expect(drawn().length).toBeGreaterThan(0));

      expect(toggles().map(t => t.getAttribute("aria-expanded"))).not.toContain("true");
      expect(rows()).toEqual(["m0", "m1", "m2", "m3", "m4"]);
      const closed = [shown(), steps()];
      await openAsync();
      expect(steps()).toBeGreaterThan(Number(closed[1]));
      expect(bright()).toEqual(closed[0]);
    });

  it("skips a last text that counts as empty, and shows the one before it", async () => {
    asked();
    checked(2, "The links work.");
    await checked(3, ".").openAsync();

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work."]);
  });

  it("keeps the last text of a stopped reply to a background command, as of a stopped one to the person", async () => {
    feed.own("Check the release.", 0).put(1, "m0", [command(0), text(1, "I start with the tests.")], MessageStatus.Cancelled, 0);
    checked(2, "The links are half read.", MessageStatus.Cancelled);
    await checked(3, "The tests pass.").openAsync();

    expect(shown()).toEqual(["Check the release.", "I start with the tests.", "The links are half read.", "The tests pass."]);
  });

  it("folds the first reply under a name too, with the title of the step it stopped at, and keeps its files on the card", async () => {
    await feed.own("Check the release.", 0)
      .put(1, "gone", [JoinedFiles.edit("b.ts", "new\n", "add", 0), command(1, "Read the links")], MessageStatus.Cancelled, 1)
      .put(2, "gone", [text(0, "The links work.")], MessageStatus.Completed, 2).openAsync();
    const outcomes = feed.shownTexts("nol-teamrun-history-message p.activity-label");

    expect([shown(), named().length, outcomes]).toEqual([["Check the release.", "The links work."], 1, []]);
    expect(feed.shownTexts("nol-teamrun-edited-files").join(" ")).toContain("1 file");
  });

  it("keeps the files on the card when no reply under the name wrote a text", async () => {
    await feed.own("Check the release.", 0)
      .put(1, "gone", [JoinedFiles.edit("b.ts", "new\n", "add", 0)], MessageStatus.Completed, 1)
      .put(2, "m1", [command(0, "Read the links"), thought], MessageStatus.Completed, 2).openAsync();

    expect([shown(), named().length]).toEqual([["Check the release."], 1]);
    expect(feed.shownTexts("nol-teamrun-edited-files").join(" ")).toContain("1 file");
  });

  it("keeps the last text of a reply that answers no message like any other", async () => {
    await feed.own("Check the release.", 0).unasked("I read the links.", 1).unasked("The links work.", 2).openAsync();

    expect(shown()).toEqual(["Check the release.", "I read the links.", "The links work."]);
  });

  it("starts a name row at a failed reply, and keeps every reply's last text before and after it", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "I read the results.", MessageStatus.Failed);
    checked(4, "The tests pass.");
    await checked(5, "The docs build.").openAsync();

    expect(named()).toHaveLength(2);
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "I read the results.", "The tests pass.", "The docs build."]);
  });

  it("copies, adds up and lists the edited files of every folded reply, those in a line included", async () => {
    asked();
    feed.put(2, "m1", [woken("Fix the links"), JoinedFiles.edit("b.ts", "new\n", "add", 1), text(2, "I fixed a link.")], MessageStatus.Completed, 1);
    await feed.from("Ada", "Add the licence.", 2).replyWith([JoinedFiles.edit("c.ts", "new\n", "add", 0), text(1, ".")], 2)
      .from("Bob", "Nothing is left.", 3).reply("The release is ready.", 3).openAsync();
    const writer = TestBed.inject(ClipboardWriter);
    Required.of(feed.all(".nol-message-copy").find(t => t.closest("[data-message-id=m1]"))).click();
    await Wait.until(() => expect(writer instanceof ClipboardWriterFixture ? writer.texts : [])
      .toEqual(["The checks run.\n\nI fixed a link.\n\nThe release is ready."]));

    expect(named()[0]).toContain("Worked for 4s");
    expect(feed.shownTexts("nol-teamrun-edited-files").join(" ")).toContain("2 files");
  });

  it("shows the live step while a reply works, and adds its text under the one before it as it ends", async () => {
    asked();
    await checked(2, "The links work.").openAsync();
    await feed.putAsync(3, "m1", [woken("Check 3"), command(1)], MessageStatus.Running, 9);
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work."]);
    expect(feed.all(WorkingGroup.line).filter(t => t.getBoundingClientRect().height > 0)).toHaveLength(1);
    const answer = textPart("The checks run.");
    const shifts = await PartShifts.duringAsync(feed.view, [answer], () =>
      feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9));

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "The tests pass."]);
    expect(shifts).toEqual(["The checks run. 0 px"]);
  });

  it("keeps a working reply in its own place under the answer before it", async () => {
    await feed.own("Check the release.", 0).put(1, "gone", [text(0, "The links work.")], MessageStatus.Completed, 1)
      .put(2, "gone", [command(0, "Read the docs")], MessageStatus.Running, 2).openAsync();
    const rows = feed.all("nol-teamrun-history-message").filter(t => t.getBoundingClientRect().height > 1);

    expect(rows.map(t => t.dataset["messageId"])).toEqual(["m0", "m1", "m2"]);
    expect(Required.of(rows.at(-1)).textContent).toContain("Read the docs");
  });

  it("shows the text a reply at work has written whole at once when the setting is turned off", async () => {
    const words = Array.from({ length: 60 }, (_, t) => `Check ${t} of the release passed.`).join(" ");
    await feed.own("Check the release.", 0).put(1, "m0", [command(0), text(1, words)], MessageStatus.Running, 1).openAsync();
    const height = (): number => feed.all("[data-message-id=m1] .nol-markdown-paragraph").reduce((sum, t) => sum + t.getBoundingClientRect().height, 0);
    const heights = [height()];
    feed.set(Resources.showLastTextOnlySetting, false);
    for (let frame = 0; frame < 5; frame++) {
      await HistoryView.renderedFrameAsync();
      heights.push(height());
    }
    await Wait.until(() => expect(shown()).toContain(words));

    expect([...new Set(heights)]).toEqual([0, height()]);
  });

  it("keeps the text someone reads above the chat's end while the next reply ends", async () => {
    feed.view.element().style.height = "200px";
    asked();
    checked(2, Array.from({ length: 24 }, (_, t) => `The link ${t} works.`).join("\n\n"));
    await feed.openAsync();
    await feed.readAsync(".nol-markdown-paragraph", 5, 0);
    const read = textPart("The link 3 works.");
    const shifts = await PartShifts.duringAsync(feed.view, [read], () =>
      feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9));

    expect(shifts).toEqual(["The link 3 works. 0 px"]);
    await feed.scrollToEndAsync();
    expect(shown()).toEqual(expect.arrayContaining(["The link 3 works.", "The tests pass."]));
  });

  it("stays open when another reply joins, and closes whole", async () => {
    asked();
    await checked(2, "The links work.").openAsync();
    await openAsync();
    await feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9);

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "The tests pass."]);
    expect(feed.shownTexts(".wake-toggle")).toHaveLength(2);
    await openAsync();
    expect([shown(), feed.shownTexts(".wake-toggle")]).toEqual([["Check the release.", "The checks run.", "The links work.", "The tests pass."], []]);
  });

  it("leaves the name closed for a reply's last text that a link or Find leads to, and opens it for a message in a line", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    await feed.from("Ada", "The licence is in.", 4).reply("The release is ready.", 4).openAsync();
    await feed.showAsync(2, "links");

    expect(toggles().map(t => t.getAttribute("aria-expanded"))).toEqual(["false"]);
    expect(shown()).toContain("The links work.");
    await feed.showAsync(4, "licence");
    expect(toggles().map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  const targets = [
    { name: "the answer to the person", index: 1, step: null, text: "checks run", part: ".nol-markdown-paragraph", opens: false },
    { name: "the last answer", index: 3, step: null, text: "tests pass", part: ".nol-markdown-paragraph", opens: false },
    { name: "a folded text", index: 1, step: null, text: "read the list", part: ".nol-markdown-paragraph", opens: true },
    { name: "a step", index: 1, step: 2, text: null, part: ".call[data-step='2']", opens: true },
    { name: "a message to another chat", index: 1, step: null, text: "check it, ada", part: ".call[data-step='3']", opens: true },
    { name: "a background command's reply", index: 2, step: null, text: null, part: ".nol-markdown-paragraph", opens: false },
    { name: "the text of a background command's reply", index: 2, step: null, text: "links work", part: ".nol-markdown-paragraph", opens: false },
    { name: "a step of a background command's reply", index: 2, step: 1, text: null, part: ".call[data-step='1']", opens: true }
  ];

  it.each(targets.flatMap(t => [false, true].map(isOpen => ({ ...t, isOpen }))))(
    "shows and marks $name until the mark ends, with the name open before: $isOpen", async ({ index, step, text: words, part, opens, isOpen }) => {
      feed.own("Check the release.", 0).put(1, "m0", [command(0), text(1, "I read the list."), command(2), ...SendSteps.sent(3, "Ada", at),
        text(5, "The checks run.")], MessageStatus.Completed, 0);
      checked(2, "The links work.");
      await checked(3, "The tests pass.").openAsync();
      const names = (): (string | null)[] => toggles().map(t => t.getAttribute("aria-expanded"));
      const marked = (): (string | null | undefined)[] => feed.view.flashing().map(t => t.closest("[data-message-id]")?.getAttribute("data-message-id"));
      const drawn = (): HTMLElement[] => feed.all(`nol-teamrun-history-message[data-message-id=m${index}] :is(${part})`)
        .filter(t => t.getBoundingClientRect().height > 0 && (Object.isNull(words) || t.textContent.toLowerCase().includes(words)));
      if (isOpen)
        await openAsync();
      feed.view.store().focusMessage(new MessageFocus("c1", `m${index}`, index, false, step, words));
      await Wait.until(() => expect([marked(), drawn().length]).toEqual([[`m${index}`], 1]));
      await feed.view.settleAsync();
      const during = names();
      await feed.passAsync(Resources.flashMilliseconds);

      expect([during, names(), marked()]).toEqual([[String(isOpen || opens)], [String(isOpen || opens)], []]);
    });

  it.each([{ kind: "a task woke", details: [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, at), command(1)] },
    { kind: "answers a reply", details: [command(0)] }])("opens the name to a folded reply that $kind and that wrote no text when a link shows it", async ({ details }) => {
    asked();
    checked(2, "The links work.").put(3, "m1", details, MessageStatus.Completed, 2);
    await checked(4, "The tests pass.").openAsync();
    const before = toggles().map(t => t.getAttribute("aria-expanded"));

    feed.view.store().focusMessage(new MessageFocus("c1", "m3", 3, false, null, null));

    await Wait.until(() => expect(toggles().map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]));
    expect(before).toEqual(["false"]);
  });

  it("keeps the reading place when the setting changes", async () => {
    feed.view.element().style.height = "220px";
    asked();
    [2, 3, 4, 5, 6, 7].forEach(t => checked(t, `Check ${t} passed.`));
    await feed.own("Thanks.", 8).reply(Array.from({ length: 12 }, (_, t) => `Line ${t}.`).join("\n\n"), 9).openAsync();
    await feed.readAsync("[data-message-id=m9] .nol-markdown-paragraph", 4, 0);
    const placeOf = (): number => feed.view.insideOf(feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === "Line 4."));
    const before = placeOf();
    await feed.changeAsync(Resources.showLastTextOnlySetting, false);
    const off = placeOf();
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);

    expect([off - before, placeOf() - before].map(t => Math.round(t) || 0)).toEqual([0, 0]);
  });

  it("shortens the time in a narrow chat before it leaves the count out", async () => {
    asked();
    checked(2, "The links work.");
    await checked(3, "The tests pass.").openAsync();
    const seen = new Set<string>();
    for (let width = 560; width >= 200; width -= 12) {
      feed.view.element().style.width = `${width}px`;
      await feed.view.settleAsync();
      seen.add(Required.of(named()[0]));
    }

    expect([...seen]).toEqual(["Worked for 3s · 2 tasks finished", "3s · 2 tasks finished", "Worked for 3s", "3s"]);
  });
});
