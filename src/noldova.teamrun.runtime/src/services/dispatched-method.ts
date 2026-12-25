/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, type RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { RequestDispatcher } from "@noldova/teamrun.core";
import { Request, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import type { ServiceResponseInfo } from "@noldova/teamrun.services";

import { Resources } from "../resources.js";
import { HeldRuntime } from "./held-runtime.js";
import { WireContent } from "./wire-content.js";

export class DispatchedMethod implements IMethodHandler {
  private static readonly CODES: readonly FailureCode[] = Object.values(FailureCode);

  private readonly method: string;
  private readonly dispatcher: RequestDispatcher;
  private readonly held: HeldRuntime;

  public constructor(method: string, dispatcher: RequestDispatcher, held: HeldRuntime = new HeldRuntime()) {
    this.method = method;
    this.dispatcher = dispatcher;
    this.held = held;
  }

  public async handleAsync(context: RequestContext): Promise<JsonValue> {
    const response = await this.held.answerAsync(this.method,
      () => this.dispatcher.dispatch(new Request(Resources.requestId, this.method, context.payload), context.signal));
    if (!Object.isNull(response.info))
      throw new MethodFailureException(DispatchedMethod.toFailure(response.info));
    return this.held.measure(this.method, () => DispatchedMethod.replyOf(this.method, context.payload, response.payload));
  }

  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue {
    const reply = WireContent.replyOf(method, payload, result);
    const length = WireContent.lengthOf(reply);
    const limit = ProtocolResources.frameLength - Resources.frameMargin;
    if (length > limit)
      throw new MethodFailureException(new Failure(FailureCode.FrameTooLarge, Resources.formatReplyTooLarge(method, length, limit),
        { [Resources.errorField]: FailureCode.FrameTooLarge, [Resources.argumentsField]: [method] }));
    return reply;
  }

  public static failureOf(error: unknown): MethodFailureException {
    return new MethodFailureException(DispatchedMethod.toFailure(RequestDispatcher.describe(error)));
  }

  private static toFailure(info: ServiceResponseInfo): Failure {
    const code = DispatchedMethod.CODES.find(t => t === info.name) ?? FailureCode.Internal;
    return new Failure(code, info.message, { [Resources.errorField]: info.name, [Resources.argumentsField]: [...info.arguments] });
  }
}
