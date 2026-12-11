/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HopLimitSetting } from "@noldova/teamrun.runtime";

import { ChangingSettings } from "../fixtures/changing-settings.fixture.js";

@TestClass
export class HopLimitSettingTests {
  @TestMethod
  public readsTheTeammateHandOffLimitAtEachCallUnlimitedAsNoLimitAndStartsNoOneOnAValueThatIsNotANumber(): void {
    const settings = new ChangingSettings(4);
    const read = HopLimitSetting.readerOf(settings);

    Assert.areEqual(0, settings.reads.length);
    Assert.areEqual(4, read());
    settings.value = 0;
    Assert.areEqual(0, read());
    settings.value = 7;
    Assert.areEqual(7, read());
    settings.value = null;
    Assert.areEqual(Number.POSITIVE_INFINITY, read());
    settings.value = "4";
    Assert.areEqual(0, read());
    Assert.areEqual("teamrun.chainHopLimit,teamrun.chainHopLimit,teamrun.chainHopLimit,teamrun.chainHopLimit,teamrun.chainHopLimit", settings.reads.join(","));
  }

  @TestMethod
  public readsTheChainTurnLimitAtEachCallAndStartsNoOneOnAValueThatIsNotANumber(): void {
    const settings = new ChangingSettings(50);
    const read = HopLimitSetting.turnsReaderOf(settings);

    Assert.areEqual(0, settings.reads.length);
    Assert.areEqual(50, read());
    settings.value = 3;
    Assert.areEqual(3, read());
    settings.value = null;
    Assert.areEqual(0, read());
    Assert.areEqual("teamrun.chainTurnLimit,teamrun.chainTurnLimit,teamrun.chainTurnLimit", settings.reads.join(","));
  }
}
