/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageSender, MessageSendResult, MessageStatus } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { SentMessage } from "../../../src/app/models/sent-message";
import { SentRecipient } from "../../../src/app/models/sent-recipient";
import { StepRoster } from "../../../src/app/models/step-roster";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { ToolStepTitles } from "../../fixtures/tool-step-titles.fixture";

describe("SentMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sendInput = { chat_id: "c1", text: "@Bob and @Carol check this" };
  const sendResult = JSON.stringify(SendSteps.result("c1", ["Bob", "Carol"], ["Bob", null, "Dana"]).toJson());

  it("reads a send's chat, its addressed and answering teammates once each, and its text from the call and its result", () => {
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, SendSteps.recipients("Bob", "Carol", "Dana"), "@Bob and @Carol check this"));
  });

  it("leaves out a teammate the text only names inside a sentence", () => {
    const text = "I read both changes (@Bob's local commits) and found nothing.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], ["Carol"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, SendSteps.recipients("Carol"), text));
  });

  it("names only who answers when the first word of an address fits two teammates and one of them is named later", () => {
    const text = "@Code, look at what @Code Reviewer wrote.";
    const result = JSON.stringify(SendSteps.result("c1", ["Code Reviewer"], ["Dan"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, SendSteps.recipients("Dan"), text));
  });

  it("names every mention of a result from before it said whom the message addresses, when each of them was started", () => {
    const text = "Ask @Bob about it.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], [], null).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, SendSteps.recipients("Bob"), text));
  });

  it("keeps two teammates of one name apart for its step, and names them once on its line", () => {
    const sent = new SentMessage(3, "c1", null, [new SentRecipient("bob", "Bob"), new SentRecipient("bob-2", "Bob")], "Hi");
    const roster = new StepRoster([ToolStepTitles.teammate("bob", "Robert")], null);

    expect([sent.stepNamesIn(roster), sent.names, sent.teammateIds]).toEqual([["Robert", "Bob"], ["Bob"], ["bob", "bob-2"]]);
  });

  it("reads a hand-off to a report from the result's inner send, and keeps the report's teammate", () => {
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(1, 0, result)));

    expect(sent).toEqual(new SentMessage(0, "c-org", "bob", SendSteps.recipients("Bob"), "Take the release"));
  });

  it("reads a Codex send from its one step, whose text carries the result under the call's line", () => {
    expect(SentMessage.of(new ActivityEntry(SendSteps.codex(2, sendInput, sendResult), null)))
      .toEqual(new SentMessage(2, "c1", null, SendSteps.recipients("Bob", "Carol", "Dana"), "@Bob and @Carol check this"));
  });

  it("reads a Pi send from its one step, whose output carries the result", () => {
    const payload = { tool: "mcp__teamrun__teamrun_send_message", servedTool: "teamrun_send_message", servedInput: sendInput, output: sendResult };
    const step = new MessageDetail(3, DetailKind.Note, "mcp__teamrun__teamrun_send_message", payload, SampleData.timestamp);

    expect(SentMessage.of(new ActivityEntry(step, null)))
      .toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], ["bob", "carol", "dana"], "@Bob and @Carol check this"));
  });

  it("falls back to the call's chat with no names while the result is missing or cut, and to no chat for a report", () => {
    const cut = sendResult.slice(0, 40);

    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, cut))),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Go" }), null))])
      .toEqual([new SentMessage(0, "c1", null, null, sendInput.text), new SentMessage(0, "c1", null, null, sendInput.text),
        new SentMessage(0, null, "bob", null, "Go")]);
  });

  it("reads nothing from another tool, a send whose input wasn't kept, or a step with no payload", () => {
    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_list_chats", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", null), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note(null), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note(["list"]), null))])
      .toEqual([null, null, null, null]);
  });

  it("reads nothing from a step with no served tool, a served input that isn't an object, or an input with no text", () => {
    expect([SentMessage.of(new ActivityEntry(SendSteps.note({ servedInput: sendInput }), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note({ servedTool: "teamrun_send_message", servedInput: "text" }), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note({ servedTool: "teamrun_send_message", servedInput: { chat_id: "c1" } }), null))])
      .toEqual([null, null, null]);
  });

  it("reads the sender only from a completed reply's last text and passes on unexpected errors", () => {
    const sender = new MessageSender("c2", "bob", "Bob");
    const answer = new MessageDetail(0, DetailKind.Text, "Done.", { replyTo: sender.toJson() }, SampleData.timestamp);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [answer]);
    expect(SentMessage.returnedBy(reply)).toEqual(new SentMessage(0, "c2", "bob", [new SentRecipient(null, "Bob")], "Done.", true));
    for (const status of [MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.Failed])
      expect(SentMessage.returnedBy(SampleData.withStatus(reply, status))).toBeNull();
    expect(SentMessage.returnedBy(reply.withDetail(SampleData.detail(1, DetailKind.Text, "More.")))).toBeNull();
    vi.spyOn(MessageSender, "fromJson").mockImplementation(() => {
      throw new RangeError("The store failed.");
    });
    expect(() => SentMessage.returnedBy(reply)).toThrow(RangeError);
  });

  it("passes on an error that isn't about the result's JSON", () => {
    vi.spyOn(MessageSendResult, "fromJson").mockImplementation(() => {
      throw new RangeError("The store failed.");
    });

    expect(() => SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult))))
      .toThrow(RangeError);
  });
});
