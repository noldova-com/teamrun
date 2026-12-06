/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WaitingListParams } from "@noldova/teamrun.protocol";

@TestClass
export class WaitingListParamsTests {
  @TestMethod
  public readsAChatAloneOrWithTheIdToReadOnAfter(): void {
    const after = { chatId: "c1", afterId: "w1" };

    Assert.areEqual(JSON.stringify(after), JSON.stringify(WaitingListParams.fromJson(after).toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "c1", afterId: null }), JSON.stringify(WaitingListParams.fromJson({ chatId: "c1" }).toJson()));
    Assert.isNull(new WaitingListParams("c1").afterId);
    Assert.isNull(WaitingListParams.fromJson({ chatId: "c1", afterId: null }).afterId);
  }

  @TestMethod
  public refusesABlankChatOrId(): void {
    Assert.throws(() => new WaitingListParams(String.empty), ArgumentException);
    Assert.throws(() => new WaitingListParams("c1", " "), ArgumentException);
    Assert.throws(() => WaitingListParams.fromJson({ chatId: "c1", afterId: 7 }), JsonException);
  }
}
