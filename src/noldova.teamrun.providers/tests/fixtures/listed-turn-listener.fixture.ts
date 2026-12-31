/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ApprovalAsk } from "@noldova/teamrun.core";
import { Resources } from "@noldova/teamrun.providers";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class ListedTurnListener extends RecordingTurnListener {
  public readonly refused: string[] = [];
  private readonly allowed: readonly string[];

  public constructor(allowed: readonly string[]) {
    super();
    this.allowed = allowed;
  }

  public override async onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    const decision = await super.onApprovalRequested(ask, signal);
    if (this.allowed.includes(ask.summary))
      return decision;
    this.refused.push(ask.summary);
    return Resources.claudeDenyDecision;
  }
}
