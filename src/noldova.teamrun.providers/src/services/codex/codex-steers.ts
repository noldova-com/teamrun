/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import type { JsonObject } from "@noldova/context.json";

import { CodexSteer } from "../../models/codex-steer.js";

export class CodexSteers {
  private readonly unread: Map<string, CodexSteer> = new Map();

  public async sendAsync(input: readonly JsonObject[], sendAsync: (id: string) => Promise<void>): Promise<void> {
    const id = randomUUID();
    const answered = sendAsync(id);
    this.unread.set(id, new CodexSteer(input, answered));
    try {
      await answered;
    }
    catch (error) {
      this.unread.delete(id);
      throw error;
    }
  }

  public noteRead(id: string): void {
    this.unread.delete(id);
  }

  public async takeUnreadAsync(): Promise<readonly JsonObject[]> {
    await Promise.allSettled([...this.unread.values()].map(t => t.answered));
    const inputs = [...this.unread.values()].flatMap(t => t.input);
    this.unread.clear();
    return inputs;
  }
}
