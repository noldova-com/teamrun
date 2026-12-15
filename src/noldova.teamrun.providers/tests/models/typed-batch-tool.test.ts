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
    Assert.areEqual(JSON.stringify([false, false, false, true, true, true]), JSON.stringify([{}, { summary: "Waits" }, { actions: [], summary: "Waits" },
      { actions: [{ action: "type", text: "hunter2" }], summary: "Types" }, { actions: "hunter2", summary: "Types" },
      { text: "hunter2" }].map(t => Resources.typedBatchTool.mayCarry(t))));
    Assert.areEqual(JSON.stringify([false, false, false, true, true]), JSON.stringify([{ summary: "Waits" }, { actions: "hunter2" },
      { actions: [], summary: "Waits" }, { actions: [], summary: "Waits", app: "Notes" },
      { actions: "hunter2", summary: "Types" }].map(t => Resources.typedBatchTool.isFitting(t))));
    Assert.areEqual(JSON.stringify(["actions", "summary", "text"]), JSON.stringify(Resources.typedBatchTool.copies));
  }
}
