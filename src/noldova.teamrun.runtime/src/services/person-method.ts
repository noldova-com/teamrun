/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";
import type { QuietTime } from "@noldova/teamrun.core";

export class PersonMethod implements IMethodHandler {
  private readonly method: IMethodHandler;
  private readonly quiet: QuietTime;

  public constructor(method: IMethodHandler, quiet: QuietTime) {
    this.method = method;
    this.quiet = quiet;
  }

  public handleAsync(request: RequestContext): Promise<JsonValue> {
    return this.quiet.disturbAsync(() => this.method.handleAsync(request));
  }
}
