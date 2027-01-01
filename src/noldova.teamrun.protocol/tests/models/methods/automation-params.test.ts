/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  Automation, AutomationAgreeParams, AutomationHoldParams, AutomationIdParams, AutomationModeLevel, AutomationRepeat, AutomationRule, AutomationSaveParams,
  AutomationsPayload, AutomationSwitchParams, AutomationTime
} from "@noldova/teamrun.protocol";

@TestClass
export class AutomationParamsTests {
  private static readonly RULE: AutomationRule = new AutomationRule("Morning check", "t1", null, null, "Look at what is new", "ask",
    new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null), null);

  @TestMethod
  public keepsItsValuesOverTheWire(): void {
    const automation = new Automation("a1", AutomationParamsTests.RULE, true, "2026-12-30T09:00:00.000Z", "Ask", null);
    const same = <T extends { toJson(): unknown }>(value: T, read: (json: unknown) => T): boolean =>
      JSON.stringify(read(value.toJson()).toJson()) === JSON.stringify(value.toJson());

    Assert.isTrue(same(new AutomationsPayload([automation], [], true), t => AutomationsPayload.fromJson(t)));
    Assert.isTrue(AutomationsPayload.fromJson(new AutomationsPayload([], [], false, true).toJson()).areAgentsStopped);
    Assert.isTrue(AutomationsPayload.fromJson(new AutomationsPayload([], [], true, false, true).toJson()).isHoldUnsaved);
    Assert.isTrue(AutomationsPayload.fromJson(new AutomationsPayload([], [], true, false, true, true).toJson()).isHoldLostOnClose);
    Assert.isTrue(AutomationsPayload.fromJson(new AutomationsPayload([], [], false, false, false, false, true).toJson()).isHoldUnknown);
    Assert.isTrue(same(new AutomationSaveParams(null, AutomationParamsTests.RULE, null, null), t => AutomationSaveParams.fromJson(t)));
    Assert.isTrue(same(new AutomationSaveParams("a1", AutomationParamsTests.RULE, new AutomationModeLevel("claude", "ask", 1),
      new AutomationModeLevel("claude", null, null)), t => AutomationSaveParams.fromJson(t)));
    Assert.isTrue(same(new AutomationIdParams("a1"), t => AutomationIdParams.fromJson(t)));
    Assert.isTrue(same(new AutomationSwitchParams("a1", false), t => AutomationSwitchParams.fromJson(t)));
    Assert.isTrue(same(new AutomationAgreeParams("a1", "1"), t => AutomationAgreeParams.fromJson(t)));
    Assert.isTrue(same(new AutomationHoldParams(true), t => AutomationHoldParams.fromJson(t)));
  }

  @TestMethod
  public refusesABlankIdAMissingValueAndAnAutomationListedTwice(): void {
    const automation = new Automation("a1", AutomationParamsTests.RULE, true, null, null, null);

    Assert.throws(() => new AutomationSaveParams(" ", AutomationParamsTests.RULE, null, null), ArgumentException);
    Assert.throws(() => new AutomationIdParams(" "), ArgumentException);
    Assert.throws(() => new AutomationSwitchParams(" ", true), ArgumentException);
    Assert.throws(() => new AutomationAgreeParams(" ", "1"), ArgumentException);
    Assert.throws(() => new AutomationAgreeParams("a1", " "), ArgumentException);
    Assert.throws(() => new AutomationsPayload([automation, automation], [], false), ArgumentException);
    Assert.throws(() => AutomationHoldParams.fromJson({}), JsonException);
  }
}
