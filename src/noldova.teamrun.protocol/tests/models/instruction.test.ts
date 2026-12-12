/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Instruction, InstructionKey } from "@noldova/teamrun.protocol";

@TestClass
export class InstructionTests {
  @TestMethod
  public keepsItsDefaultAndTheEditWithTheDefaultItWasEditedFrom(): void {
    const edited = Instruction.fromJson(new Instruction(InstructionKey.Scratch, "Scratch folder", "Every turn", "Use {scratch folder}.",
      "Keep {scratch folder}.", "Use {scratch folder}.", false, ["scratch folder"]).toJson());

    Assert.areEqual(JSON.stringify({ key: "Scratch", name: "Scratch folder", when: "Every turn", defaultText: "Use {scratch folder}.",
      text: "Keep {scratch folder}.", baseText: "Use {scratch folder}.", locked: false, variables: ["scratch folder"] }), JSON.stringify(edited.toJson()));
    Assert.areEqual("false:true:false", [edited.defaultChanged,
      new Instruction(InstructionKey.Scratch, "Scratch folder", "Every turn", "Write in {scratch folder}.", "Keep {scratch folder}.", "Use {scratch folder}.",
        false, ["scratch folder"]).defaultChanged,
      new Instruction(InstructionKey.Plan, "Plan tool", "Every turn", "Plan.", null, null, false, []).defaultChanged].join(":"));
    Assert.areEqual("$.i.key", Assert.throws(() => Instruction.fromJson({ ...edited.toJson(), key: "Other" }, "$.i"), JsonException).path);
  }

  @TestMethod
  public refusesAnUnknownKeyABlankNameTimeOrDefaultAHalfEditAndALockedEdit(): void {
    Assert.areEqual("key",
      Assert.throws(() => new Instruction("Other" as InstructionKey, "N", "W", "D", null, null, false, []), ArgumentException).parameterName);
    Assert.areEqual("name", Assert.throws(() => new Instruction(InstructionKey.Plan, " ", "W", "D", null, null, false, []), ArgumentException).parameterName);
    Assert.areEqual("when", Assert.throws(() => new Instruction(InstructionKey.Plan, "N", "", "D", null, null, false, []), ArgumentException).parameterName);
    Assert.areEqual("defaultText",
      Assert.throws(() => new Instruction(InstructionKey.Plan, "N", "W", " ", null, null, false, []), ArgumentException).parameterName);
    Assert.areEqual("baseText",
      Assert.throws(() => new Instruction(InstructionKey.Plan, "N", "W", "D", "T", null, false, []), ArgumentException).parameterName);
    Assert.areEqual("baseText",
      Assert.throws(() => new Instruction(InstructionKey.Plan, "N", "W", "D", null, "D", false, []), ArgumentException).parameterName);
    Assert.areEqual("text", Assert.throws(() => new Instruction(InstructionKey.Title, "N", "W", "D", "T", "D", true, []), ArgumentException).parameterName);
  }
}
