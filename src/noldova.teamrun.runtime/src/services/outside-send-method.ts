/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, type RequestContext } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";

import { DispatchedMethod } from "./dispatched-method.js";

export class OutsideSendMethod implements IMethodHandler {
  private readonly method: IMethodHandler;
  private readonly outside: (request: RequestContext) => Promise<JsonValue>;

  public constructor(method: IMethodHandler, outside: (request: RequestContext) => Promise<JsonValue>) {
    this.method = method;
    this.outside = outside;
  }

  public async handleAsync(request: RequestContext): Promise<JsonValue> {
    if (request.client === ShellClients.mainProcess)
      return await this.method.handleAsync(request);
    try {
      return await this.outside(request);
    }
    catch (error) {
      throw error instanceof MethodFailureException ? error : DispatchedMethod.failureOf(error);
    }
  }
}
