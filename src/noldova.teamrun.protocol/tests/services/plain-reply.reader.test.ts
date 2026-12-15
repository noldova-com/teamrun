/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, PlainReplyReader, Provenance,
  RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class PlainReplyReaderTests {
  private static readonly wake: MessageDetail = PlainReplyReaderTests.detail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" });

  @TestMethod
  public readsTheTextOfAReplyWithNothingButTextAndThinking(): void {
    const thought = PlainReplyReaderTests.detail(1, DetailKind.Reasoning, "Is it done?");
    const texts = [PlainReplyReaderTests.detail(2, DetailKind.Text, " All done. "), PlainReplyReaderTests.detail(3, DetailKind.Text, "Tests pass.")];

    Assert.areEqual(JSON.stringify(["", "", "All done. \n\nTests pass."]), JSON.stringify([PlainReplyReaderTests.textOf([]),
      PlainReplyReaderTests.textOf([PlainReplyReaderTests.wake, thought]), PlainReplyReaderTests.textOf([PlainReplyReaderTests.wake, thought, ...texts])]));
  }

  @TestMethod
  public readsNoTextFromAReplyWithSomethingElseToShow(): void {
    const files = PlainReplyReaderTests.detail(1, DetailKind.FileChange, "Edited", { source: "workingTree", changes: [{ path: "a.ts", kind: "update" }] });
    const shown = [PlainReplyReaderTests.detail(1, DetailKind.Command, "> ls"), PlainReplyReaderTests.detail(1, DetailKind.Error, "It failed."),
      PlainReplyReaderTests.detail(1, DetailKind.Note, "Handed off."), new MessageDetail(1, DetailKind.Reasoning, "Helper", null, "t", 0),
      PlainReplyReaderTests.detail(1, DetailKind.Note, "Not compared.", { source: "workingTree", changesNote: true }), files];

    Assert.areEqual(shown.map(() => "null").join(), shown.map(t => String(PlainReplyReaderTests.textOf([PlainReplyReaderTests.wake, t]))).join());
    Assert.areEqual("", PlainReplyReaderTests.textOf([PlainReplyReaderTests.detail(1, DetailKind.Note, "Not compared.",
      { source: "workingTree", changesNote: true, repeated: true })]));
  }

  @TestMethod
  public readsNoTextFromAMessageThatIsNoWholeFinishedReply(): void {
    const reader = new PlainReplyReader();
    const picture = new MessageAttachment("picture.png", "image/png", 4, "images/picture.png");

    Assert.areEqual("null,null,null", [PlainReplyReaderTests.reply([], MessageStatus.Failed),
      PlainReplyReaderTests.reply([], MessageStatus.Completed, MessageAuthor.User),
      PlainReplyReaderTests.reply([], MessageStatus.Completed, MessageAuthor.Provider, [picture])].map(t => String(reader.textOf(t))).join());
  }

  @TestMethod
  public tellsAWakesReplyThatSaysNothing(): void {
    const reader = new PlainReplyReader();
    const dot = PlainReplyReaderTests.detail(1, DetailKind.Text, ".");
    const { wake } = PlainReplyReaderTests;
    const received = PlainReplyReaderTests.detail(1, DetailKind.Note, "Bob finished.", { source: "wakeReceived" });
    const replies = [[wake], [wake, dot], [dot], [], [wake, received], [wake, PlainReplyReaderTests.detail(1, DetailKind.Command, "> ls")]]
      .map(t => PlainReplyReaderTests.reply(t));

    Assert.areEqual("true,false,false,false,false,false", replies.map(t => reader.isQuietWake(t, new Set(), false)).join());
    Assert.areEqual("true,true,false,false,false,false", replies.map(t => reader.isQuietWake(t, new Set(["."]), false)).join());
    Assert.areEqual("false,false,false,false,false,false", replies.map(t => reader.isQuietWake(t, new Set(["."]), true)).join());
  }

  @TestMethod
  public tellsAReplyThatSaysNothingWhateverStartedIt(): void {
    const reader = new PlainReplyReader();
    const replies = [[], [PlainReplyReaderTests.detail(1, DetailKind.Text, ".")], [PlainReplyReaderTests.detail(1, DetailKind.Text, "All done.")]]
      .map(t => PlainReplyReaderTests.reply(t));

    Assert.areEqual("true,false,false", replies.map(t => reader.saysNothing(t, new Set(), false)).join());
    Assert.areEqual("true,true,false", replies.map(t => reader.saysNothing(t, new Set(["."]), false)).join());
    Assert.areEqual("false,false,false", replies.map(t => reader.saysNothing(t, new Set(["."]), true)).join());
  }

  private static textOf(details: readonly MessageDetail[]): string | null {
    return new PlainReplyReader().textOf(PlainReplyReaderTests.reply(details));
  }

  private static detail(sequence: number, kind: DetailKind, text: string, payload: JsonValue = null): MessageDetail {
    return new MessageDetail(sequence, kind, text, payload, "t");
  }

  private static reply(details: readonly MessageDetail[], status: MessageStatus = MessageStatus.Completed, author: MessageAuthor = MessageAuthor.Provider,
    attachments: readonly MessageAttachment[] = []): Message {
    const provenance = author === MessageAuthor.Provider
      ? new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false) : null;
    return new Message("r1", "c1", 1, author, null, status, details, provenance, "t", Object.isNull(provenance) ? null : "t", "t", attachments);
  }
}
