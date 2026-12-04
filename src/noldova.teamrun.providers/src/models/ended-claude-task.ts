/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKTaskNotificationMessage } from "@anthropic-ai/claude-agent-sdk";

import type { TurnWake } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class EndedClaudeTask {
  public readonly wake: TurnWake;
  public readonly notification: SDKTaskNotificationMessage;

  public constructor(wake: TurnWake, notification: SDKTaskNotificationMessage) {
    this.wake = wake;
    this.notification = notification;
  }

  public get shown(): string {
    const command = this.wake.command;
    return this.wake.description ?? (Object.isNull(command) ? this.notification.task_id : `${Resources.backtick}${command}${Resources.backtick}`);
  }
}
