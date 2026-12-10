/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SharedMcpFailure } from "./shared-mcp-failure.js";

export class ReportedSharedMcpFailures {
  private readonly reported: Map<string, Set<string>> = new Map();

  public add(chatId: string, failure: SharedMcpFailure): boolean {
    const keys = this.reported.get(chatId) ?? new Set<string>();
    this.reported.set(chatId, keys);
    if (keys.has(failure.key))
      return false;
    keys.add(failure.key);
    return true;
  }

  public forget(chatIds: readonly string[]): void {
    for (const chatId of chatIds)
      this.reported.delete(chatId);
  }
}
