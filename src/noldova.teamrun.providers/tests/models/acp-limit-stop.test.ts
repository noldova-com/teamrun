/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { UsageLimit } from "@noldova/teamrun.core";
import { AcpLimitStop } from "@noldova/teamrun.providers";

@TestClass
export class AcpLimitStopTests {
  @TestMethod
  public keepsTheMessageAndItsLimitAndRefusesABlankMessage(): void {
    const limit = new UsageLimit("2026-12-19T22:03:27.000Z");
    const stop = new AcpLimitStop("Individual quota reached.", limit);

    Assert.areEqual("Individual quota reached.", stop.message);
    Assert.isTrue(stop.limit === limit);
    Assert.throws(() => new AcpLimitStop(" ", limit), ArgumentException);
  }
}
