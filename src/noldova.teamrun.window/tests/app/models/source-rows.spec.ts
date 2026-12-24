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
import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessageStatus } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { SourceChoices } from "../../../src/app/models/source-choices";
import { SourceLabels } from "../../../src/app/models/source-labels";
import { SourceRows } from "../../../src/app/models/source-rows";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HistorySamples } from "../../fixtures/history-samples.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceRows", () => {
  const at = SampleData.timestamp;
  const woken = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, at);
  const command = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, at);
  const reply = (id: string, sequence: number, inReplyTo: string | null, details: readonly MessageDetail[],
    status: MessageStatus = MessageStatus.Completed): Message => new Message(id, "c3", sequence, MessageAuthor.Provider, inReplyTo, status, details,
    SampleData.provenance, at, at, status === MessageStatus.Running ? null : at, [], "lead", "Lead", [], null);
  const said = (id: string, sequence: number, inReplyTo: string | null, text: string): Message =>
    reply(id, sequence, inReplyTo, [SampleData.detail(0, DetailKind.Text, text)]);
  const asked = (id: string, sequence: number): Message => new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Run the tests.")], null, at, null, at);
  const notedWake = (id: string, sequence: number): Message =>
    HistorySamples.sentWake(id, sequence, "Bob replied.", HistorySamples.wakeView, ["The folder has changed."]);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  const rowsOf = (messages: readonly Message[], hidden: readonly string[] = []): SourceRows => {
    const source = new ConversationHistorySource(new MessagePage(messages, false, false, messages.length), () => Promise.resolve([]));
    return new SourceRows(source, new SourceChoices(), store, TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)),
      t => hidden.includes(t.id), t => FormatterService.wakeReceivedOf(t), () => [], () => true, () => false);
  };

  beforeEach(() => {
    context = SampleData.createContext();
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = ChatStoreService.of(context);
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("takes a reply that a command woke off the line only when the message it goes back to is held and on a line", () => {
    const replies = [reply("m1", 1, "m0", [SampleData.detail(0, DetailKind.Text, "It's out.")]), reply("m2", 2, "m0", [woken]), reply("m3", 3, "m9", [woken]),
      reply("m4", 4, null, [woken])];
    const rows = rowsOf([HistorySamples.chatWake("m0", 0, null), ...replies]);

    expect(replies.map(t => rows.leavesLine(t))).toEqual([false, true, false, false]);
  });

  it("goes on across messages it doesn't hold: a quiet wake after the reply shown before them, and an empty reply to a message on a line", () => {
    const sourceOf = (messages: readonly Message[]): ConversationHistorySource =>
      new ConversationHistorySource(new MessagePage(messages, false, false, 20), () => Promise.resolve([]));
    const over = (messages: readonly Message[], hidden: readonly string[] = []): SourceRows => new SourceRows(sourceOf(messages), new SourceChoices(), store,
      TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)), t => hidden.includes(t.id),
      t => FormatterService.wakeReceivedOf(t), () => [], () => true, () => false);
    const shown = said("m0", 0, null, "The build runs.");
    const quiet = reply("m9", 9, "m0", [woken], MessageStatus.Running);
    const wake = HistorySamples.chatWake("m0", 0, null);
    const empty = reply("m9", 9, "m0", []);
    const answered = over([wake, empty]);

    expect(over([shown, quiet]).isEmptyReply(quiet)).toBe(true);
    expect(over([shown, asked("m4", 4), quiet], ["m4"]).isEmptyReply(quiet)).toBe(true);
    expect(over([shown, asked("m4", 4), quiet]).isEmptyReply(quiet)).toBe(false);
    expect(over([quiet]).isEmptyReply(quiet)).toBe(false);
    expect([answered.isEmptyReply(empty), answered.emptyRepliesTo(wake).map(t => t.id)]).toEqual([true, ["m9"]]);
  });

  it("takes a reply that another chat's replies woke off the line when the message that asked that chat is held and on a line", () => {
    const received = new MessageDetail(0, DetailKind.Note, "Bob replied.", { source: "wakeReceived", ...HistorySamples.wakeView }, at);
    const replies = [reply("m2", 2, "m1", [received]), reply("m3", 3, "m9", [received])];
    const rows = rowsOf([HistorySamples.chatWake("q0", 0, null), HistorySamples.chatWake("m1", 1, "m2"), ...replies]);

    expect(replies.map(t => rows.leavesLine(t))).toEqual([true, false]);
  });

  it("folds an empty reply in an open run until the message that asked for it from outside the run shows its replies", () => {
    const wake = notedWake("m0", 0);
    const empty = reply("m1", 1, "m0", []);
    const rows = rowsOf([wake, empty]);
    const run = Required.of(rows.work.runOf(empty));
    const looks = (): readonly boolean[] => [rows.isFolded(empty), rows.hides(empty), rows.areRepliesOpen(wake), Object.isNull(rows.workLineOf(empty))];

    expect([rows.isWork(wake), rows.isFolded(wake), rows.hides(wake)]).toEqual([false, false, false]);
    expect(looks()).toEqual([true, true, false, false]);
    rows.work.setOpen(run, true);
    expect(looks()).toEqual([true, true, false, false]);
    rows.toggleReplies(wake);
    expect(looks()).toEqual([false, false, true, true]);
    rows.toggleReplies(wake);
    expect(looks()).toEqual([true, true, false, false]);
  });

  it("doesn't fold a reply in an open run that no message outside the run asked for", () => {
    const joined = reply("m1", 1, "m0", []);
    const ownWake = reply("m0", 0, null, [woken]);
    const working = reply("m1", 1, "m0", [command]);
    const cases = [{ rows: rowsOf([HistorySamples.chatWake("m0", 0, null), joined]), message: joined }, { rows: rowsOf([ownWake]), message: ownWake },
      { rows: rowsOf([HistorySamples.chatWake("m0", 0, null), working]), message: working }];
    const folded = (): readonly boolean[] => cases.map(({ rows, message }) => rows.isFolded(message));

    expect(folded()).toEqual([true, true, true]);
    cases.forEach(({ rows, message }) => rows.work.setOpen(Required.of(rows.work.runOf(message)), true));
    expect(folded()).toEqual([false, false, false]);
  });

  it("shows a reply with the run of the message that asked for it, or on its own when that message is outside a run", () => {
    const wake = notedWake("m0", 0);
    const outside = reply("m1", 1, "m0", []);
    const inside = reply("m1", 1, "m0", []);
    const working = reply("m1", 1, "m0", [command]);
    const cases = [{ rows: rowsOf([wake, outside]), message: outside }, { rows: rowsOf([HistorySamples.chatWake("m0", 0, null), inside]), message: inside },
      { rows: rowsOf([HistorySamples.chatWake("m0", 0, null), working]), message: working }];
    cases.forEach(({ rows, message }) => rows.show(message));

    expect(cases.map(({ rows, message }) => rows.isFolded(message))).toEqual([false, false, false]);
    expect(cases.map(({ rows }) => [...rows.work.choices.replies()])).toEqual([["m1"], [], []]);
  });

  it("counts the ended empty replies to the messages it's given and their own, without those a message outside asked for", () => {
    const wake = notedWake("m0", 0);
    const empty = reply("m1", 1, "m0", []);
    const working = reply("m2", 2, null, [command]);
    const earlier = reply("m3", 3, null, [command]).withDetails([command], true);
    const question = asked("m4", 4);
    const running = reply("m5", 5, null, [command], MessageStatus.Running);
    const spoken = said("m6", 6, null, "It's out.");
    const rows = rowsOf([wake, empty, working, earlier, question, running, spoken]);
    const countedOn = (messages: readonly Message[]): readonly string[] => rows.emptyRepliesOn(messages).map(t => t.id);

    expect(rows.emptyRepliesTo(wake)).toEqual([empty]);
    expect([countedOn([wake]), countedOn([empty]), countedOn([wake, empty])]).toEqual([["m1"], [], ["m1"]]);
    expect(countedOn([working, earlier, question, running, spoken])).toEqual(["m2"]);
  });

  it("finds the message shown before one, past hidden turns and runs", () => {
    const [first, last] = [said("m0", 0, null, "It's out."), asked("m3", 3)];
    const rows = rowsOf([first, asked("m1", 1), HistorySamples.chatWake("m2", 2, null), last], ["m1"]);

    expect([rows.shownBefore(last), rows.shownBefore(first)]).toEqual([first, null]);
  });

  it("finds the last message shown, past hidden turns, hidden replies and blank ones", () => {
    const messages = [asked("m0", 0), said("m1", 1, null, "It's out."), notedWake("m2", 2), reply("m3", 3, "m2", []), asked("m4", 4)];
    const rows = rowsOf(messages, ["m4"]);

    expect([rows.lastShownWhere(() => false), rows.lastShownWhere(t => t === "m2"), rows.lastShownWhere(() => true)]).toEqual(["m2", "m1", undefined]);
    expect([rows.lastShownWhere(() => false, 2), rows.lastShownWhere(() => false, 0)]).toEqual(["m1", undefined]);
  });

  it("opens a line as the setting says until the person opens or closes it", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const rows = rowsOf([wake]);

    expect(rows.isLineOpen(wake, 0)).toBe(false);
    context.changeSetting(Resources.otherChatMessagesSetting, Resources.otherChatMessagesOpen);
    expect(rows.isLineOpen(wake, 0)).toBe(true);
    rows.toggleLine(wake, 0);
    expect([rows.isLineOpen(wake, 0), rows.isLineOpen(wake, 1)]).toEqual([false, true]);
  });

  it("takes only a shown message that another chat's replies woke as a source", () => {
    const messages = [HistorySamples.chatWake("m0", 0, null), HistorySamples.chatWake("m1", 1, null), asked("m2", 2), said("m3", 3, "m2", "It's out.")];
    const rows = rowsOf(messages, ["m1"]);

    expect(messages.map(t => rows.isSource(t))).toEqual([true, false, false, false]);
  });

  it("leaves out the text of a reply that a wake started or that answers a source", () => {
    const received = new MessageDetail(0, DetailKind.Note, "Bob replied.", { source: "wakeReceived", ...HistorySamples.wakeView }, at);
    const replies = [reply("m2", 2, null, [woken]), reply("m3", 3, null, [received]), said("m4", 4, "m0", "It's out."), said("m5", 5, "m1", "It's out."),
      said("m6", 6, "m9", "It's out."), said("m7", 7, null, "It's out.")];
    const rows = rowsOf([HistorySamples.chatWake("m0", 0, null), asked("m1", 1), ...replies]);

    expect(replies.map(t => rows.leavesTextOut(t))).toEqual([true, true, true, false, false, false]);
  });

  it("takes an ended reply that says nothing as empty when a wake other than a chat's reply started it", () => {
    const task = new MessageDetail(0, DetailKind.Note, "A command ended.",
      { source: "wakeReceived", wakeTask: HistorySamples.wakeTask("command", "npm test", null, null) }, at);
    const chat = new MessageDetail(0, DetailKind.Note, "Bob replied.", { source: "wakeReceived", ...HistorySamples.wakeView }, at);
    const replies = [reply("m0", 0, null, [woken]), reply("m1", 1, null, [task]), reply("m2", 2, null, [chat]),
      reply("m3", 3, null, []), said("m4", 4, null, "It's out.")];
    const rows = rowsOf(replies);

    expect(replies.map(t => rows.isEmptyReply(t))).toEqual([true, true, false, false, false]);
  });

  it("takes a reply that a wake just started as empty while it says nothing after a reply of its session", () => {
    const thought = new MessageDetail(1, DetailKind.Reasoning, "Checking.", null, at);
    const nested = new MessageDetail(1, DetailKind.Reasoning, "Checking.", null, at, 0);
    const started = (inReplyTo: string | null, ...details: readonly MessageDetail[]): Message =>
      reply("m1", 1, inReplyTo, [woken, ...details], MessageStatus.Running);
    const isEmptyAfter = (shown: Message, message: Message): boolean => rowsOf([shown, message]).isEmptyReply(message);
    const ended = said("m0", 0, null, "It's out.");

    expect([started("m0"), started("m0", thought), started("m0", SampleData.detail(1, DetailKind.Text, "")), started("m0", nested),
      started("m0", SampleData.detail(1, DetailKind.Text, "It's out.")), started("m9"), started(null)].map(t => isEmptyAfter(ended, t)))
      .toEqual([true, true, true, false, false, false, false]);
    expect([reply("m0", 0, null, [command], MessageStatus.Running), reply("m0", 0, null, [command], MessageStatus.Failed), asked("m0", 0)]
      .map(t => isEmptyAfter(t, started("m0")))).toEqual([true, false, false]);
    expect(isEmptyAfter(reply("m0", 0, "m9", [woken, SampleData.detail(1, DetailKind.Text, "It's out.")]), started("m9"))).toBe(true);
    expect(isEmptyAfter(ended, reply("m1", 1, "m0", [], MessageStatus.Running))).toBe(false);
  });

  it("looks past a note of TeamRun's for the reply that a wake goes on from", () => {
    const note = new Message("m1", "c3", 1, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Note, "The folder has changed.")], null, at, null, at);
    const started = reply("m2", 2, "m0", [woken], MessageStatus.Running);

    expect(rowsOf([said("m0", 0, null, "It's out."), note, started]).isEmptyReply(started)).toBe(true);
  });

  it("changes its shape when a run or an empty reply comes", () => {
    const rows = rowsOf([notedWake("m0", 0)]);
    const shape = rows.shape();
    rows.source.upsert(reply("m1", 1, "m0", []));

    expect(rows.shape()).not.toBe(shape);
  });
});
