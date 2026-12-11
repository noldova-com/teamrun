/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { RequestDispatcher } from "@noldova/teamrun.core";
import { type Request, Resources as ProtocolResources, Response } from "@noldova/teamrun.protocol";
import { ServiceResponseInfo } from "@noldova/teamrun.services";
import { DispatchedMethod } from "@noldova/teamrun.runtime";

@TestClass
export class DispatchedMethodTests {
  @TestMethod
  public async answersWithTheDispatchersPayloadForItsMethod(): Promise<void> {
    const dispatcher = new RecordingDispatcher(Response.success("runtime", [1, 2]));
    const method = new DispatchedMethod("ProjectList", dispatcher);

    const payload = await method.handleAsync(DispatchedMethodTests.context({ any: "payload" }));

    Assert.areEqual("[1,2]", JSON.stringify(payload));
    Assert.areEqual("ProjectList", dispatcher.requests[0]?.method);
    Assert.areEqual("{\"any\":\"payload\"}", JSON.stringify(dispatcher.requests[0]?.payload));
  }

  @TestMethod
  public async passesTheRequestsSignalToTheDispatcher(): Promise<void> {
    const dispatcher = new RecordingDispatcher(Response.success("runtime", null));
    const context = DispatchedMethodTests.context(null);

    await new DispatchedMethod("ProviderSignIn", dispatcher).handleAsync(context);

    Assert.areEqual(1, dispatcher.signals.length);
    Assert.isTrue(dispatcher.signals[0] === context.signal);
  }

  @TestMethod
  public async failsWithDesktopCoresCodeOrInternalAndKeepsTeamRunsErrorInTheDetails(): Promise<void> {
    const known = new DispatchedMethod("ProjectOpen", new RecordingDispatcher(
      Response.failure("runtime", new ServiceResponseInfo("NotFound", "No such project.", ["projectId"]))));
    const unknown = new DispatchedMethod("MessageSend", new RecordingDispatcher(
      Response.failure("runtime", new ServiceResponseInfo("ProviderError", "The provider failed."))));

    const knownFailure = await DispatchedMethodTests.failure(known);
    const unknownFailure = await DispatchedMethodTests.failure(unknown);

    Assert.areEqual(FailureCode.NotFound, knownFailure.failure.code);
    Assert.areEqual("No such project.", knownFailure.failure.message);
    Assert.areEqual("{\"error\":\"NotFound\",\"arguments\":[\"projectId\"]}", JSON.stringify(knownFailure.failure.details));
    Assert.areEqual(FailureCode.Internal, unknownFailure.failure.code);
    Assert.areEqual("{\"error\":\"ProviderError\",\"arguments\":[]}", JSON.stringify(unknownFailure.failure.details));
  }

  @TestMethod
  public async failsAReplyOverTheFrameCapNamingItsMethodAndClipsOneUnderIt(): Promise<void> {
    const large = Array.from({ length: 17 }, () => "x".repeat(1_048_576));
    const over = new DispatchedMethod("ProjectList", new RecordingDispatcher(Response.success("runtime", large)));
    const detail = { sequence: 0, kind: "Text", text: "y".repeat(ProtocolResources.frameLength), payload: null, createdAt: "t" };
    const under = new DispatchedMethod("MessageDetailAdded", new RecordingDispatcher(Response.success("runtime", { messageId: "m1", detail })));

    const failure = await DispatchedMethodTests.failure(over);
    const clipped = await under.handleAsync(DispatchedMethodTests.context(null));

    Assert.areEqual(FailureCode.FrameTooLarge, failure.failure.code);
    Assert.isTrue(failure.failure.message.includes("ProjectList"));
    Assert.areEqual("{\"error\":\"FrameTooLarge\",\"arguments\":[\"ProjectList\"]}", JSON.stringify(failure.failure.details));
    Assert.isTrue(JSON.stringify(clipped).length < ProtocolResources.contentPreviewLength * 2);
  }

  private static failure(method: DispatchedMethod): Promise<MethodFailureException> {
    return Assert.throwsAsync(() => method.handleAsync(DispatchedMethodTests.context(null)), MethodFailureException);
  }

  private static context(payload: { any: string } | null): RequestContext {
    return new RequestContext("tests", payload, new AbortController().signal, 1);
  }
}

class RecordingDispatcher implements RequestDispatcher {
  public readonly requests: Request[] = [];
  public readonly signals: (AbortSignal | undefined)[] = [];
  private readonly response: Response;

  public constructor(response: Response) {
    this.response = response;
  }

  public dispatch(request: Request, signal?: AbortSignal): Promise<Response> {
    this.requests.push(request);
    this.signals.push(signal);
    return Promise.resolve(this.response);
  }
}
