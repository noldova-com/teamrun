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
import { ErrorCode } from "@noldova/teamrun.protocol";
import { OutsideSendMethod } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

@TestClass
export class OutsideSendMethodTests {
  @TestMethod
  public async answersTheMainProcessThroughItsMethodAndEveryOtherClientThroughItsOutsideHandler(): Promise<void> {
    const answered: RequestContext[] = [];
    const outside: JsonValue[] = [];
    const method = new OutsideSendMethod(RecordingMethod.answering(null, answered), t => {
      outside.push(t.payload);

      return Promise.resolve("marked");
    });

    const own = await method.handleAsync(OutsideSendMethodTests.request(ShellClients.mainProcess, "window"));
    const theirs = [await method.handleAsync(OutsideSendMethodTests.request(ShellClients.commandLine, "terminal")),
      await method.handleAsync(OutsideSendMethodTests.request("module/teamrun", "module"))];

    Assert.areEqual("null,marked,marked", [String(own), ...theirs].join(","));
    Assert.areEqual("terminal,module", outside.join(","));
    Assert.areEqual(JSON.stringify(["window"]), JSON.stringify(answered.map(t => t.payload)));
  }

  @TestMethod
  public async tellsTheOutsideHandlersFailureAndPassesItsOwnMethodFailureOnUnchanged(): Promise<void> {
    const tooLarge = new MethodFailureException(new Failure(FailureCode.FrameTooLarge, "The reply is too large."));

    const errors = [new ServiceException(ErrorCode.NotFound, "Gone", ["w1"]), tooLarge].map(async failure =>
      await new OutsideSendMethod(RecordingMethod.answering(null, []), () => Promise.reject(failure))
        .handleAsync(OutsideSendMethodTests.request(ShellClients.commandLine, null)).then(() => null, (t: unknown) => t));
    const [gone, large] = await Promise.all(errors);

    Assert.areEqual(FailureCode.NotFound, gone instanceof MethodFailureException ? gone.failure.code : gone);
    Assert.isTrue(large === tooLarge);
  }

  private static request(client: string, payload: JsonValue): RequestContext {
    return new RequestContext(client, payload, new AbortController().signal, 1);
  }
}
