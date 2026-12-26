/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessageSender, MessageShape, MessageShapes, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ConversationHistorySource's shapes", () => {
  const message = (sequence: number, author: MessageAuthor, texts: readonly (string | null)[], sender: MessageSender | null = null): Message => new Message(`m${sequence}`, "c1", sequence,
    author, null, MessageStatus.Completed, texts.map((t, index) => new MessageDetail(index, Object.isNull(t) ? DetailKind.Note : DetailKind.Text, t ?? "", null, "t")), author === MessageAuthor.Provider ? SampleData.provenance : null, `held ${sequence}`, null, "t",
    [], null, null, [], sender);
  const page = (messages: readonly Message[], count: number): MessagePage => new MessagePage(messages, true, false, count);
  let source: ConversationHistorySource;

  beforeEach(() => {
    source = new ConversationHistorySource(page([
      message(300, MessageAuthor.User, ["Short\nThe longest line"]), message(301, MessageAuthor.Provider, ["Two", null, "texts"]),
      message(302, MessageAuthor.User, ["From another chat"], new MessageSender("c2", null, "Claude"))
    ], 303), () => Promise.resolve([]));
    source.shapes.hold(new MessageShapes(200, Array.from({ length: 100 }, (_, index) => new MessageShape(index === 1 ? "read 201" : null, 7, null))), 303);
  });

  const lengths = (sequence: number): readonly (number | null | undefined)[] => [source.shapeAt(sequence)?.length, source.shapeAt(sequence)?.personLineLength];

  it("takes a held message's own texts, and what was read for any other row", () => {
    expect([300, 301, 302, 250, 150].map(lengths)).toEqual([[22, 16], [9, null], [17, null], [7, null], [undefined, undefined]]);
  });

  it("counts a held message as Core does: letters in every script, lines without their breaks, and no wake as the person's words", () => {
    const own = new MessageSender("c1", null, "Claude");
    const wake = new Message("m305", "c1", 305, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Words", { source: ProtocolResources.chatWakeSource }, "t")], null, "t", null, "t", [], null, null, [], own);
    source.place([message(303, MessageAuthor.Provider, ["Дальше"]), message(304, MessageAuthor.User, ["Short\r\nLonger\r\n"], own), wake]);

    expect([303, 304, 305].map(lengths)).toEqual([[6, null], [15, 6], [5, null]]);
  });

  it("gives the time of a row or of the nearest one before it", () => {
    expect([301, 250, 200, 0].map(t => source.timeNear(t))).toEqual(["held 301", "read 201", null, null]);
  });

  it("forgets what it read of rows that were taken out, moved or read again", () => {
    const kept: (number | undefined)[] = [];
    source.removeFrom(303);
    kept.push(source.shapeAt(250)?.length);
    source.removeFrom(301);
    kept.push(source.shapeAt(250)?.length);
    source.place([message(300, MessageAuthor.User, ["Moved"])]);
    kept.push(source.shapeAt(250)?.length);
    source.refresh(page([], 301));

    expect([...kept, source.shapeAt(250)]).toEqual([7, 7, 7, null]);
  });
});
