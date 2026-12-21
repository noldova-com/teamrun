/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SavedReply } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class SavedReplyTests {
  private static readonly first: MessageDetail = new MessageDetail(0, DetailKind.Text, "One", null, "t");
  private static readonly second: MessageDetail = new MessageDetail(1, DetailKind.Text, "Two", null, "t");

  @TestMethod
  public givesTheOneStepThatWasAddedOrChangedByItsPlace(): void {
    const saved = SavedReplyTests.storedOf([SavedReplyTests.first]);
    const changed = new MessageDetail(0, DetailKind.Text, "Changed", null, "t");

    const added = saved.stepTo(SavedReplyTests.replyOf([SavedReplyTests.first, SavedReplyTests.second]), "now");
    const replaced = saved.stepTo(SavedReplyTests.replyOf([changed]), "now");

    Assert.areEqual(JSON.stringify({ messageId: "m", position: 1, json: JSON.stringify(SavedReplyTests.second.toJson()), updatedAt: "now" }), JSON.stringify(added));
    Assert.areEqual(0, replaced?.position);
    Assert.areEqual(JSON.stringify(changed.toJson()), replaced?.json);
  }

  @TestMethod
  public givesTheReplyWithoutItsStepsWhenNoStepChanged(): void {
    const step = SavedReplyTests.storedOf([SavedReplyTests.first]).stepTo(SavedReplyTests.replyOf([SavedReplyTests.first], "Ada"), "now");

    Assert.areEqual(Resources.headerPosition, step?.position);
    Assert.areEqual(JSON.stringify(SavedReplyTests.replyOf([], "Ada").message.toJson()), step?.json);
  }

  @TestMethod
  public givesNothingWhenTheReplyMustBeWrittenWhole(): void {
    const { first, second } = SavedReplyTests;
    const saved = SavedReplyTests.storedOf([first, second]);
    const other = new MessageDetail(0, DetailKind.Text, "Other", null, "t");
    const last = new MessageDetail(1, DetailKind.Text, "Last", null, "t");

    Assert.isNull(SavedReplyTests.replyOf([first]).stepTo(SavedReplyTests.replyOf([first, second]), "now"));
    Assert.isNull(saved.stepTo(SavedReplyTests.replyOf([first]), "now"));
    Assert.isNull(saved.stepTo(SavedReplyTests.replyOf([first, second, other, last]), "now"));
    Assert.isNull(saved.stepTo(SavedReplyTests.replyOf([other, last]), "now"));
    Assert.isNull(saved.stepTo(SavedReplyTests.replyOf([other, second], "Ada"), "now"));
    Assert.isNull(saved.stepTo(new SavedReply(SavedReplyTests.replyOf([first, second]).message.withStatus(MessageStatus.AwaitingApproval, null)), "now"));
  }

  @TestMethod
  public tellsWhetherTheNextSaveLeavesTheListsTheirAnswers(): void {
    const { first, second } = SavedReplyTests;
    const saved = SavedReplyTests.storedOf([first]);
    const next = SavedReplyTests.replyOf([first, second]);
    const ended = new SavedReply(next.message.withStatus(MessageStatus.Completed, "t"));
    ended.markStored();

    Assert.isTrue(saved.tellsSameAs(next));
    Assert.isFalse(saved.tellsSameAs(SavedReplyTests.replyOf([first, new MessageDetail(1, DetailKind.Plan, "Plan", { steps: [] }, "t")])));
    Assert.isFalse(SavedReplyTests.replyOf([first]).tellsSameAs(next));
    Assert.isFalse(saved.tellsSameAs(ended));
    Assert.isFalse(ended.tellsSameAs(next));
  }

  private static storedOf(details: readonly MessageDetail[]): SavedReply {
    const reply = SavedReplyTests.replyOf(details);
    reply.markStored();
    return reply;
  }

  private static replyOf(details: readonly MessageDetail[], teammateName: string | null = null): SavedReply {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new SavedReply(new Message("m", "c", 1, MessageAuthor.Provider, null, MessageStatus.Running, details, provenance, "t", "t", null, [], teammateName, teammateName));
  }
}
