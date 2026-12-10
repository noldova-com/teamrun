/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageSendResult } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { SentMessage } from "../../../src/app/models/sent-message";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("SentMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sendInput = { chat_id: "c1", text: "@Bob check this" };
  const sendResult = JSON.stringify(SendSteps.result("c1", ["Bob", "Carol"], ["Bob", null, "Dana"]).toJson());

  it("reads a send's chat, its mentioned and answering teammates once each, and its text from the call and its result", () => {
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], "@Bob check this"));
  });

  it("reads a hand-off to a report from the result's inner send, and keeps the report's teammate", () => {
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(1, 0, result)));

    expect(sent).toEqual(new SentMessage(0, "c-org", "bob", ["Bob"], "Take the release"));
  });

  it("reads a Codex send from its one step, whose text carries the result under the call's line", () => {
    expect(SentMessage.of(new ActivityEntry(SendSteps.codex(2, sendInput, sendResult), null))).toEqual(new SentMessage(2, "c1", null, ["Bob", "Carol", "Dana"],
      "@Bob check this"));
  });

  it("falls back to the call's chat with no names while the result is missing or cut, and to no chat for a report", () => {
    const cut = sendResult.slice(0, 40);

    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, cut))),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Go" }), null))])
      .toEqual([new SentMessage(0, "c1", null, [], "@Bob check this"), new SentMessage(0, "c1", null, [], "@Bob check this"),
        new SentMessage(0, null, "bob", [], "Go")]);
  });

  it("reads nothing from another tool, a send whose input wasn't kept, or a step with no payload", () => {
    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_list_chats", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", null), null)),
      SentMessage.of(new ActivityEntry(new MessageDetail(0, DetailKind.Note, "Note", null, SampleData.timestamp), null)),
      SentMessage.of(new ActivityEntry(new MessageDetail(0, DetailKind.Note, "Note", ["list"], SampleData.timestamp), null))])
      .toEqual([null, null, null, null]);
  });

  it("reads nothing from a step with no served tool, a served input that isn't an object, or an input with no text", () => {
    const note = (payload: Readonly<Record<string, string | Readonly<Record<string, string>>>>): ActivityEntry =>
      new ActivityEntry(new MessageDetail(0, DetailKind.Note, "Note", payload, SampleData.timestamp), null);

    expect([SentMessage.of(note({ servedInput: sendInput })),
      SentMessage.of(note({ servedTool: "teamrun_send_message", servedInput: "text" })),
      SentMessage.of(note({ servedTool: "teamrun_send_message", servedInput: { chat_id: "c1" } }))])
      .toEqual([null, null, null]);
  });

  it("passes on an error that isn't about the result's JSON", () => {
    vi.spyOn(MessageSendResult, "fromJson").mockImplementation(() => {
      throw new RangeError("The store failed.");
    });

    expect(() => SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult))))
      .toThrow(RangeError);
  });
});
