/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { AcpRequestException, FailureDescriber, Resources } from "@noldova/teamrun.providers";

@TestClass
export class FailureDescriberTests {
  @TestMethod
  public describesErrorsAndOtherValues(): void {
    Assert.areEqual("boom", FailureDescriber.describe(new Error("boom")));
    Assert.areEqual("42", FailureDescriber.describe(42));
  }

  @TestMethod
  public addsTheReasonAnAcpErrorCarriesInItsData(): void {
    Assert.areEqual("Invalid params: Session \"s1\" not found", FailureDescriber.describe(new AcpRequestException("Invalid params", -32602, { message: "Session \"s1\" not found" })));
    Assert.areEqual("Session not found", FailureDescriber.describe(new AcpRequestException("Session not found", -32602, { message: "not found" })));
    const unnamed: readonly JsonValue[] = [null, "text", ["a"], {}, { message: 1 }, { message: " " }];
    for (const data of unnamed)
      Assert.areEqual("Invalid params", FailureDescriber.describe(new AcpRequestException("Invalid params", -32602, data)));
    Assert.areEqual("Invalid params", FailureDescriber.describe(new Error("Invalid params")));
  }

  @TestMethod
  public saysWhatAnErrorWithNoMessageCarriesOrThatItGaveNoReason(): void {
    Assert.areEqual("kimi-k3 does not offer the effort \"medium\"",
      FailureDescriber.describe(new AcpRequestException("", -32603, { message: "kimi-k3 does not offer the effort \"medium\"" })));
    Assert.areEqual("Model not available", FailureDescriber.describe(new AcpRequestException(" ", -32603, "Model not available")));
    Assert.areEqual("The provider failed without saying why (code -32603).", FailureDescriber.describe(new AcpRequestException("", -32603, { message: " " })));
    Assert.areEqual("The provider failed without saying why.", FailureDescriber.describe(new AcpRequestException("", null)));
    Assert.areEqual(Resources.unexplainedFailure, FailureDescriber.describe(new Error("")));
  }

  @TestMethod
  public putsAnAcpErrorsCodeAfterItsMessageOrTheReasonInPlaceOfItForATurnUnlessItsTextHoldsItAlready(): void {
    Assert.areEqual("Internal error (code -32603): API error (status 402 Payment Required): usage balance exhausted",
      FailureDescriber.describeTurn(new AcpRequestException("Internal error", -32603,
        { message: "API error (status 402 Payment Required): usage balance exhausted" })));
    Assert.areEqual("Internal error (code -32603)", FailureDescriber.describeTurn(new AcpRequestException("Internal error", -32603)));
    Assert.areEqual("Request failed with -32000", FailureDescriber.describeTurn(new AcpRequestException("Request failed with -32000", -32000)));
    Assert.areEqual("Internal error", FailureDescriber.describeTurn(new AcpRequestException("Internal error", null)));
    Assert.areEqual("The provider failed without saying why (code -32603).", FailureDescriber.describeTurn(new AcpRequestException("", -32603)));
    Assert.areEqual("API error (status 402 Payment Required): usage balance exhausted (code -32603)", FailureDescriber.describeTurn(
      new AcpRequestException("", -32603, { message: "API error (status 402 Payment Required): usage balance exhausted" })));
    Assert.areEqual("Model not available (code -32603)", FailureDescriber.describeTurn(new AcpRequestException(" ", -32603, "Model not available")));
    Assert.areEqual("boom", FailureDescriber.describeTurn(new Error("boom")));
  }

  @TestMethod
  public tellsCoresRefusalOfAClosedRunFromOtherFailures(): void {
    Assert.isTrue(FailureDescriber.isClosedRun(Object.assign(new Error("The message is not open."), { info: { name: ErrorCode.Conflict } })));
    Assert.isFalse(FailureDescriber.isClosedRun(Object.assign(new Error("Not found."), { info: { name: ErrorCode.NotFound } })));
    for (const info of [null, "Conflict", {}])
      Assert.isFalse(FailureDescriber.isClosedRun(Object.assign(new Error("boom"), { info })));
    Assert.isFalse(FailureDescriber.isClosedRun(new Error("boom")));
    Assert.isFalse(FailureDescriber.isClosedRun({ info: { name: ErrorCode.Conflict } }));
  }
}
