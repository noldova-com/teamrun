/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageSender, SenderAutomation } from "@noldova/teamrun.protocol";

export class AnswerLimit {
  public static readonly none: AnswerLimit = new AnswerLimit(false, null);
  public static readonly outside: AnswerLimit = new AnswerLimit(true, null);
  public readonly isOutside: boolean;
  public readonly automation: SenderAutomation | null;

  public constructor(isOutside: boolean, automation: SenderAutomation | null) {
    this.isOutside = isOutside;
    this.automation = automation;
  }

  public static of(sender: MessageSender | null): AnswerLimit {
    return Object.isNull(sender) ? AnswerLimit.none : new AnswerLimit(sender.outside && !sender.commandLine, sender.automation);
  }

  public equals(other: AnswerLimit): boolean {
    return this.isOutside === other.isOutside && this.automation?.automationId === other.automation?.automationId
      && this.automation?.modeLevel === other.automation?.modeLevel;
  }
}
