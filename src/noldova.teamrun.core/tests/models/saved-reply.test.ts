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
    const plan = new MessageDetail(1, DetailKind.Plan, "Plan", { steps: [] }, "t");
    const otherPlan = new MessageDetail(1, DetailKind.Plan, "Plan", { steps: [], isDone: true }, "t");

    Assert.isTrue(SavedReplyTests.tellsSame(SavedReplyTests.storedOf([first]), SavedReplyTests.replyOf([first, second])));
    Assert.isFalse(SavedReplyTests.tellsSame(SavedReplyTests.storedOf([first]), SavedReplyTests.replyOf([first, plan])));
    Assert.isTrue(SavedReplyTests.tellsSame(SavedReplyTests.storedOf([first, plan]), SavedReplyTests.replyOf([first, otherPlan])));
    Assert.isFalse(SavedReplyTests.tellsSame(SavedReplyTests.storedOf([first, plan]), SavedReplyTests.replyOf([first, second])));
    Assert.isFalse(SavedReplyTests.tellsSame(SavedReplyTests.storedOf([first]), SavedReplyTests.replyOf([first], "Ada")));
  }

  @TestMethod
  public savesOnlyAPlainStepAloneOnceTheReplyEnded(): void {
    const { first } = SavedReplyTests;
    const note = new MessageDetail(1, DetailKind.Note, "Note", null, "t");
    const text = new MessageDetail(1, DetailKind.Text, "Text", null, "t");
    const plan = new MessageDetail(1, DetailKind.Plan, "Plan", { steps: [] }, "t");
    const otherPlan = new MessageDetail(1, DetailKind.Plan, "Plan", { steps: [], isDone: true }, "t");
    const written = new MessageDetail(1, DetailKind.FileChange, "a.txt", { changes: [{ path: "/work/a.txt" }] }, "t");
    const writtenMore = new MessageDetail(1, DetailKind.FileChange, "a.txt", { changes: [{ path: "/work/a.txt" }, { path: "/work/b.txt" }] }, "t");

    Assert.isTrue(SavedReplyTests.savesAlone([first], [first, note], MessageStatus.Completed));
    Assert.isFalse(SavedReplyTests.savesAlone([first], [first, text], MessageStatus.Completed));
    Assert.isFalse(SavedReplyTests.savesAlone([first, plan], [first, otherPlan], MessageStatus.Completed));
    Assert.isFalse(SavedReplyTests.savesAlone([first, written], [first, writtenMore], MessageStatus.Completed));
    Assert.isFalse(SavedReplyTests.savesAlone([first, plan], [first, note], MessageStatus.Completed));
    Assert.isFalse(SavedReplyTests.savesAlone([first], [first], MessageStatus.Completed));
    Assert.isTrue(SavedReplyTests.savesAlone([first], [first, text], MessageStatus.Running));
  }

  @TestMethod
  public holdsOnlyTheVeryMessageWhoseSaveWasCommitted(): void {
    const reply = SavedReplyTests.replyOf([SavedReplyTests.first]);

    Assert.isFalse(reply.holds(reply.message));
    reply.markStored();
    Assert.isTrue(reply.holds(reply.message));
    Assert.isFalse(reply.holds(SavedReplyTests.replyOf([SavedReplyTests.first]).message));
  }

  private static savesAlone(before: readonly MessageDetail[], after: readonly MessageDetail[], status: MessageStatus): boolean {
    const endedAt = status === MessageStatus.Running ? null : "t";
    const saved = new SavedReply(SavedReplyTests.replyOf(before).message.withStatus(status, endedAt));
    saved.markStored();
    const next = new SavedReply(SavedReplyTests.replyOf(after).message.withStatus(status, endedAt));
    const step = saved.stepTo(next, "now");
    Assert.isNotNull(step);
    return saved.savesStepAlone(next, step);
  }

  private static tellsSame(saved: SavedReply, next: SavedReply): boolean {
    const step = saved.stepTo(next, "now");
    Assert.isNotNull(step);
    return saved.tellsSameAs(next, step);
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
