/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import { QuietTime, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { PersonMethod } from "@noldova/teamrun.runtime";

class HeldMethod implements IMethodHandler {
  public readonly answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
  public request: RequestContext | null = null;

  public handleAsync(request: RequestContext): Promise<JsonValue> {
    this.request = request;
    return this.answer.promise;
  }
}

@TestClass
export class PersonMethodTests {
  private static readonly REQUEST: RequestContext = new RequestContext("tests", null, new AbortController().signal, 1);

  @TestMethod
  public async answersThroughItsHandlerAndIsQuietOnlyAWhileAfterTheAnswer(): Promise<void> {
    const timer = new ManualTimer();
    const quiet = new QuietTime(timer, timer);
    const handler = new HeldMethod();

    const asked = new PersonMethod(handler, quiet).handleAsync(PersonMethodTests.REQUEST);
    const waiting = quiet.whenQuietAsync(new AbortController().signal);
    const pendingWhileItRuns = timer.pending;
    handler.answer.resolve({ answered: true });
    const answer = await asked;
    timer.advance(Resources.quietMilliseconds);
    await waiting;

    Assert.areEqual("{\"answered\":true}", JSON.stringify(answer));
    Assert.isTrue(handler.request === PersonMethodTests.REQUEST);
    Assert.areEqual(1, pendingWhileItRuns);
    Assert.areEqual(1, timer.begun);
  }

  @TestMethod
  public async rethrowsItsHandlersFailure(): Promise<void> {
    const timer = new ManualTimer();
    const handler = new HeldMethod();
    const failure = new Error("The read failed.");
    handler.answer.reject(failure);

    const thrown = await Assert.throwsAsync(() => new PersonMethod(handler, new QuietTime(timer, timer)).handleAsync(PersonMethodTests.REQUEST), Error);

    Assert.isTrue(thrown === failure);
  }
}
