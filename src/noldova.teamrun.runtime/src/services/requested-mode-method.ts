/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, type RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { MessageSendParams } from "@noldova/teamrun.protocol";

import type { IRaisedModeRefuser } from "../interfaces/i-raised-mode-refuser.js";
import { DispatchedMethod } from "./dispatched-method.js";

export class RequestedModeMethod implements IMethodHandler {
  private readonly method: IMethodHandler;
  private readonly engine: IRaisedModeRefuser;
  private readonly read: (payload: JsonValue) => MessageSendParams | null;
  private readonly outside: ((request: RequestContext) => Promise<JsonValue>) | null;

  public constructor(method: IMethodHandler, engine: IRaisedModeRefuser, read: (payload: JsonValue) => MessageSendParams | null,
    outside: ((request: RequestContext) => Promise<JsonValue>) | null = null) {
    this.method = method;
    this.engine = engine;
    this.read = read;
    this.outside = outside;
  }

  public async handleAsync(request: RequestContext): Promise<JsonValue> {
    if (request.client === ShellClients.mainProcess)
      return await this.method.handleAsync(request);
    const params = this.paramsOf(request.payload);
    try {
      if (!Object.isNull(params))
        await this.engine.refuseRaisedModeAsync(params);
      if (!Object.isNull(this.outside))
        return await this.outside(request);
    }
    catch (error) {
      throw error instanceof MethodFailureException ? error : DispatchedMethod.failureOf(error);
    }
    return await this.method.handleAsync(request);
  }

  private paramsOf(payload: JsonValue): MessageSendParams | null {
    try {
      return this.read(payload);
    }
    catch {
      return null;
    }
  }
}
