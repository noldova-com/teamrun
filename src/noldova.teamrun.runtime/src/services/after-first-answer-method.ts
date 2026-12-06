/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";

export class AfterFirstAnswerMethod implements IMethodHandler {
  private readonly method: IMethodHandler;
  private readonly act: () => void;
  private hasAnswered: boolean = false;

  public constructor(method: IMethodHandler, act: () => void) {
    this.method = method;
    this.act = act;
  }

  public async handleAsync(request: RequestContext): Promise<JsonValue> {
    try {
      return await this.method.handleAsync(request);
    }
    finally {
      if (!this.hasAnswered) {
        this.hasAnswered = true;
        this.act();
      }
    }
  }
}
