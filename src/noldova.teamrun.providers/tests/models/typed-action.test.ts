/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TypedAction } from "@noldova/teamrun.providers";

@TestClass
export class TypedActionTests {
  private static readonly type: TypedAction = new TypedAction("type", "text", [], [], [], ["text"]);
  private static readonly drag: TypedAction = new TypedAction("drag", null, ["button"], ["count"], ["from", "to"], ["to"]);

  @TestMethod
  @TestData("{\"action\":\"drag\",\"to\":[3,4]}", true)
  @TestData("{\"action\":\"drag\",\"to\":\"e5\",\"from\":[1,2],\"button\":\"left\",\"count\":1}", true)
  @TestData("{\"action\":\"move\",\"to\":[3,4]}", false)
  @TestData("{\"to\":[3,4]}", false)
  @TestData("{\"action\":\"drag\",\"from\":[3,4]}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3,4],\"text\":\"hunter2\"}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3,4],\"button\":1}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3,4],\"count\":1.5}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3,4],\"count\":\"1\"}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3]}", false)
  @TestData("{\"action\":\"drag\",\"to\":[3,\"hunter2\"]}", false)
  @TestData("{\"action\":\"drag\",\"to\":3}", false)
  public isWholeOnlyForAnActionOfItsNameWithItsOwnFields(json: string, expected: boolean): void {
    Assert.areEqual(expected, TypedActionTests.drag.isWhole(JSON.parse(json) as JsonObject));
  }

  @TestMethod
  public hidesTheTextOnlyOfAnActionThatTypes(): void {
    const typing = { action: "type", text: "hunter2" };
    const dragging = { action: "drag", to: [3, 4] };

    Assert.isTrue(TypedActionTests.type.isWhole(typing));
    Assert.isFalse(TypedActionTests.type.isWhole({ action: "type", text: 482913 }));
    Assert.areEqual(JSON.stringify([true, false, false]),
      JSON.stringify([TypedActionTests.type.isTyping(typing), TypedActionTests.type.isTyping(dragging), TypedActionTests.drag.isTyping(dragging)]));
    Assert.areEqual(JSON.stringify([{ action: "type", text: "••••••••" }, dragging, dragging]),
      JSON.stringify([TypedActionTests.type.hide(typing), TypedActionTests.type.hide(dragging), TypedActionTests.drag.hide(dragging)]));
    Assert.areEqual("hunter2", typing.text);
  }
}
