/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SharedMcpRefusal } from "./shared-mcp-refusal.js";

export class SharedMcpAccountToken {
  public readonly token: string;
  public readonly refusal: SharedMcpRefusal | null;

  public constructor(token: string, refusal: SharedMcpRefusal | null) {
    this.token = token;
    this.refusal = refusal;
  }
}
