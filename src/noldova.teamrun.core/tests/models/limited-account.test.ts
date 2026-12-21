/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { LimitedAccount } from "@noldova/teamrun.core";

@TestClass
export class LimitedAccountTests {
  @TestMethod
  public namesAnAccountOrOneOfItsPoolsAndIsInASetByEither(): void {
    const whole = new LimitedAccount("work");
    const pool = new LimitedAccount("work", "gemini");

    Assert.areEqual("work,work/gemini", `${whole.key},${pool.key}`);
    Assert.isNull(whole.pool);
    Assert.areEqual("true,false", [whole.isIn(new Set(["work"])), whole.isIn(new Set(["work/gemini"]))].join(","));
    Assert.areEqual("true,true,false", [pool.isIn(new Set(["work"])), pool.isIn(new Set(["work/gemini"])), pool.isIn(new Set(["work/3p"]))].join(","));
  }
}
