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
import { InstructionKey, InstructionKeyParams } from "@noldova/teamrun.protocol";

@TestClass
export class InstructionKeyParamsTests {
  @TestMethod
  public carriesOneKeyOrNoneAndRefusesAnUnknownKey(): void {
    const pages = InstructionKeyParams.fromJson(new InstructionKeyParams(InstructionKey.Pages).toJson());
    Assert.areEqual(JSON.stringify({ key: "Pages" }), JSON.stringify(pages.toJson()));
    Assert.areEqual(JSON.stringify({ key: null }), JSON.stringify(InstructionKeyParams.fromJson({ key: null }).toJson()));
    Assert.areEqual("key", Assert.throws(() => new InstructionKeyParams("Other" as InstructionKey), ArgumentException).parameterName);
    Assert.areEqual("$.p.key", Assert.throws(() => InstructionKeyParams.fromJson({ key: "Other" }, "$.p"), JsonException).path);
  }
}
