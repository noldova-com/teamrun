/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { IssuesSettleParams } from "@noldova/teamrun.protocol";

@TestClass
export class IssuesSettleParamsTests {
  @TestMethod
  public readsBackWhatItWritesAndRefusesABlankText(): void {
    Assert.areEqual("{\"host\":\"github.com\",\"path\":\"noldova-com/app\",\"numbers\":[1,2]}",
      JSON.stringify(IssuesSettleParams.fromJson(new IssuesSettleParams("github.com", "noldova-com/app", [1, 2]).toJson()).toJson()));
    Assert.throws(() => new IssuesSettleParams(" ", "o/r", []), ArgumentException);
    Assert.throws(() => new IssuesSettleParams("h", " ", []), ArgumentException);
  }
}
