/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OfferedChoice } from "@noldova/teamrun.core";
import { ChatMemberSettings, ModelNames, ProviderModel, ProviderSpeed } from "@noldova/teamrun.protocol";

@TestClass
export class OfferedChoiceTests {
  @TestMethod
  public namesTheChosenModelItsEffortAndItsSpeed(): void {
    const choice = new OfferedChoice(new ChatMemberSettings("large", "xhigh", "fast"), "small", OfferedChoiceTests.names());

    Assert.areEqual("Large 5,Extra high,Quick", [choice.model, choice.effort, choice.speed].join(","));
    Assert.areEqual('{"model":"Large 5","effort":"Extra high","speed":"Quick"}', JSON.stringify(choice.toNames()));
    Assert.isFalse(choice.isDefault);
  }

  @TestMethod
  public namesTheEffortAndSpeedAsTheTeammatesOwnModelDoesWithoutAChosenOne(): void {
    const choice = new OfferedChoice(new ChatMemberSettings(null, "xhigh", "fast"), "large", OfferedChoiceTests.names());

    Assert.areEqual('{"model":null,"effort":"Extra high","speed":"Quick"}', JSON.stringify(choice.toNames()));
    Assert.isFalse(choice.isDefault);
  }

  @TestMethod
  public isTheDefaultOnlyWithoutAModelAnEffortAndASpeed(): void {
    const choices = [new ChatMemberSettings(null, null, null, "home"), new ChatMemberSettings("large", null), new ChatMemberSettings(null, "xhigh"),
      new ChatMemberSettings(null, null, "fast")].map(t => new OfferedChoice(t, "large", OfferedChoiceTests.names()));

    Assert.areEqual("true,false,false,false", choices.map(t => t.isDefault).join(","));
    Assert.areEqual('{"model":null,"effort":null,"speed":null}', JSON.stringify(choices[0]?.toNames()));
  }

  @TestMethod
  public namesTheModelsDefaultWhereTheChosenModelHasLevelsOrSpeedsOrNoModelIsChosen(): void {
    const choices = [new ChatMemberSettings("large", null, null, null, true, true), new ChatMemberSettings("small", null, null, null, true, true),
      new ChatMemberSettings("other", null, null, null, true, true), new ChatMemberSettings(null, null, null, null, true, true)]
      .map(t => new OfferedChoice(t, "small", OfferedChoiceTests.names()));

    Assert.areEqual("Large 5 Model default Model default,Small null null,other Model default Model default,null Model default Model default",
      choices.map(t => [t.model, t.effort, t.speed].map(String).join(" ")).join(","));
    Assert.areEqual("false,false,false,false", choices.map(t => t.isDefault).join(","));
  }

  private static names(): ModelNames {
    return new ModelNames([new ProviderModel("small", "Small", "", [], true, null, true),
      new ProviderModel("large", "Large 5", "", ["xhigh"], false, null, true, null, { xhigh: "Extra high" }, [new ProviderSpeed("fast", "Quick")])]);
  }
}
