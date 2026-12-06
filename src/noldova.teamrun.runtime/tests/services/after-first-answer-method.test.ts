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
import { AfterFirstAnswerMethod } from "@noldova/teamrun.runtime";

class AnsweringMethod implements IMethodHandler {
  private readonly answer: () => Promise<JsonValue>;

  public constructor(answer: () => Promise<JsonValue>) {
    this.answer = answer;
  }

  public handleAsync(_request: RequestContext): Promise<JsonValue> {
    return this.answer();
  }
}

@TestClass
export class AfterFirstAnswerMethodTests {
  private static request(): RequestContext {
    return new RequestContext("tests", null, new AbortController().signal, 1);
  }

  @TestMethod
  public async answersThroughItsHandlerAndRunsTheActionOnceAfterTheFirstAnswer(): Promise<void> {
    const events: string[] = [];
    const handler = new AnsweringMethod(async () => {
      events.push("answered");
      return { answered: events.length };
    });
    const method = new AfterFirstAnswerMethod(handler, () => events.push("acted"));

    const first = await method.handleAsync(AfterFirstAnswerMethodTests.request());
    const second = await method.handleAsync(AfterFirstAnswerMethodTests.request());

    Assert.areEqual("{\"answered\":1}", JSON.stringify(first));
    Assert.areEqual("{\"answered\":3}", JSON.stringify(second));
    Assert.areEqual("answered,acted,answered", events.join(","));
  }

  @TestMethod
  public async runsTheActionAfterAFirstFailureTooAndRethrowsIt(): Promise<void> {
    const events: string[] = [];
    const failure = new Error("The read failed.");
    const handler = new AnsweringMethod(async () => {
      events.push("failed");
      throw failure;
    });
    const method = new AfterFirstAnswerMethod(handler, () => events.push("acted"));

    const first = await method.handleAsync(AfterFirstAnswerMethodTests.request()).then(() => null, (t: unknown) => t);
    const second = await method.handleAsync(AfterFirstAnswerMethodTests.request()).then(() => null, (t: unknown) => t);

    Assert.isTrue(first === failure);
    Assert.isTrue(second === failure);
    Assert.areEqual("failed,acted,failed", events.join(","));
  }
}
