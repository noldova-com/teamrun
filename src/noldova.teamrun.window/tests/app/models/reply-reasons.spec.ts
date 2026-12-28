/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  ContentClip, DetailKind, FileChangeSummary, Message, MessageAttachment, MessageDetail, MessageSender, MessageStatus, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";

import { ReplyReasons } from "../../../src/app/models/reply-reasons";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { Resources } from "../../../src/resources";
import { ChangedReplyCase } from "../../fixtures/changed-reply-case.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { SteeredMessage } from "../../fixtures/steered-message.fixture";
import { TooLargeNoteCase } from "../../fixtures/too-large-note-case.fixture";

describe("ReplyReasons", () => {
  const at = SampleData.timestamp;
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let reasons: ReplyReasons;

  beforeEach(() => {
    context = SampleData.createContext();
    context.changeSetting(Resources.emptyRepliesSetting, ["ok"]);
    context.changeSetting(Resources.showLastTextOnlySetting, false);
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = ChatStoreService.of(context);
    vi.spyOn(store, "folderOf").mockReturnValue(SampleData.project.rootPath);
    reasons = new ReplyReasons(store, TestBed.inject(FormatterService));
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it.each([
    new ChangedReplyCase("sent a message", t => t),
    new ChangedReplyCase("waits for its turn", t => SampleData.withStatus(t.withDetails([]), MessageStatus.Pending)),
    new ChangedReplyCase("runs", t => SampleData.withStatus(t, MessageStatus.Running)),
    new ChangedReplyCase("thought and ran a command", () => SendSteps.reply([SampleData.detail(0, DetailKind.Reasoning, "I'll check."),
      new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, at)])),
    new ChangedReplyCase("ends on a listed text", t => t.withDetail(SampleData.detail(2, DetailKind.Text, " ok\n"))),
    new ChangedReplyCase("writes what can become a listed text", t => SampleData.withStatus(t.withDetail(SampleData.detail(2, DetailKind.Text, "o")),
      MessageStatus.Running)),
    new ChangedReplyCase("isn't held whole", t => t.withDetails(t.details, true)),
    new ChangedReplyCase("has a sub-agent that still runs", t => t.withDetail(new MessageDetail(2, DetailKind.SubAgent, "Explore",
      new SubAgent("ta", null, "Explore", null, SubAgentStatus.Running, true).toJson(), at))),
    new ChangedReplyCase("couldn't send a message while it still runs", t => SampleData.withStatus(t.withDetails([
      SendSteps.call(0, "teamrun_send_message", { chat_id: "c9", text: "Hi." }),
      new MessageDetail(1, DetailKind.Note, "No chat c9.", { toolUseId: "tu-0", isError: true }, at), ...SendSteps.sent(2, "Bob")]), MessageStatus.Running)),
    new ChangedReplyCase("couldn't send a message before it sent it to the same chat again", t => t.withDetails([
      SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "Please check it, Bob." }),
      new MessageDetail(1, DetailKind.Note, "Busy.", { toolUseId: "tu-0", isError: true }, at), ...SendSteps.sent(2, "Bob")])),
    new ChangedReplyCase("still sends one of its messages", t => SampleData.withStatus(
      t.withDetail(SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Hi." })), MessageStatus.Running)),
    new ChangedReplyCase("only wrote a command's output", t => t.withFiles([new FileChangeSummary("out.txt", "create", 1, 0, false, true)])),
    new ChangedReplyCase("notes a move to another provider that can still be taken back", t => SampleData.withStatus(
      t.withDetail(new MessageDetail(2, DetailKind.Note, "Went on with Codex.", { source: "sustain" }, at)), MessageStatus.Running)),
    new ChangedReplyCase("gave its answer back to another chat", t => t.withDetail(new MessageDetail(2, DetailKind.Text, "It's done.",
      { replyTo: new MessageSender("c2", null, "Alice").toJson() }, at))),
    new ChangedReplyCase("writes an answer another chat waits for", t => SampleData.withStatus(
      t.withDetail(SampleData.detail(2, DetailKind.Text, "Both know")), MessageStatus.Running).withAwaited()),
    new ChangedReplyCase("says its changes aren't all known", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "The checkpoint wasn't taken.",
      { source: "workingTree", changesNote: true }, at))),
    new ChangedReplyCase("says its folder is too large for a checkpoint", t => t.withDetail(new MessageDetail(2, DetailKind.Note,
      TooLargeNoteCase.tooLargeText, { source: "workingTree", changesNote: true, checkpointReason: "TooLarge" }, at))),
    new ChangedReplyCase("says its checkpoint started late", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "The checkpoint started late.",
      { source: "workingTree", changesNote: true, partialEvidence: true }, at))),
    new ChangedReplyCase("compacted its context", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "Claude compacted its context.",
      { compaction: true }, at))),
    new ChangedReplyCase("compacted its context without a summary", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "Pi compacted its context.",
      { compaction: false }, at))),
    new ChangedReplyCase("changed a file outside the chat's folder", t => t.withDetail(new MessageDetail(2, DetailKind.FileChange, "Edit: notes.md",
      { tool: "Edit", title: "Edited notes.md", input: { file_path: "D:\\other\\notes.md", old_string: "a", new_string: "b" } }, at))),
    new ChangedReplyCase("changed a file outside the chat's folder before the steps held", t => t.withDetails(t.details, true)
      .withFiles([new FileChangeSummary("D:\\other\\notes.md", "update", 1, 1, true)])),
    new ChangedReplyCase("ended with an answer another chat waits for", t => t.withAwaited().withDetail(SampleData.detail(2, DetailKind.Text, "Both know."))),
    new ChangedReplyCase("was stopped", t => SampleData.withStatus(t, MessageStatus.Cancelled)),
    new ChangedReplyCase("went on with another account", t => SampleData.withStatus(t, MessageStatus.Moved)),
    new ChangedReplyCase("was stopped before another chat had its answer", t => SampleData.withStatus(t, MessageStatus.Cancelled).withAwaited()),
    new ChangedReplyCase("answers another chat and changed a file", t => t.withAwaited().withDetail(new MessageDetail(2, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, at))),
    new ChangedReplyCase("said something before its next step", t => SampleData.withStatus(t.withDetails([SampleData.detail(0, DetailKind.Text, "o"),
      new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, at)]), MessageStatus.Running)),
    new ChangedReplyCase("writes a text that can't become a listed one", t => SampleData.withStatus(t.withDetail(SampleData.detail(2, DetailKind.Text, "On")),
      MessageStatus.Running)),
    new ChangedReplyCase("has a written note", t => t.withDetail(SampleData.detail(2, DetailKind.Note, "The session was reset."))),
    new ChangedReplyCase("moved to another provider",
      t => t.withDetail(new MessageDetail(2, DetailKind.Note, "Went on with Codex.", { source: "sustain" }, at))),
    new ChangedReplyCase("changed a file", t => t.withDetail(new MessageDetail(2, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, at))),
    new ChangedReplyCase("changed a file before the steps held", t => t.withDetails(t.details, true)
      .withFiles([new FileChangeSummary("a.ts", "update", 1, 1, true)])),
    new ChangedReplyCase("changed a file inside the chat's folder and one outside it", t => t.withFiles([
      new FileChangeSummary("D:\\other\\notes.md", "update", 1, 1, true), new FileChangeSummary("d:/Repo/src/a.ts", "update", 1, 1, true)])),
    new ChangedReplyCase("read a page", t => t.withDetails(SendSteps.page(t.details, "teamrun_read_page", "{}"))),
    new ChangedReplyCase("listed the chat's pages", t => t.withDetails(SendSteps.page(t.details, "teamrun_list_pages", "{\"pages\":[]}"))),
    new ChangedReplyCase("read the canvas", t => t.withDetails(SendSteps.page(t.details, "teamrun_canvas_read", "{}"))),
    new ChangedReplyCase("still shows a page", t => SampleData.withStatus(t.withDetails(SendSteps.page(t.details, "teamrun_show_page", null)),
      MessageStatus.Running)),
    new ChangedReplyCase("failed to show a page", t => t.withDetails([...t.details, new MessageDetail(2, DetailKind.Note, "mcp__teamrun__teamrun_show_page",
      { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "tu-2" }, at),
      new MessageDetail(3, DetailKind.Note, "No page.", { toolUseId: "tu-2", isError: true }, at)])),
    new ChangedReplyCase("said something before it ended on a listed text", t => t.withDetails([SampleData.detail(0, DetailKind.Text, "Both know."),
      ...t.details, SampleData.detail(3, DetailKind.Text, "ok")]))
  ])("keeps a reply in the line that $name", ({ change }) => {
    expect(reasons.leaves(change(SendSteps.reply(SendSteps.sent(0, "Bob"))))).toBe(false);
  });

  it.each([
    new ChangedReplyCase("waits for an answer", t => SampleData.withStatus(t, MessageStatus.AwaitingApproval)),
    new ChangedReplyCase("failed", t => SampleData.withStatus(t, MessageStatus.Failed)),
    new ChangedReplyCase("was interrupted", t => SampleData.withStatus(t, MessageStatus.Interrupted)),
    new ChangedReplyCase("failed before another chat had its answer", t => SampleData.withStatus(t, MessageStatus.Failed).withAwaited()),
    new ChangedReplyCase("says something", t => t.withDetail(SampleData.detail(2, DetailKind.Text, "Both know."))),
    new ChangedReplyCase("has a long text cut in the middle", t => t.withDetail(new MessageDetail(2, DetailKind.Text, "The start", null, at, null,
      [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]))),
    new ChangedReplyCase("has an attachment", t => SendSteps.reply(t.details, [new MessageAttachment("map.png", "image/png", 5, "D:/data/map.png")])),
    new ChangedReplyCase("couldn't send one of its messages", t => t.withDetail(SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Hi." }))
      .withDetail(new MessageDetail(3, DetailKind.Note, "No chat c9.", { toolUseId: "tu-2", isError: true }, at))),
    new ChangedReplyCase("couldn't send one of its messages to a chat it also sent it to", t => t.withDetails([...SendSteps.sent(0, "Bob"),
      SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Please check it, Bob." }),
      new MessageDetail(3, DetailKind.Note, "No chat c9.", { toolUseId: "tu-2", isError: true }, at)])),
    new ChangedReplyCase("ended before one of its messages was sent",
      t => t.withDetail(SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Hi." }))),
    new ChangedReplyCase("shows an error", t => t.withDetail(SampleData.detail(2, DetailKind.Error, "The limit is reached."))),
    new ChangedReplyCase("made an image", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "Image", { itemType: "imageGeneration" }, at))),
    new ChangedReplyCase("showed a page", t => t.withDetails(SendSteps.page(t.details, "teamrun_show_page", "{}"))),
    new ChangedReplyCase("edited a page", t => t.withDetails(SendSteps.page(t.details, "teamrun_edit_page", "{}"))),
    new ChangedReplyCase("made a canvas", t => t.withDetails(SendSteps.page(t.details, "teamrun_canvas_create", "{}"))),
    new ChangedReplyCase("arranged the canvas", t => t.withDetails(SendSteps.page(t.details, "teamrun_canvas_arrange", "{}"))),
    new ChangedReplyCase("ended on what it said after its steps", t => t.withDetails([SampleData.detail(0, DetailKind.Text, "ok"), ...t.details,
      SampleData.detail(3, DetailKind.Text, "Both know.")]))
  ])("gives a reply rows of its own that $name", ({ change }) => {
    const sending = SendSteps.reply(SendSteps.sent(0, "Bob"));

    expect([sending, change(sending)].map(t => reasons.leaves(t))).toEqual([false, true]);
  });

  it("gives a reply rows of its own with a question or a permission, also an answered one, and with the person's steer, not a teammate's", () => {
    const sending = SendSteps.reply(SendSteps.sent(0, "Bob"));
    const steer = SteeredMessage.steer();
    const read: boolean[] = [];
    const ask = vi.spyOn(store, "hasAsked").mockImplementation(t => t === sending);
    read.push(reasons.leaves(sending));
    ask.mockReturnValue(false);
    read.push(reasons.leaves(sending));
    const steers = vi.spyOn(store, "steersOf").mockReturnValue([steer]);
    read.push(reasons.leaves(sending));
    for (const sender of [new MessageSender("c2", "t1", "Bob"), new MessageSender(steer.chatId, null, "Alice"), new MessageSender("c2", null, "Ana", true)]) {
      steers.mockReturnValue([new Message(steer.id, steer.chatId, steer.sequence, steer.author, null, steer.status, steer.details, null, steer.createdAt, null,
        steer.endedAt, [], null, null, [], sender)]);
      read.push(reasons.leaves(sending));
    }
    steers.mockReturnValue([] satisfies readonly Message[]);

    expect([...read, reasons.leaves(sending)]).toEqual([true, false, true, false, true, true, false]);
  });

  it("lists a reply's changed files only when one is in the chat's folder, without a command's output but with a picture it wrote", () => {
    const reply = SendSteps.reply([SampleData.detail(0, DetailKind.Text, "Done.")]);
    const own = reply.withDetail(new MessageDetail(1, DetailKind.FileChange, "Changed files", { files: ["D:\\repo\\a.ts"], status: "completed",
      source: "workingTree", changes: [{ path: "D:\\repo\\a.ts", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n" }] }, at));
    const written = reply.withFiles([new FileChangeSummary("a.ts", "update", 1, 1, true), new FileChangeSummary("out.txt", "create", 1, 0, false, true),
      new FileChangeSummary("shot.png", "create", 0, 0, false, true)]);
    const outside = reply.withFiles([new FileChangeSummary("D:\\other\\notes.md", "update", 1, 1, true)]);
    const inside = reply.withFiles([new FileChangeSummary("d:/Repo/src/a.ts", "update", 1, 1, true)]);
    const output = reply.withFiles([new FileChangeSummary("out.txt", "create", 1, 0, false, true)]);
    const read = [own, written, outside, inside, output].map(t => reasons.changedFilesOf(t).length);
    const back = reply.withFiles([new FileChangeSummary("a.ts", "move", 0, 0, false, false, ["a.ts", "b.ts"])]);
    const both = back.withFiles([...back.files ?? [], new FileChangeSummary("c.ts", "update", 1, 1, true)]);
    const left = reply.withFiles([new FileChangeSummary("D:\\other\\a.ts", "move", 0, 0, false, false, ["D:\\repo\\a.ts"])]);
    const leftCount = reasons.changedFilesOf(left).length;
    const folder = vi.spyOn(store, "folderOf").mockReturnValue("D:\\repo\\");
    read.push(reasons.changedFilesOf(inside).length);
    folder.mockReturnValue(null);
    read.push(reasons.changedFilesOf(inside).length, reasons.changedFilesOf(written).length);

    expect([leftCount, read]).toEqual([1, [1, 2, 0, 1, 0, 1, 0, 2]]);
    expect(reasons.changedFilesOf(written).map(t => t.path)).toEqual(["a.ts", "shot.png"]);
    expect([back, both].map(t => reasons.changedFilesOf(t).map(u => u.path))).toEqual([[], ["c.ts"]]);
  });

  it("reads the listed texts again when the setting changes", () => {
    const reply = SendSteps.reply([SampleData.detail(0, DetailKind.Text, "Noted.")]);
    const before = reasons.leaves(reply);
    context.changeSetting(Resources.emptyRepliesSetting, ["Noted."]);

    expect([before, reasons.leaves(reply)]).toEqual([true, false]);
  });

  it("gives a reply that ends with a listed text a row of its own with only the last text shown when an earlier text says something, not when all its texts are listed", () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const said = SendSteps.reply([SampleData.detail(0, DetailKind.Text, "The bridge is closed."), SampleData.detail(1, DetailKind.Text, "ok")]);
    const quiet = SendSteps.reply([SampleData.detail(0, DetailKind.Text, "ok"), SampleData.detail(1, DetailKind.Text, "ok")]);

    expect([reasons.leaves(said), reasons.leaves(quiet)]).toEqual([true, false]);
  });
});
