/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  ChatMember, DetailKind, Message, MessageAttachment, MessageAuthor, MessageDetail, MessagePage, MessageStatus, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { WorkEntryKind } from "../../../src/app/enums/work-entry-kind";
import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import type { MessageControlState } from "../../../src/app/models/message-control-state";
import { SourceChoices } from "../../../src/app/models/source-choices";
import { SourceLabels } from "../../../src/app/models/source-labels";
import { SourceRows } from "../../../src/app/models/source-rows";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { TimeFormatService } from "../../../src/app/services/time-format.service";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HistorySamples } from "../../fixtures/history-samples.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("WorkLines", () => {
  const at = SampleData.timestamp;
  const plain = new Message("m1", "c3", 1, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at);
  const answer = (details: readonly MessageDetail[], status: MessageStatus = MessageStatus.Completed): Message => new Message("m1", "c3", 1, MessageAuthor.Provider, "m0", status, details,
    SampleData.provenance, at, at, status === MessageStatus.Completed ? at : null, [], "lead", "Lead", [], null);
  const unreached: JsonObject = { wakeTask: { kind: ProtocolResources.wakeUnreachedTask, name: "Alice", ending: null, text: null, teammateName: "Bob" } };
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  const rowsOf = (messages: readonly Message[], canJoin: () => boolean = () => true): SourceRows => {
    const source = new ConversationHistorySource(new MessagePage(messages, false, false, messages.length), () => Promise.resolve([]));
    return new SourceRows(source, new SourceChoices(), store, TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)),
      () => false, t => FormatterService.wakeReceivedOf(t), () => [], canJoin, () => false);
  };

  beforeEach(() => {
    context = SampleData.createContext();
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = ChatStoreService.of(context);
  });

  afterEach(() => {
    TimeFormatService.release(context);
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("builds a line's entries only once they are read, and knows without them that it has some", () => {
    const steps = vi.spyOn(TestBed.inject(FormatterService), "sentOf");
    const wake = HistorySamples.chatWake("m0", 0, null);
    const { work, shape } = rowsOf([wake, answer([SampleData.detail(0, DetailKind.Command, "$ npm test")])]);
    const run = Required.of(work.runOf(wake));
    shape();
    const before = [run.messages.length, run.hasEntries, steps.mock.calls.length];
    const kinds = run.entries.map(t => t.kind);

    expect(before).toEqual([2, true, 0]);
    expect([kinds.includes(WorkEntryKind.Command), steps.mock.calls.length]).toEqual([true, 1]);
  });

  it("has no entries for a line that is gone, alone or with the reply that joined it", () => {
    const canJoin = signal(true);
    const wake = HistorySamples.chatWake("m0", 0, null);
    const reply = answer([SampleData.detail(0, DetailKind.Text, "The retry is in.")]);
    const { source, work } = rowsOf([wake, reply], canJoin);
    const run = Required.of(work.runOf(wake));
    const joined = Required.of(work.lineWith(reply));
    const before = [run.entries.length > 0, joined.entries.length > 0];
    canJoin.set(false);
    const apart = joined.entries;
    source.removeFrom(0);

    expect([before, apart, run.entries]).toEqual([[true, true], [], []]);
  });

  it("opens and closes an entry of a line, opens a line's entries for its message, and nothing for a message outside every line", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const { work } = rowsOf([wake, plain]);
    const run = work.runOf(wake);
    const entry = run?.entries[0];
    const read: boolean[] = [];
    if (Object.isNull(run) || Object.isUndefined(entry))
      throw new Error("The wake has no line.");
    work.show(plain);
    read.push(work.isEntryOpen(entry));
    work.toggleEntry(entry, [entry]);
    read.push(work.isEntryOpen(entry));
    work.toggleEntry(entry, [entry]);
    read.push(work.isEntryOpen(entry));
    work.show(wake);

    expect([work.runOf(plain), ...read, work.isEntryOpen(entry), work.isOpen(run)]).toEqual([null, false, true, false, true, true]);
    expect([work.isUnderLine(plain), work.isLineOpenOver(plain)]).toEqual([false, false]);
  });

  it("puts a reply on a line by the message it answers, also across messages it doesn't hold, and keeps a line as it is while other messages change", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const answerAt = (sequence: number, inReplyTo: string): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.Provider, inReplyTo,
      MessageStatus.Completed, SendSteps.sent(0, "Dan"), SampleData.provenance, at, at, at, [], "lead", "Lead", [], null);
    const source = new ConversationHistorySource(new MessagePage([wake, answerAt(9, "m0"), answerAt(12, "m13"), answerAt(15, "m99")], false, false, 20),
      () => Promise.resolve([]));
    const { work } = new SourceRows(source, new SourceChoices(), store, TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)),
      () => false, t => FormatterService.wakeReceivedOf(t), () => [], () => true, () => false);
    const lines = [0, 9, 12, 15].map(t => work.runOf(Required.of(source.heldAt(t))));
    source.upsert(new Message("m13", "c3", 13, MessageAuthor.User, null, MessageStatus.Completed, [], null, at, null, at));

    expect(lines.map(t => Object.isNull(t))).toEqual([false, false, true, true]);
    expect([work.runOf(answerAt(9, "m0")) === lines[1], work.runOf(answerAt(12, "m13"))]).toEqual([true, null]);
    expect(work.isUnderLine(answerAt(18, "m0"))).toBe(false);
    expect(work.runOf(new Message("gone", "c3", 18, MessageAuthor.User, null, MessageStatus.Completed, [], null, at, null, at))).toBeNull();
  });

  it("has no requests and no reply that holds them for a message the history doesn't have", () => {
    const { work } = rowsOf([plain]);
    const gone = new Message("gone", "c3", 18, MessageAuthor.Provider, "m0", MessageStatus.Completed, [], SampleData.provenance, at, at, at);

    expect([work.requestsIn(gone), work.holderOf(gone)]).toEqual([[], null]);
  });

  it("keeps a step's open state with its reply once the reader opens or closes it, and has none before", () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const wake = HistorySamples.chatWake("m0", 0, null);
    const { work } = rowsOf([wake, answer(SendSteps.sent(0, "Dan"), MessageStatus.Running)]);
    const entries = work.lineOf(wake)?.entries ?? [];
    const entry = Required.of(entries.find(t => t.kind === WorkEntryKind.To));
    const kept = new Map<string, MessageControlState>();
    vi.spyOn(store, "messageControlsOf").mockImplementation((_, id) => kept.get(id) ?? null);
    vi.spyOn(store, "rememberMessageControls").mockImplementation((id, controls) => {
      kept.set(id, controls);
    });
    const before = work.expansionOf(entry);
    const seen = [true, false].map(() => {
      work.toggleEntry(entry, entries);
      return [[...Required.of(work.expansionOf(entry)).activity()], work.choices.opens("m1"), kept.get("m1")?.opensSteps(true)];
    });

    expect([before, ...seen]).toEqual([null, [[0], true, true], [[], false, false]]);
  });

  it("lists the messages steered into a line's message after its own entries", () => {
    vi.spyOn(store, "steersOf").mockImplementation(t => t === "m0" ? [HistorySamples.chatWake("s1", 5, null)] : []);
    const wake = HistorySamples.chatWake("m0", 0, null);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => t.key)).toEqual(["m0:from:0", "s1:from:0"]);
  });

  it("holds how an unfinished reply ended as its entry's whole text, above what it wrote, so a long reason can be opened, and says when a finished one wrote nothing", () => {
    const wake = HistorySamples.chatWakeOf("m0", 0, [{ name: "Bob", status: MessageStatus.Failed, text: null, ending: "failed: The disk is full", reason: "The disk is full" },
      { name: "Carol", status: MessageStatus.Cancelled, text: "Half done.", ending: "was stopped by the person", stop: "s1", stoppedBy: null }, { name: "Dave", status: MessageStatus.Failed, text: null },
      { name: "Eve", status: MessageStatus.Completed, text: null }]);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => [t.lead, t.rest, t.text, t.isOpenable, t.isWhole])).toEqual([
      ["Bob", "Failed: The disk is full", "Failed: The disk is full", true, true],
      ["Carol", "Stopped by you", "Stopped by you\n\nHalf done.", true, false],
      ["Dave", "Failed", null, false, true],
      ["From Eve", "Eve replied without text.", null, false, true]]);
  });

  it("counts the chats that never answered a wake in its line", () => {
    const wake = HistorySamples.sentWake("m0", 0, "Woken.", { wakeChats: [{ wakeChatId: "c1", count: 2, wakeEnd: ProtocolResources.wakeLostEnd },
      { wakeChatId: "c4", count: 1, wakeEnd: ProtocolResources.wakeChatDeletedEnd }] }, []);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => t.lead)).toEqual([Resources.formatNoReplyChats(2)]);
  });

  it("lists a reminder with its time in the person's format, why it started no reply and its own words", () => {
    const due = new Date(new Date(at).setHours(13, 3)).toISOString();
    const wake = HistorySamples.sentWake("m0", 0, "Woken.", { wakeEnd: ProtocolResources.wakeNotStartedEnd,
      wakeTask: { kind: ProtocolResources.wakeReminderTask, name: due, ending: "its provider is turned off", text: "Check the runs." } }, []);
    const { work } = rowsOf([wake]);

    expect(work.runOf(wake)?.entries.map(t => [t.kind, t.lead, t.rest, t.text]))
      .toEqual([[WorkEntryKind.Notice, "Reminder for 1:03 PM · Not started: its provider is turned off", "", "Check the runs."]]);
    TimeFormatService.register(context);
    context.changeSetting("desktop.timeFormat", "HH:mm");
    expect(work.runOf(wake)?.entries[0]?.lead).toBe("Reminder for 13:03 · Not started: its provider is turned off");
  });

  it("lists a message that reached no one with both names and nothing to open", () => {
    const wake = HistorySamples.sentWake("m0", 0, "Told.", { ...unreached, [ProtocolResources.wakeReplyField]: "r1" }, []);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => [t.kind, t.lead, t.rest, t.text]))
      .toEqual([[WorkEntryKind.Notice, "Told Bob that its message didn't reach Alice", "", null]]);
  });

  it("says a message didn't arrive, and not that its teammate was told, when no turn started", () => {
    const wake = HistorySamples.sentWake("m0", 0, "Told.", unreached, []);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => [t.kind, t.lead, t.rest, t.text]))
      .toEqual([[WorkEntryKind.Notice, "A message from Bob didn't reach Alice", "", null]]);
  });

  it("says who got no answer from a teammate that didn't start, also when no turn could start", () => {
    const unanswered = { wakeTask: { kind: ProtocolResources.wakeUnreachedTask, name: "Bob", ending: ProtocolResources.wakeUnansweredEnd, text: null, teammateName: "Alice" } };
    const told = HistorySamples.sentWake("m0", 0, "Told.", { ...unanswered, [ProtocolResources.wakeReplyField]: "r1" }, []);
    const untold = HistorySamples.sentWake("m0", 0, "Told.", unanswered, []);

    expect([told, untold].map(t => rowsOf([t]).work.runOf(t)?.entries.map(u => u.lead))).toEqual([["Alice got no answer from Bob"], ["Alice got no answer from Bob"]]);
  });

  it("names who a message from another chat went to in a chat with a team, and only who it is from in a chat without one", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const reply = answer([SampleData.detail(0, DetailKind.Text, "Both know.")]);
    const name = TestBed.inject(FormatterService).authorLabel(reply, store.kinds(), store.providers());
    const alone = rowsOf([wake, reply]).work.runOf(wake)?.entries[0]?.lead;
    vi.spyOn(store, "membersOf").mockReturnValue([new ChatMember("c3", "lead", "t", null, false), new ChatMember("c3", "bob", "t", null, false)]);

    expect([alone, rowsOf([wake, reply]).work.runOf(wake)?.entries[0]?.lead]).toEqual([Resources.formatReplyFrom("Bob"), Resources.formatNamesTo("Bob", [name])]);
  });

  it("names who sent a message in a chat with a team, and only who it went to in a chat without one", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const reply = answer(SendSteps.sent(0, "Dan"));
    const name = TestBed.inject(FormatterService).authorLabel(reply, store.kinds(), store.providers());
    const leads = (): readonly string[] => rowsOf([wake, reply]).work.lineOf(wake)?.entries.filter(t => t.kind === WorkEntryKind.To).map(t => t.lead) ?? [];
    const alone = leads();
    vi.spyOn(store, "membersOf").mockReturnValue([new ChatMember("c3", "lead", "t", null, false), new ChatMember("c3", "bob", "t", null, false)]);

    expect([alone, leads()]).toEqual([[Resources.formatSentNames(["Dan"])], [Resources.formatNamesTo(name, ["Dan"])]]);
  });

  it("names a teammate for a wake that carries no sender", () => {
    const sent = HistorySamples.sentWake("m0", 0, "Woken.", HistorySamples.wakeEnded(ProtocolResources.wakeLostEnd, "c2"), []);
    const wake = new Message(sent.id, sent.chatId, sent.sequence, sent.author, null, sent.status, sent.details, null, at, null, at, [], null, null, [], null);

    expect(rowsOf([wake]).work.runOf(wake)?.entries.map(t => [t.lead, t.rest])).toEqual([[Resources.formatReplyFrom(Resources.wakeTeammateName), Resources.wakeLostText]]);
  });

  it("says a reply waits for its turn when the message it answers isn't loaded", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const waiting = new Message("m1", "c3", 1, MessageAuthor.Provider, "q9", MessageStatus.Pending, [new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake" }, at)],
      SampleData.provenance, at, null, null, [], "lead", "Lead", [], null);

    expect(rowsOf([wake, waiting]).work.runOf(wake)?.waiting.map(t => t.entry.lead)).toEqual([Resources.waitingForTurnLabel]);
  });

  it("ends in waiting messages only when its last row is a line that shows them", () => {
    const wake = HistorySamples.chatWake("m0", 0, null);
    const waiting = new Message("m1", "c3", 1, MessageAuthor.Provider, "q9", MessageStatus.Pending, [new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake" }, at)],
      SampleData.provenance, at, null, null, [], "lead", "Lead", [], null);
    const rows = rowsOf([wake, waiting]);
    const run = Required.of(rows.work.runOf(wake));
    const text = rowsOf([new Message("m2", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Hello")], null, at, null, at)]);

    const folded = rows.endsInWaiting("m0");
    rows.work.toggleWaiting(run.waiting);

    expect([folded, rows.endsInWaiting("m0"), rows.endsInWaiting("m9"), rows.endsInWaiting(undefined), text.endsInWaiting("m2")]).toEqual([false, true, false, false, false]);
  });

  it.each([true, false])("leaves the steps and the texts of a reply with something to read to its own row, with only the last text shown %s", isLastTextOnly => {
    context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
    const wake = HistorySamples.chatWake("m0", 0, null);
    const reply = answer([SampleData.detail(0, DetailKind.Text, "Looking."), new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash" }, at),
      SampleData.detail(2, DetailKind.Text, "Both know.")]);

    expect(rowsOf([wake, reply]).work.lineOf(wake)?.entries.map(t => t.key)).toEqual(["m0:from:0"]);
  });

  it("puts a reply that starts quietly after a teammate's reply on a line, and shows one that already carries a picture", () => {
    const asked = new Message("m0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Draw the map.")], null, at, null, at);
    const done = new Message("m1", "c3", 1, MessageAuthor.Provider, "m0", MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Done.")],
      SampleData.provenance, at, at, at, [], "lead", "Lead", [], null);
    const starting = (attachments: readonly MessageAttachment[]): Message => new Message("m2", "c3", 2, MessageAuthor.Provider, "m1", MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake" }, at)], SampleData.provenance, at, at, null, attachments, "lead", "Lead", [], null);
    const read = [[], [new MessageAttachment("map.png", "image/png", 5, "D:/data/map.png")]].map(attachments => {
      const reply = starting(attachments);
      const rows = rowsOf([asked, done, reply]);
      return [rows.isWork(reply), rows.isEmptyReply(reply), rows.hides(reply) || rows.isFolded(reply)];
    });

    expect(read).toEqual([[true, true, true], [false, false, false]]);
  });
});
