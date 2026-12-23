/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IClaudeMessageStateFrame } from "../interfaces/i-claude-message-state-frame.js";
import { Resources } from "../resources.js";

export class ClaudeMessageState {
  public readonly uuid: string;
  public readonly state: string;

  public constructor(uuid: string, state: string) {
    this.uuid = uuid;
    this.state = state;
  }

  public get isQueued(): boolean {
    return this.state === Resources.claudeMessageQueuedState;
  }

  public get isStarted(): boolean {
    return this.state === Resources.claudeMessageStartedState;
  }

  public get isCompleted(): boolean {
    return this.state === Resources.claudeMessageCompletedState;
  }

  public get isDropped(): boolean {
    return Resources.claudeMessageDroppedStates.includes(this.state);
  }

  public static of(frame: IClaudeMessageStateFrame): ClaudeMessageState | null {
    return Object.isString(frame.command_uuid) && Object.isString(frame.state) ? new ClaudeMessageState(frame.command_uuid, frame.state) : null;
  }
}
