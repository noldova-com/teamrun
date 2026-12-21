/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { IMcpToolHost } from "@noldova/teamrun.protocol";

export class EmptyMcpToolHost implements IMcpToolHost {
  public listToolsAsync(): Promise<readonly JsonObject[]> {
    return Promise.resolve([]);
  }

  public callToolAsync(): Promise<JsonObject> {
    return Promise.resolve({});
  }
}
