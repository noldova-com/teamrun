/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InstructionEditParams, InstructionKey } from "@noldova/teamrun.protocol";

@TestClass
export class InstructionEditParamsTests {
  @TestMethod
  public carriesTheKeyAndTheTextAndRefusesAnUnknownKeyOrABlankText(): void {
    const read = InstructionEditParams.fromJson(new InstructionEditParams(InstructionKey.Plan, "Plan first.").toJson());

    Assert.areEqual(JSON.stringify({ key: "Plan", text: "Plan first." }), JSON.stringify(read.toJson()));
    Assert.areEqual("key", Assert.throws(() => new InstructionEditParams("Other" as InstructionKey, "Plan."), ArgumentException).parameterName);
    Assert.areEqual("text", Assert.throws(() => new InstructionEditParams(InstructionKey.Plan, " "), ArgumentException).parameterName);
  }
}
