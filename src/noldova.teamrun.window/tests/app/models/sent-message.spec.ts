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
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("SentMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sendInput = { chat_id: "c1", text: "@Bob and @Carol check this" };
  const sendResult = JSON.stringify(SendSteps.result("c1", ["Bob", "Carol"], ["Bob", null, "Dana"]).toJson());

  it("reads a send's chat, its addressed and answering teammates once each, and its text from the call and its result", () => {
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], ["bob", "carol", "dana"], "@Bob and @Carol check this", false, "chat:c1"));
  });

  it("leaves out a teammate the text only names inside a sentence", () => {
    const text = "I read both changes (@Bob's local commits) and found nothing.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], ["Carol"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Carol"], ["carol"], text, false, "chat:c1"));
  });

  it("names only who answers when the first word of an address fits two teammates and one of them is named later", () => {
    const text = "@Code, look at what @Code Reviewer wrote.";
    const result = JSON.stringify(SendSteps.result("c1", ["Code Reviewer"], ["Dan"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Dan"], ["dan"], text, false, "chat:c1"));
  });

  it("names every mention of a result from before it said whom the message addresses, when each of them was started", () => {
    const text = "Ask @Bob about it.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], [], null).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Bob"], ["bob"], text, false, "chat:c1"));
  });

  it("reads a hand-off to a report from the result's inner send, and keeps the report's teammate", () => {
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(1, 0, result)));

    expect(sent).toEqual(new SentMessage(0, "c-org", "bob", ["Bob"], ["bob"], "Take the release", false, "report:bob:"));
  });

  it("matches a report sent again by its teammate, organization and text, though only the one that went through knows its chat", () => {
    const report = { teammate_id: "bob", organization_id: "o1", text: "Take the release" };
    const failed = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", report), SendSteps.answer(1, 0, "No chat for Bob yet.")));
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(2, "teamrun_message_report", report), SendSteps.answer(3, 2, result)));
    const elsewhere = SentMessage.of(new ActivityEntry(SendSteps.call(4, "teamrun_message_report", { ...report, organization_id: "o2" }), null));

    expect([failed?.chatId, sent?.chatId, failed?.destination]).toEqual([null, "c-org", "report:bob:o1"]);
    expect([sent !== null && failed?.isSameAs(sent), elsewhere !== null && failed?.isSameAs(elsewhere)]).toEqual([true, false]);
  });

  it.each([
    { case: "a later send to the same chat with new text", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c1", text: "@Bob check this again" },
      first: false, redone: true },
    { case: "a send to another chat", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c2", text: "@Bob check this" }, first: false, redone: false },
    { case: "an earlier send to the same chat", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c1", text: "@Bob check this" }, first: true,
      redone: false },
    { case: "a later send reaching the teammate a call without a chat led with", failed: { text: "@bob check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, first: false, redone: true },
    { case: "a later send reaching another teammate than a call without a chat led with", failed: { text: "@Carol check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, first: false, redone: false },
    { case: "a later send after a call without a chat or a leading name", failed: { text: "Check this" }, done: { chat_id: "c1", text: "@Bob check this" },
      first: false, redone: false }
  ])("counts $case as redoing a failed send: $redone", ({ failed, done, first, redone }) => {
    const failedAt = first ? 4 : 0;
    const doneAt = 4 - failedAt;
    const given = SentMessage.of(new ActivityEntry(SendSteps.call(failedAt, "teamrun_send_message", failed), SendSteps.answer(failedAt + 1, failedAt, "Bad input.")));
    const result = JSON.stringify(SendSteps.result(done.chat_id, [], ["Bob"]).toJson());
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(doneAt, "teamrun_send_message", done), SendSteps.answer(doneAt + 1, doneAt, result)));

    expect(given !== null && sent !== null && sent.redoes(given)).toBe(redone);
  });

  it("knows no target for a report call without its teammate, and a later report to that teammate redoes the one it led with", () => {
    const failed = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { text: "@Bob take the release" }), SendSteps.answer(1, 0, "Bad input.")));
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(2, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(3, 2, result)));

    expect([failed?.destination, failed !== null && sent?.redoes(failed)]).toEqual(["", true]);
  });

  it("reads a Codex send from its one step, whose text carries the result under the call's line", () => {
    expect(SentMessage.of(new ActivityEntry(SendSteps.codex(2, sendInput, sendResult), null))).toEqual(new SentMessage(2, "c1", null, ["Bob", "Carol", "Dana"],
      ["bob", "carol", "dana"], "@Bob and @Carol check this", false, "chat:c1"));
  });

  it("reads a Pi send from its one step, whose output carries the result", () => {
    const payload = { tool: "mcp__teamrun__teamrun_send_message", servedTool: "teamrun_send_message", servedInput: sendInput, output: sendResult };
    const step = new MessageDetail(3, DetailKind.Note, "mcp__teamrun__teamrun_send_message", payload, SampleData.timestamp);

    expect(SentMessage.of(new ActivityEntry(step, null)))
      .toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], ["bob", "carol", "dana"], "@Bob and @Carol check this", false, "chat:c1"));
  });

  it("falls back to the call's chat with no names while the result is missing or cut, and to no chat for a report", () => {
    const cut = sendResult.slice(0, 40);

    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, cut))),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Go" }), null))])
      .toEqual([new SentMessage(0, "c1", null, [], [], sendInput.text, false, "chat:c1"),
        new SentMessage(0, "c1", null, [], [], sendInput.text, false, "chat:c1"), new SentMessage(0, null, "bob", [], [], "Go", false, "report:bob:")]);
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
    expect(SentMessage.returnedBy(reply)).toEqual(new SentMessage(0, "c2", "bob", ["Bob"], [], "Done.", true));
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
