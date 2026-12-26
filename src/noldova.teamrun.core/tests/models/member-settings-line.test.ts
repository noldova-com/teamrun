/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MemberSettingsLine, OfferedChoice } from "@noldova/teamrun.core";
import { ChatMemberSettings, DetailKind, Harness, type MessageDetail, ModelNames, Teammate } from "@noldova/teamrun.protocol";

@TestClass
export class MemberSettingsLineTests {
  private static readonly teammate: Teammate = new Teammate("t1", "Ana", null, "p1", Harness.Provider, null, null, "t", "t");
  private static readonly provider: string = "Work · Claude Code";

  @TestMethod
  public saysThatTheTeammateIsBackOnTheDefaultModelOfTheChatsProvider(): void {
    const detail = MemberSettingsLineTests.detailOf(new ChatMemberSettings(null, null, null, "p2"), MemberSettingsLineTests.provider, false);

    Assert.areEqual(DetailKind.Note, detail.kind);
    Assert.areEqual("You changed Ana to the default model of Work · Claude Code in this chat.", detail.text);
    Assert.areEqual('{"source":"memberSettings","teammateId":"t1","teammateName":"Ana","byTeammateId":null,"byName":null,'
      + '"settings":{"model":null,"effort":null,"speed":null,"providerId":"p2"},"names":{"model":null,"effort":null,"speed":null},'
      + '"defaultOf":"Work · Claude Code"}', JSON.stringify(detail.payload));
  }

  @TestMethod
  public namesTheProviderAsTheOneMovedToOnlyWhenTheTeammateMoved(): void {
    const chosen = new ChatMemberSettings("opus", null, null, "p2");
    const [moved, kept] = [MemberSettingsLineTests.detailOf(chosen, MemberSettingsLineTests.provider, true),
      MemberSettingsLineTests.detailOf(chosen, MemberSettingsLineTests.provider, false)];
    const plain = MemberSettingsLineTests.detailOf(new ChatMemberSettings(null, null, null, "p2"), MemberSettingsLineTests.provider, true);

    Assert.areEqual("You changed Ana to Work · Claude Code with opus in this chat.", moved.text);
    Assert.areEqual("You set Ana's model opus for this chat.", kept.text);
    Assert.areEqual("You changed Ana to Work · Claude Code in this chat.", plain.text);
    Assert.areEqual("true,false,true", [moved, kept, plain].map(t => JSON.stringify(t.payload).endsWith('"provider":"Work · Claude Code"}')).join(","));
    Assert.isFalse([moved, kept, plain].some(t => JSON.stringify(t.payload).includes("defaultOf")));
  }

  @TestMethod
  public saysThatTheTeammateIsBackOnItsOwnSettingsAndWhoChangedThem(): void {
    const detail = new MemberSettingsLine(MemberSettingsLineTests.teammate, "t2", "Ben", null, null, true).toDetail("t");

    Assert.areEqual("Ben changed Ana back to their own settings in this chat.", detail.text);
    Assert.areEqual('{"source":"memberSettings","teammateId":"t1","teammateName":"Ana","byTeammateId":"t2","byName":"Ben","settings":null,"provider":null}',
      JSON.stringify(detail.payload));
  }

  private static detailOf(settings: ChatMemberSettings, provider: string, isMoved: boolean): MessageDetail {
    return new MemberSettingsLine(MemberSettingsLineTests.teammate, null, null, new OfferedChoice(settings, null, new ModelNames([])), provider, isMoved)
      .toDetail("t");
  }
}
