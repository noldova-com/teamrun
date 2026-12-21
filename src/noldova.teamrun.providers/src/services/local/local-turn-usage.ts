/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ContextUsage, ReplyUsage } from "@noldova/teamrun.protocol";

export class LocalTurnUsage {
  private readonly window: number | null;
  private inputTokens: number = 0;
  private outputTokens: number = 0;

  public constructor(window: number | null) {
    this.window = window;
  }

  public addSummary(promptTokens: number | null, completionTokens: number | null): void {
    this.inputTokens += promptTokens ?? 0;
    this.outputTokens += completionTokens ?? 0;
  }

  public add(promptTokens: number | null, completionTokens: number | null): ReplyUsage | null {
    if (Object.isNull(promptTokens) || Object.isNull(completionTokens))
      return null;
    this.inputTokens += promptTokens;
    this.outputTokens += completionTokens;
    const used = promptTokens + completionTokens;
    const context = Object.isNull(this.window) ? null : new ContextUsage(used, Math.max(this.window, used), null);
    return new ReplyUsage(this.inputTokens, this.outputTokens, null, context);
  }
}
