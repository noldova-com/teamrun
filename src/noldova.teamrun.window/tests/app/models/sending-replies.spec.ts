/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  ContentClip, DetailKind, type Message, MessageAttachment, MessageDetail, MessageSender, MessageStatus, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";

import { SendingReplies } from "../../../src/app/models/sending-replies";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { SteeredMessage } from "../../fixtures/steered-message.fixture";
import { TooLargeNoteCase } from "../../fixtures/too-large-note-case.fixture";
import { UncountedReplyCase } from "../../fixtures/uncounted-reply-case.fixture";

describe("SendingReplies", () => {
  const at = SampleData.timestamp;
  const attachment = new MessageAttachment("map.png", "image/png", 5, "D:/data/map.png");
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let busy: Set<string>;
  let replies: SendingReplies;

  beforeEach(() => {
    context = SampleData.createContext();
    context.changeSetting(Resources.emptyRepliesSetting, ["ok"]);
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = ChatStoreService.of(context);
    busy = new Set();
    replies = new SendingReplies(store, TestBed.inject(FormatterService), t => busy.has(t.id));
    vi.spyOn(store, "pendingApprovalsOf").mockReturnValue([]);
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("counts the messages a finished reply sent, with the answer it gave back to another chat, and nothing for a text of its own that doesn't count as empty", () => {
    const back = new MessageDetail(4, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, at);
    const counts = [[], [SampleData.detail(4, DetailKind.Text, "ok")], [SampleData.detail(4, DetailKind.Text, "Both know.")], [back]]
      .map(t => replies.sentCountOf(SendSteps.reply([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Dan"), ...t])));

    expect([...counts, replies.sentCountOf(SendSteps.reply([back]))]).toEqual([2, 2, 0, 3, 1]);
  });

  it.each([
    new UncountedReplyCase("is the person's own message", () => SampleData.userMessage),
    new UncountedReplyCase("still runs", t => SampleData.withStatus(t, MessageStatus.Running)),
    new UncountedReplyCase("waits for an answer", t => SampleData.withStatus(t, MessageStatus.AwaitingApproval)),
    new UncountedReplyCase("failed", t => SampleData.withStatus(t, MessageStatus.Failed)),
    new UncountedReplyCase("was stopped", t => SampleData.withStatus(t, MessageStatus.Cancelled)),
    new UncountedReplyCase("was interrupted", t => SampleData.withStatus(t, MessageStatus.Interrupted)),
    new UncountedReplyCase("isn't held whole", t => t.withDetails(t.details, true)),
    new UncountedReplyCase("has an attachment", t => SendSteps.reply(t.details, [attachment])),
    new UncountedReplyCase("has a sub-agent that still runs", t => t.withDetail(new MessageDetail(2, DetailKind.SubAgent, "Explore",
      new SubAgent("ta", null, "Explore", null, SubAgentStatus.Running, true).toJson(), at))),
    new UncountedReplyCase("has a written note", t => t.withDetail(SampleData.detail(2, DetailKind.Note, "The session was reset."))),
    new UncountedReplyCase("changed a file", t => t.withDetail(new MessageDetail(2, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, at))),
    new UncountedReplyCase("says its changes aren't all known", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "The checkpoint wasn't taken.",
      { source: "workingTree", changesNote: true }, at))),
    new UncountedReplyCase("says its folder is too large for a checkpoint", t => t.withDetail(new MessageDetail(2, DetailKind.Note,
      TooLargeNoteCase.tooLargeText, { source: "workingTree", changesNote: true, checkpointReason: "TooLarge" }, at))),
    new UncountedReplyCase("shows an error", t => t.withDetail(SampleData.detail(2, DetailKind.Error, "The limit is reached."))),
    new UncountedReplyCase("has a text cut in the middle", t => t.withDetail(new MessageDetail(2, DetailKind.Text, "ok", null, at, null,
      [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]))),
    new UncountedReplyCase("showed a page", t => t.withDetail(new MessageDetail(2, DetailKind.Note, "mcp__teamrun__teamrun_show_page",
      { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "tu-2" }, at))),
    new UncountedReplyCase("couldn't send one of its messages", t => t.withDetail(SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Hi." }))
      .withDetail(new MessageDetail(3, DetailKind.Note, "No chat c9.", { toolUseId: "tu-2", isError: true }, at))),
    new UncountedReplyCase("sent nothing", () => SendSteps.reply([new MessageDetail(0, DetailKind.Command, "> npm test",
      { tool: "Bash", toolUseId: "b1" }, at)]))
  ])("counts nothing for a reply that $name", ({ change }) => {
    const sending = SendSteps.reply(SendSteps.sent(0, "Bob"));

    expect([sending, change(sending)].map(t => replies.sentCountOf(t))).toEqual([1, 0]);
  });

  it("counts nothing while an approval waits, a background task runs or with a message steered into the reply, and counts again once they're gone", () => {
    const sending = SendSteps.reply(SendSteps.sent(0, "Bob"));
    vi.spyOn(store, "pendingApprovalsOf").mockReturnValueOnce([SampleData.approval]);
    const waiting = replies.sentCountOf(sending);
    vi.spyOn(store, "steersOf").mockReturnValueOnce([SteeredMessage.steer()]);
    const steered = replies.sentCountOf(sending);
    busy.add(sending.id);
    const working = replies.sentCountOf(sending);
    busy.clear();

    expect([waiting, steered, working, replies.sentCountOf(sending)]).toEqual([0, 0, 0, 1]);
  });
});
