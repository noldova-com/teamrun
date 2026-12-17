/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessageStatus } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { NoteRows } from "../../../src/app/models/note-rows";
import { SourceChoices } from "../../../src/app/models/source-choices";
import { SourceLabels } from "../../../src/app/models/source-labels";
import { SourceRows } from "../../../src/app/models/source-rows";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { HistorySamples } from "../../fixtures/history-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("NoteRows", () => {
  const at = SampleData.timestamp;
  const asked = (sequence: number): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Add a retry.")], null, at, null, at);
  const replied = (sequence: number, text: string = "Capped it.", inReplyTo: string = "m0"): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.Provider,
    inReplyTo, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], SampleData.provenance, at, at, at);
  const note = (sequence: number, payload: JsonObject): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "The lake detour is marked.", payload, at)], null, at, null, at);
  const waiting = (sequence: number): Message => note(sequence, { source: "wentAhead", chatId: "c2", messageId: "r9", teammateName: "Bob" });
  const handedOff = (sequence: number): Message => HistorySamples.usageReply(`m${sequence}`, sequence, "Bob handed off to Rita: out of usage", true);

  const placesOf = (messages: readonly Message[], hidden: readonly string[] = []): readonly (string | null)[] => {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const store = ChatStoreService.of(context);
    const isTurnHidden = (message: Message): boolean => hidden.includes(message.id);
    const source = new ConversationHistorySource(new MessagePage(messages, (messages[0]?.sequence ?? 0) > 0, false, (messages.at(-1)?.sequence ?? -1) + 1), () => Promise.resolve([]));
    const rows = new NoteRows(new SourceRows(source, new SourceChoices(), store, TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)),
      isTurnHidden, t => FormatterService.wakeReceivedOf(t), () => false, () => [], () => false), isTurnHidden);
    const places = messages.map(t => rows.replyBefore(t)?.id ?? null);

    expect(messages.map(t => rows.linesAfter(t).map(u => u.id))).toEqual(messages.map(t => messages.filter((_, index) => places[index] === t.id).map(u => u.id)));
    return places;
  };

  it("places every waiting line, hand-off for usage and unknown note that follows a reply in that reply, in order", () => {
    expect(placesOf([asked(0), replied(1), waiting(2), handedOff(3), note(4, { source: "laterVersion" }), replied(5), handedOff(6)]))
      .toEqual([null, null, "m1", "m1", "m1", null, "m5"]);
  });

  it("gives a note that follows a person's message, or no message, a row of its own", () => {
    expect(placesOf([waiting(0), asked(1), handedOff(2), waiting(3), replied(4)])).toEqual([null, null, null, null, null]);
  });

  it("leaves a new session, a compacted session and a teammate's settings in rows of their own, and the notes after them too", () => {
    const lines: readonly JsonObject[] = [{ source: "sessionReset", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null }, { source: "sessionCompacted", teammateName: "Bob" },
      { source: "memberSettings", teammateId: "t1", teammateName: "Bob", byTeammateId: null, byName: null, settings: { model: "opus", effort: "high", speed: null } }];

    expect(placesOf(lines.flatMap((t, index) => [replied(3 * index), note(3 * index + 1, t), waiting(3 * index + 2)]))).toEqual(Array.from({ length: 9 }, () => null));
  });

  it("gives a note whose reply isn't held yet a row of its own", () => {
    expect(placesOf([waiting(4), handedOff(5), replied(6)])).toEqual([null, null, null]);
  });

  it("places a note in the reply before it across a hidden row", () => {
    expect([placesOf([asked(0), replied(1), asked(2), waiting(3)], ["m2"])]).toEqual([[null, null, null, "m1"]]);
  });

  it("gives a note after an empty reply a row of its own", () => {
    expect(placesOf([replied(0, "Started."), HistorySamples.chatWake("m1", 1, null), replied(2, "", "m1"), waiting(3)])).toEqual([null, null, null, null]);
  });

  it("reads the note of a hand-off for usage and of TeamRun's own message, and none of a reply", () => {
    expect([handedOff(0), waiting(1), replied(2)].map(t => NoteRows.noteOf(t)?.text ?? null))
      .toEqual(["Bob handed off to Rita: out of usage", "The lake detour is marked.", null]);
  });
});
