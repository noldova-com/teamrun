/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ServedCall } from "@noldova/teamrun.protocol";

@TestClass
export class ServedCallTests {
  @TestMethod
  public keepsTheCallsToolAndInput(): void {
    const call = new ServedCall("teamrun_send_message", { chat_id: "c1" });

    Assert.areEqual(JSON.stringify(["teamrun_send_message", { chat_id: "c1" }]), JSON.stringify([call.tool, call.input]));
  }

  @TestMethod
  public rejectsABlankTool(): void {
    Assert.areEqual("servedTool", Assert.throws(() => new ServedCall(" ", {}), ArgumentException).parameterName);
  }
}
