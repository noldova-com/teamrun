/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SettingRefusal } from "@noldova/teamrun.core";

@TestClass
export class SettingRefusalTests {
  @TestMethod
  public keepsTheRefusedFieldAndTheReason(): void {
    const refusal = new SettingRefusal("effort", "Kimi K3 doesn't offer the effort medium.");

    Assert.areEqual(JSON.stringify(["effort", "Kimi K3 doesn't offer the effort medium."]), JSON.stringify([refusal.field, refusal.reason]));
  }

  @TestMethod
  public refusesABlankFieldOrReason(): void {
    Assert.areEqual("field", Assert.throws(() => new SettingRefusal(" ", "Why."), ArgumentException).parameterName);
    Assert.areEqual("reason", Assert.throws(() => new SettingRefusal("model", " "), ArgumentException).parameterName);
  }
}
