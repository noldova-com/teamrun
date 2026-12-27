/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, PlanWait, Provenance, RequestedSettings, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class PlanWaitTests {
  private static readonly plan: Message = PlanWaitTests.message("plan", MessageAuthor.Provider, []);

  @TestMethod
  public goesOnAfterAMessageSentIntoThePlansOwnReplyOnly(): void {
    Assert.isTrue(PlanWaitTests.goesOn(MessageAuthor.User, PlanWaitTests.text({ [Resources.steeredIntoField]: "plan" })));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.User, PlanWaitTests.text({ [Resources.steeredIntoField]: "other" })));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.User, PlanWaitTests.text(null)));
  }

  @TestMethod
  public goesOnAfterTeamRunsOwnLineOfSettingsAChangedOrCompactedSessionOrATeammateThatWentAhead(): void {
    for (const source of [Resources.memberSettingsSource, Resources.sessionChangedSource, Resources.sessionCompactedSource,
      Resources.wentAheadSource]) {
      Assert.isTrue(PlanWaitTests.goesOn(MessageAuthor.TeamRun, PlanWaitTests.note({ [Resources.sourceField]: source })));
      Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.Provider, PlanWaitTests.note({ [Resources.sourceField]: source })));
      Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.TeamRun, PlanWaitTests.text({ [Resources.sourceField]: source })));
    }
  }

  @TestMethod
  public goesOnAfterTheWaitingReplyWhoseMessageThePlansOwnReplyReadOnly(): void {
    Assert.isTrue(PlanWaitTests.goesOn(MessageAuthor.Provider, PlanWaitTests.note({ [Resources.readByField]: "plan" })));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.Provider, PlanWaitTests.note({ [Resources.readByField]: "other" })));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.Provider, PlanWaitTests.note(null)));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.TeamRun, PlanWaitTests.note({ [Resources.readByField]: "plan" })));
  }

  @TestMethod
  public goesOnAfterTheResetOfAnotherTeammatesSessionOnly(): void {
    const reset = (teammateId: string | null): MessageDetail => PlanWaitTests.note({ [Resources.sourceField]: Resources.sessionResetSource,
      [Resources.teammateIdField]: teammateId });
    const after = (detail: MessageDetail, plan: Message): boolean =>
      PlanWait.goesOnAfter(PlanWaitTests.message("later", MessageAuthor.TeamRun, [detail]), plan);
    const plan = PlanWaitTests.message("plan", MessageAuthor.Provider, [], "ada");

    Assert.isTrue(after(reset("bob"), plan));
    Assert.isFalse(after(reset("ada"), plan));
    Assert.isFalse(after(reset(null), plan));
    Assert.isFalse(after(reset("bob"), PlanWaitTests.plan));
  }

  @TestMethod
  public endsAfterASessionsResetAndAfterALineThatDoesntSayWhatItIs(): void {
    const payloads: readonly JsonValue[] = [{ [Resources.sourceField]: Resources.sessionResetSource }, { [Resources.sourceField]: 1 }, {}, null,
      [Resources.memberSettingsSource], Resources.memberSettingsSource];
    for (const payload of payloads)
      Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.TeamRun, PlanWaitTests.note(payload)));
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.TeamRun));
    const settings = PlanWaitTests.note({ [Resources.sourceField]: Resources.memberSettingsSource });
    Assert.isFalse(PlanWaitTests.goesOn(MessageAuthor.TeamRun, settings, PlanWaitTests.note(null)));
  }

  private static goesOn(author: MessageAuthor, ...details: readonly MessageDetail[]): boolean {
    return PlanWait.goesOnAfter(PlanWaitTests.message("later", author, details), PlanWaitTests.plan);
  }

  private static message(id: string, author: MessageAuthor, details: readonly MessageDetail[], teammateId: string | null = null): Message {
    const isReply = author === MessageAuthor.Provider;
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(id, "chat", 1, author, null, MessageStatus.Completed, details, isReply ? provenance : null, "t", isReply ? "t" : null, "t", [],
      teammateId, teammateId);
  }

  private static text(payload: JsonValue): MessageDetail {
    return new MessageDetail(0, DetailKind.Text, "text", payload, "t");
  }

  private static note(payload: JsonValue): MessageDetail {
    return new MessageDetail(0, DetailKind.Note, "note", payload, "t");
  }
}
