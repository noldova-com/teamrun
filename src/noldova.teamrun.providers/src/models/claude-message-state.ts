/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class ClaudeMessageState {
  public readonly uuid: string;
  public readonly state: string;

  public constructor(uuid: string, state: string) {
    this.uuid = uuid;
    this.state = state;
  }

  public get isStarted(): boolean {
    return this.state === Resources.claudeMessageStartedState;
  }

  public get isDropped(): boolean {
    return Resources.claudeMessageDroppedStates.includes(this.state);
  }

  public static of(message: SDKMessage): ClaudeMessageState | null {
    const frame: { readonly type: string; readonly command_uuid?: unknown; readonly state?: unknown } = message;
    return frame.type === Resources.claudeMessageStateType && Object.isString(frame.command_uuid) && Object.isString(frame.state)
      ? new ClaudeMessageState(frame.command_uuid, frame.state) : null;
  }
}
