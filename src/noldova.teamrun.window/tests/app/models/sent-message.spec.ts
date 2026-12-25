/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { DetailKind, Harness, Message, MessageDetail, MessageSender, MessageSendResult, MessageStatus, Teammate } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { SentMessage } from "../../../src/app/models/sent-message";
import { StepRoster } from "../../../src/app/models/step-roster";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("SentMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const team = [["bob", "Bob"], ["bob smith", "Bob Smith"], ["carol", "Carol"]]
    .map(([id = String.empty, name = String.empty]) => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t"));
  const roster = new StepRoster(team, null);
  const sendInput = { chat_id: "c1", text: "@Bob and @Carol check this" };
  const sendResult = JSON.stringify(SendSteps.result("c1", ["Bob", "Carol"], ["Bob", null, "Dana"]).toJson());

  it("reads a send's chat, its addressed and answering teammates once each, and its text from the call and its result", () => {
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], ["bob", "carol", "dana"], "@Bob and @Carol check this", false));
  });

  it("leaves out a teammate the text only names inside a sentence", () => {
    const text = "I read both changes (@Bob's local commits) and found nothing.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], ["Carol"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Carol"], ["carol"], text, false));
  });

  it("names only who answers when the first word of an address fits two teammates and one of them is named later", () => {
    const text = "@Code, look at what @Code Reviewer wrote.";
    const result = JSON.stringify(SendSteps.result("c1", ["Code Reviewer"], ["Dan"], []).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Dan"], ["dan"], text, false));
  });

  it("names every mention of a result from before it said whom the message addresses, when each of them was started", () => {
    const text = "Ask @Bob about it.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob"], [], null).toJson());

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", { chat_id: "c1", text }), SendSteps.answer(4, 3, result)));

    expect(sent).toEqual(new SentMessage(3, "c1", null, ["Bob"], ["bob"], text, false));
  });

  it("reads a hand-off to a report from the result's inner send, and keeps the report's teammate", () => {
    const result = JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });

    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(1, 0, result)));

    expect(sent).toEqual(new SentMessage(0, "c-org", "bob", ["Bob"], ["bob"], "Take the release", false, true));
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
    { case: "a later send to the same chat", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c1", text: "@Bob check this again" },
      reached: ["Bob"], first: false, redone: true },
    { case: "a send to another chat", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c2", text: "@Bob check this" }, reached: ["Bob"],
      first: false, redone: false },
    { case: "an earlier send to the same chat", failed: { chat_id: "c1", text: "@Bob check this" }, done: { chat_id: "c1", text: "@Bob check this" },
      reached: ["Bob"], first: true, redone: false },
    { case: "Bob reached after a chatless @bob", failed: { text: "@bob check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: true },
    { case: "Bob reached after a chatless @Carol", failed: { text: "@Carol check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: false },
    { case: "Bob reached after a chatless unnamed", failed: { text: "Check this" }, done: { chat_id: "c1", text: "@Bob check this" },
      reached: ["Bob"], first: false, redone: false },
    { case: "Bob reached after a chatless @Bob Smith", failed: { text: "@Bob Smith check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: false },
    { case: "Bob Smith after a chatless @Bob Smith", failed: { text: "@Bob Smith check this" },
      done: { chat_id: "c1", text: "@Bob Smith check this" }, reached: ["Bob Smith"], first: false, redone: true },
    { case: "Bob Smith after a chatless @Bob", failed: { text: "@Bob check this" },
      done: { chat_id: "c1", text: "@Bob Smith check this" }, reached: ["Bob Smith"], first: false, redone: false },
    { case: "Bob reached after a chatless @Bob!", failed: { text: "@Bob! Check this." },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: true },
    { case: "Bob reached after a chatless '  @Bob'", failed: { text: "  @Bob check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: true },
    { case: "Bob alone after a chatless @Bob @Carol", failed: { text: "@Bob and @Carol check this" },
      done: { chat_id: "c1", text: "@Bob check this" }, reached: ["Bob"], first: false, redone: false },
    { case: "both after a chatless @Bob and @Carol", failed: { text: "@Bob and @Carol check this" },
      done: { chat_id: "c1", text: "@Bob and @Carol check this" }, reached: ["Bob", "Carol"], first: false, redone: true }
  ])("counts $case as redoing a failed send: $redone", ({ failed, done, reached, first, redone }) => {
    const failedAt = first ? 4 : 0;
    const doneAt = 4 - failedAt;
    const given = SentMessage.of(new ActivityEntry(SendSteps.call(failedAt, "teamrun_send_message", failed), SendSteps.answer(failedAt + 1, failedAt, "Bad input.")));
    const result = JSON.stringify(SendSteps.result(done.chat_id, [], reached).toJson());
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(doneAt, "teamrun_send_message", done), SendSteps.answer(doneAt + 1, doneAt, result)));

    expect(given !== null && sent !== null && sent.redoes(given, roster)).toBe(redone);
  });

  it("resolves a leading first name the way the error names it: Bob Smith when no one else is called Bob", () => {
    const failed = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", { text: "@Bob check this" }), SendSteps.answer(1, 0, "Bad input.")));
    const result = JSON.stringify(SendSteps.result("c1", [], ["Bob Smith"]).toJson());
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(2, "teamrun_send_message", { chat_id: "c1", text: "@Bob check this" }), SendSteps.answer(3, 2, result)));
    const others = team.filter(t => t.id !== "bob");

    expect(failed !== null && [sent?.redoes(failed, new StepRoster(others, null)), sent?.redoes(failed, roster)]).toEqual([true, false]);
  });

  it.each([
    { case: "a report to the teammate a report call without one led with", failed: { organization_id: "o1", text: "@Bob take the release" },
      done: { teammate_id: "bob" }, redone: true },
    { case: "a report to Bob after a report call without a teammate led with Bob Smith", failed: { organization_id: "o1", text: "@Bob Smith take the release" },
      done: { teammate_id: "bob" }, redone: false },
    { case: "a report in another organization than the failed one named", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o2" }, opened: "o2", redone: false },
    { case: "a report without an organization that opens the failed one's organization", failed: { teammate_id: "bob", organization_id: "o1",
      text: "Take the release" }, done: { teammate_id: "bob" }, redone: true },
    { case: "a report after a failed one whose organization isn't known", failed: { teammate_id: "bob", text: "Take the release" },
      done: { teammate_id: "bob" }, redone: false },
    { case: "a report whose result names no organization after a failed one in o1", failed: { teammate_id: "bob", organization_id: "o1",
      text: "Take the release" }, done: { teammate_id: "bob" }, opened: null, redone: false },
    { case: "a report naming o1 whose result names none", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o1" }, opened: null, redone: false },
    { case: "a report naming o1 with no result", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o1" }, answer: "Sent.", redone: false },
    { case: "a report naming o1 with a cut result", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o1" }, answer: "{\"organizationId\": \"o1\", \"chatId\"", redone: false },
    { case: "a report naming o1 that opens o2", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o1" }, opened: "o2", redone: false },
    { case: "a report naming o1 that opens o1", failed: { teammate_id: "bob", organization_id: "o1", text: "Take the release" },
      done: { teammate_id: "bob", organization_id: "o1" }, redone: true },
    { case: "a report in another organization after a failed one without a teammate", failed: { organization_id: "o2", text: "@Bob take the release" },
      done: { teammate_id: "bob" }, redone: false }
  ])("counts $case as redoing a failed report: $redone", ({ failed, done, opened = "o1", answer, redone }) => {
    const given = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", failed), SendSteps.answer(1, 0, "Bad input.")));
    const result = answer ?? JSON.stringify({ ...Object.isNull(opened) ? {} : { organizationId: opened }, chatId: "c-org",
      sent: SendSteps.result("c-org", [], ["Bob"]).toJson() });
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(2, "teamrun_message_report", { ...done, text: "Take the release" }), SendSteps.answer(3, 2, result)));

    expect(given !== null && sent !== null && sent.redoes(given, roster)).toBe(redone);
  });

  it.each([
    { tool: "teamrun_send_message", done: { chat_id: "c1", text: "@Bob take it" } },
    { tool: "teamrun_message_report", done: { teammate_id: "bob", text: "Take it" } }
  ])("leaves the sender out of a failed $tool's addressees, and never counts no addressee as reached", ({ tool, done }) => {
    const answer = tool === "teamrun_message_report"
      ? JSON.stringify({ organizationId: "o1", chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() })
      : JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson());
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(4, tool, done), SendSteps.answer(5, 4, answer)));
    const both = SentMessage.of(new ActivityEntry(SendSteps.call(0, tool, { organization_id: "o1", text: "@Carol and @Bob\n@Bob, take it" }),
      SendSteps.answer(1, 0, "Bad input.")));
    const self = SentMessage.of(new ActivityEntry(SendSteps.call(2, tool, { organization_id: "o1", text: "@Carol take it" }), SendSteps.answer(3, 2, "Bad input.")));
    const fromCarol = new StepRoster(team, "carol");

    expect(both !== null && self !== null && [sent?.redoes(both, fromCarol), sent?.redoes(both, roster), sent?.redoes(self, fromCarol)])
      .toEqual([true, false, false]);
  });

  it("keeps a send and a report apart, though neither knows its target and both lead with the same teammate and text", () => {
    const send = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", { text: "@Bob take the release" }), SendSteps.answer(1, 0, "Bad input.")));
    const report = SentMessage.of(new ActivityEntry(SendSteps.call(2, "teamrun_message_report", { organization_id: "o1", text: "@Bob take the release" }),
      SendSteps.answer(3, 2, "Bad input.")));
    const reported = SentMessage.of(new ActivityEntry(SendSteps.call(4, "teamrun_message_report", { teammate_id: "bob", text: "Take the release" }),
      SendSteps.answer(5, 4, JSON.stringify({ organizationId: "o1", chatId: "c-org", sent: SendSteps.result("c-org", [], ["Bob"]).toJson() }))));
    const sentAgain = SentMessage.of(new ActivityEntry(SendSteps.call(6, "teamrun_send_message", { chat_id: "c1", text: "@Bob take the release" }),
      SendSteps.answer(7, 6, JSON.stringify(SendSteps.result("c1", ["Bob"], ["Bob"]).toJson()))));

    expect([send?.destination, report?.destination, reported?.destination]).toEqual(["chat:", "report::o1", "report:bob:"]);
    expect(send !== null && report !== null && [send.isSameAs(report), reported?.redoes(send, roster), sentAgain?.redoes(report, roster),
      reported?.redoes(report, roster), sentAgain?.redoes(send, roster)]).toEqual([false, false, false, true, true]);
  });

  it("reads no organization from a send's result, and passes on an error that isn't about parsing the result", () => {
    const sent = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput),
      SendSteps.answer(1, 0, JSON.stringify({ ...SendSteps.result("c1", ["Bob"], ["Bob"]).toJson(), organizationId: "o1" }))));
    expect([sent?.organizationId, sent?.resolvedOrganizationId, sent?.destination]).toEqual([null, null, "chat:c1"]);
    vi.spyOn(JsonReader, "parse").mockImplementation(() => {
      throw new RangeError("The store failed.");
    });

    expect(() => SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, sendResult)))).toThrow(RangeError);
  });

  it("reads a Codex send from its one step, whose text carries the result under the call's line", () => {
    expect(SentMessage.of(new ActivityEntry(SendSteps.codex(2, sendInput, sendResult), null))).toEqual(new SentMessage(2, "c1", null, ["Bob", "Carol", "Dana"],
      ["bob", "carol", "dana"], "@Bob and @Carol check this", false));
  });

  it("reads a Pi send from its one step, whose output carries the result", () => {
    const payload = { tool: "mcp__teamrun__teamrun_send_message", servedTool: "teamrun_send_message", servedInput: sendInput, output: sendResult };
    const step = new MessageDetail(3, DetailKind.Note, "mcp__teamrun__teamrun_send_message", payload, SampleData.timestamp);

    expect(SentMessage.of(new ActivityEntry(step, null)))
      .toEqual(new SentMessage(3, "c1", null, ["Bob", "Carol", "Dana"], ["bob", "carol", "dana"], "@Bob and @Carol check this", false));
  });

  it("falls back to the call's chat with no names while the result is missing or cut, and to no chat for a report", () => {
    const cut = sendResult.slice(0, 40);

    expect([SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, cut))),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), null)),
      SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_message_report", { teammate_id: "bob", text: "Go" }), null))])
      .toEqual([new SentMessage(0, "c1", null, [], [], sendInput.text, false),
        new SentMessage(0, "c1", null, [], [], sendInput.text, false), new SentMessage(0, null, "bob", [], [], "Go", false, true)]);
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
      SentMessage.of(new ActivityEntry(SendSteps.note({ servedTool: "teamrun_send_message" }), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note({ servedTool: "teamrun_send_message", servedInput: "text" }), null)),
      SentMessage.of(new ActivityEntry(SendSteps.note({ servedTool: "teamrun_send_message", servedInput: { chat_id: "c1" } }), null))])
      .toEqual([null, null, null, null]);
  });

  it("reads a step's data only for a send or a report, so another step with a lot of it costs nothing", () => {
    const read = vi.spyOn(JsonReader, "fromValue");

    SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_list_chats", sendInput), null));
    SentMessage.of(new ActivityEntry(SendSteps.note({ tool: "Write", input: { content: "line".repeat(1_000) } }), null));
    const others = read.mock.calls.length;
    SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), null));

    expect([others, read.mock.calls.length > 0]).toEqual([0, true]);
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

  it("leaves an ended reply that another chat started in its line when it answers that chat, says nothing or was awaited", () => {
    const sender = new MessageSender("c2", "bob", "Bob").toJson();
    const said = SampleData.detail(0, DetailKind.Text, "Done.");
    const of = (details: readonly MessageDetail[], facts: JsonObject = {}, status: MessageStatus = MessageStatus.Completed): boolean =>
      SentMessage.staysInLine(Message.fromJson({ ...SampleData.withStatus(SampleData.reply, status, details).toJson(), chatStarted: true, ...facts }));

    expect([of([]), of([SampleData.detail(0, DetailKind.Text, " ")]), of([said], { awaited: true }), of([new MessageDetail(0, DetailKind.Text, "Done.", { replyTo: sender }, SampleData.timestamp)])])
      .toEqual([true, true, true, true]);
    expect([of([said]), of([], { chatStarted: false }), of([], {}, MessageStatus.Running)]).toEqual([false, false, false]);
  });

  it("reads an answer that is JSON but no result as it reads a plain failure", () => {
    const failed = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput), SendSteps.answer(1, 0, "Bad input.")));
    const unread = SentMessage.of(new ActivityEntry(SendSteps.call(0, "teamrun_send_message", sendInput),
      SendSteps.answer(1, 0, JSON.stringify({ error: "Bad input." }))));

    expect(unread).toEqual(failed);
  });

  it("passes on an error that isn't about the result's JSON", () => {
    vi.spyOn(MessageSendResult, "fromJson").mockImplementation(() => {
      throw new RangeError("The store failed.");
    });

    expect(() => SentMessage.of(new ActivityEntry(SendSteps.call(3, "teamrun_send_message", sendInput), SendSteps.answer(4, 3, sendResult))))
      .toThrow(RangeError);
  });
});
