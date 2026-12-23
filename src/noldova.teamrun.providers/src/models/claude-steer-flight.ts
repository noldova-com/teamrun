/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { UUID } from "node:crypto";

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { SteerOutcome, TurnSteer } from "@noldova/teamrun.core";

export class ClaudeSteerFlight {
  public readonly steer: TurnSteer;
  public readonly message: SDKUserMessage;
  public readonly answer: PromiseWithResolvers<SteerOutcome> = Promise.withResolvers<SteerOutcome>();
  public uuid: UUID;
  public isNow: boolean;
  public isQueued: boolean = false;
  public isReturning: boolean = false;
  public isKept: boolean = false;
  public isDropped: boolean = false;
  public readonly moved: Set<string> = new Set();
  public returned: Promise<void> = Promise.resolve();

  public constructor(steer: TurnSteer, message: SDKUserMessage, uuid: UUID, isNow: boolean) {
    this.steer = steer;
    this.message = message;
    this.uuid = uuid;
    this.isNow = isNow;
  }

  public get canReturn(): boolean {
    return !this.isNow && !this.isReturning && !this.isKept;
  }
}
