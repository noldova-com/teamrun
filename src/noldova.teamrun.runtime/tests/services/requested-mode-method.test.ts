/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode, ShellClients } from "@noldova/desktop.protocol";
import { MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import { ErrorCode, MessageSendParams, RequestedSettings } from "@noldova/teamrun.protocol";
import { type IRaisedModeRefuser, RequestedModeMethod } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

class ModeCheckingEngine implements IRaisedModeRefuser {
  private readonly checked: string[];
  private readonly refusal: Error | null;

  public constructor(checked: string[], refusal: Error | null) {
    this.checked = checked;
    this.refusal = refusal;
  }

  public refuseRaisedModeAsync(params: MessageSendParams): Promise<void> {
    this.checked.push(params.requested?.mode ?? "none");

    return Object.isNull(this.refusal) ? Promise.resolve() : Promise.reject(this.refusal);
  }
}

@TestClass
export class RequestedModeMethodTests {
  @TestMethod
  public async checksTheRequestedModeOfEveryClientButTheMainProcessBeforeItsMethodAndPassesAPayloadItCantRead(): Promise<void> {
    const checked: string[] = [];
    const answered: RequestContext[] = [];
    const method = RequestedModeMethodTests.wrapped(checked, answered, null);
    const send = new MessageSendParams("c1", "Check the build", new RequestedSettings("fake", null, null, null, "bypass"), "p1").toJson();

    await method.handleAsync(RequestedModeMethodTests.request(ShellClients.mainProcess, send));
    await method.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, send));
    await method.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, { text: 1 }));

    Assert.areEqual(JSON.stringify(["bypass"]), JSON.stringify(checked));
    Assert.areEqual(3, answered.length);
  }

  @TestMethod
  public async refusesARequestCoreRefusesAsUnauthorizedBeforeItsMethodSeesIt(): Promise<void> {
    const checked: string[] = [];
    const answered: RequestContext[] = [];
    const method = RequestedModeMethodTests.wrapped(checked, answered, new ServiceException(ErrorCode.Unauthorized, "Refused", ["fake", "bypass"]));
    const send = new MessageSendParams("c1", "Check the build", new RequestedSettings("fake", null, null, null, "bypass"), "p1").toJson();

    const error = await method.handleAsync(RequestedModeMethodTests.request("module/teamrun", send)).then(() => null, (t: unknown) => t);

    Assert.areEqual(FailureCode.Unauthorized, error instanceof MethodFailureException ? error.failure.code : error);
    Assert.areEqual(JSON.stringify(["bypass"]), JSON.stringify(checked));
    Assert.areEqual(0, answered.length);
  }

  @TestMethod
  public async answersEveryClientButTheMainProcessThroughItsOutsideHandlerOnceTheModePassesWithTheHandlersFailure(): Promise<void> {
    const checked: string[] = [];
    const answered: RequestContext[] = [];
    const outside: JsonValue[] = [];
    const method = RequestedModeMethodTests.wrapped(checked, answered, null, t => {
      outside.push(t.payload);

      return MessageSendParams.fromJson(t.payload).text === "Fail" ? Promise.reject(new ServiceException(ErrorCode.NotFound, "Gone", ["w1"])) : Promise.resolve("marked");
    });
    const send = new MessageSendParams("c1", "Check the build", new RequestedSettings("fake", null, null, null, "acceptEdits"), "p1").toJson();
    const failing = new MessageSendParams("c1", "Fail", new RequestedSettings("fake", null, null), "p1").toJson();

    const own = await method.handleAsync(RequestedModeMethodTests.request(ShellClients.mainProcess, send));
    const theirs = await method.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, send));
    const error = await method.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, failing)).then(() => null, (t: unknown) => t);
    const refused = RequestedModeMethodTests.wrapped([], answered, new ServiceException(ErrorCode.Unauthorized, "Refused", ["fake", "acceptEdits"]), t => {
      outside.push(t.payload);

      return Promise.resolve("marked");
    });
    const unauthorized = await refused.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, send)).then(() => null, (t: unknown) => t);

    Assert.areEqual("null,marked", [String(own), theirs].join(","));
    Assert.areEqual(FailureCode.NotFound, error instanceof MethodFailureException ? error.failure.code : error);
    Assert.areEqual(FailureCode.Unauthorized, unauthorized instanceof MethodFailureException ? unauthorized.failure.code : unauthorized);
    Assert.areEqual(JSON.stringify(["acceptEdits", "none"]), JSON.stringify(checked));
    Assert.areEqual(JSON.stringify([send, failing]), JSON.stringify(outside));
    Assert.areEqual(JSON.stringify([send]), JSON.stringify(answered.map(t => t.payload)));
  }

  @TestMethod
  public async passesTheOutsideHandlersOwnMethodFailureOnUnchangedSoATooLargeReplyStaysFrameTooLarge(): Promise<void> {
    const tooLarge = new MethodFailureException(new Failure(FailureCode.FrameTooLarge, "The reply is too large."));
    const method = RequestedModeMethodTests.wrapped([], [], null, () => Promise.reject(tooLarge));
    const send = new MessageSendParams("c1", "Check the build", new RequestedSettings("fake", null, null), "p1").toJson();

    const error = await method.handleAsync(RequestedModeMethodTests.request(ShellClients.commandLine, send)).then(() => null, (t: unknown) => t);

    Assert.isTrue(error === tooLarge);
  }

  private static wrapped(checked: string[], answered: RequestContext[], refusal: Error | null,
    outside: ((request: RequestContext) => Promise<JsonValue>) | null = null): RequestedModeMethod {
    return new RequestedModeMethod(RecordingMethod.answering(null, answered), new ModeCheckingEngine(checked, refusal), t => MessageSendParams.fromJson(t), outside);
  }

  private static request(client: string, payload: JsonValue): RequestContext {
    return new RequestContext(client, payload, new AbortController().signal, 1);
  }
}
