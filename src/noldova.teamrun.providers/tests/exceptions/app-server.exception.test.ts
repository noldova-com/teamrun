/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Exception } from "@noldova/context.exceptions";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AppServerException, JsonRpcError } from "@noldova/teamrun.providers";

@TestClass
export class AppServerExceptionTests {
  @TestMethod
  public composesTheMessageFromTheMethodAndTheError(): void {
    const error = new JsonRpcError(-32000, "denied", { detail: 1 });

    const exception = new AppServerException("turn/start", error);

    Assert.isInstanceOf(exception, Exception);
    Assert.areEqual("AppServerException", exception.name);
    Assert.areEqual("turn/start: denied (code -32000)", exception.message);
    Assert.areEqual("turn/start", exception.method);
    Assert.areEqual(error, exception.error);
  }

  @TestMethod
  @TestData(-32601, "unknown method", true)
  @TestData(-32600, "Invalid request: unknown variant `turn/start`, expected one of `initialize`", true)
  @TestData(-32600, "Invalid request: unknown variant `fast`, expected `slow`", false)
  @TestData(-32603, "Invalid request: unknown variant `turn/start`", false)
  public tellsAMethodTheServerDoesntKnowFromAnotherRefusal(code: number, message: string, expected: boolean): void {
    Assert.areEqual(expected, new AppServerException("turn/start", new JsonRpcError(code, message, null)).isUnknownMethod);
  }
}
