/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReplyStepLimitSetting } from "@noldova/teamrun.runtime";

import { ChangingSettings } from "../fixtures/changing-settings.fixture.js";
import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class ReplyStepLimitSettingTests {
  @TestMethod
  public readsTheStepLimitAtEachCallUnlimitedAsNoneAnd400ForAValueThatIsNotANumber(): void {
    const settings = new ChangingSettings(400);
    const read = ReplyStepLimitSetting.readerOf(settings);

    Assert.areEqual(0, settings.reads.length);
    Assert.areEqual(400, read());
    settings.value = 1200;
    Assert.areEqual(1200, read());
    settings.value = null;
    Assert.isNull(read());
    settings.value = "1200";
    Assert.areEqual(400, read());
    Assert.areEqual("teamrun.replyStepLimit", [...new Set(settings.reads)].join(","));
    Assert.areEqual(4, settings.reads.length);
  }

  @TestMethod
  public startsAt400(): void {
    Assert.areEqual(400, ReplyStepLimitSetting.readerOf(new DeclaredSettings())());
  }
}
