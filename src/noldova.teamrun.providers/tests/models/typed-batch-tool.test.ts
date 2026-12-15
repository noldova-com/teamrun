/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.providers";

@TestClass
export class TypedBatchToolTests {
  @TestMethod
  public findsNoTypedTextInAnInputWithoutAListOfActions(): void {
    Assert.isFalse(Resources.typedBatchTool.isTyping({ actions: "hunter2" }));
    Assert.isTrue(Resources.typedBatchTool.isTyping({ actions: ["a", { action: "type", text: "hunter2" }] }));
    Assert.isNull(Resources.typedBatchTool.textOf());
    Assert.areEqual(JSON.stringify(["actions", "summary", "text"]), JSON.stringify(Resources.typedBatchTool.copies));
  }
}
